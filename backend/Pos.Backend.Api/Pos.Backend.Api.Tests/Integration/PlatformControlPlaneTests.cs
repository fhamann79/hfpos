using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Npgsql;
using Pos.Backend.Api.Configuration;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Enums;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Security;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;
using Pos.Backend.Api.Infrastructure.Services;
using Pos.Backend.Api.Tests.Infrastructure;
using Pos.Backend.Api.WebApi.Filters;
using Pos.Backend.Api.WebApi.Middleware;

namespace Pos.Backend.Api.Tests.Integration;

[Collection(PostgresIntegrationCollection.Name)]
public sealed class PlatformControlPlaneTests(PostgresDatabaseFixture database) : IAsyncLifetime
{
    private const string Password = "synthetic-platform-password-518";
    private const string OwnedPassword = "synthetic-representative-password-193";
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(30);
    public Task InitializeAsync() => database.ResetDataAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Bootstrap_disabled_enabled_repeated_and_concurrent_never_resets_existing_account()
    {
        await using var one = database.CreateDbContext();
        await PlatformBootstrap.RunAsync(one, new PlatformBootstrapOptions());
        Assert.Empty(await one.PlatformUsers.ToListAsync());
        await using var two = database.CreateDbContext();
        await Task.WhenAll(PlatformBootstrap.RunAsync(one, Bootstrap()), PlatformBootstrap.RunAsync(two, Bootstrap())).WaitAsync(Timeout);
        var original = await one.PlatformUsers.AsNoTracking().SingleAsync();
        await PlatformBootstrap.RunAsync(one, new PlatformBootstrapOptions { Enabled = true });
        var after = await one.PlatformUsers.AsNoTracking().SingleAsync();
        Assert.Equal(original.PasswordHash, after.PasswordHash);
        Assert.Equal(original.Username, after.Username);
        Assert.Equal(1, after.SessionVersion);
    }

    [Theory]
    [InlineData("", "platform@test.local", "synthetic-password")]
    [InlineData("platform", "invalid-email", "synthetic-password")]
    [InlineData("platform", "platform@test.local", "short")]
    public async Task Bootstrap_invalid_configuration_creates_nothing(string username, string email, string password)
    {
        await using var context = database.CreateDbContext();
        await Assert.ThrowsAsync<InvalidOperationException>(() => PlatformBootstrap.RunAsync(context,
            new PlatformBootstrapOptions { Enabled = true, Username = username, Email = email, Password = password }));
        Assert.Empty(await context.PlatformUsers.AsNoTracking().ToListAsync());
    }

    [Fact]
    public async Task Provision_builds_complete_graph_and_requires_verified_custody_and_contract_before_login()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        Assert.Empty(await context.Permissions.ToListAsync());
        var request = Request("graph", 301);
        var result = await Service(context, actor).ProvisionAsync(request);
        Assert.False(result.WasAlreadyProcessed);
        Assert.Equal(1, result.Tenant.EstablishmentCount);
        Assert.Equal(1, result.Tenant.EmissionPointCount);
        Assert.Equal(1, result.Tenant.ActiveUserCount);
        Assert.False(result.Tenant.Company.IsActive);
        Assert.True(result.Tenant.Company.FirstActivationPending);
        Assert.Equal("001", (await context.Establishments.SingleAsync()).Code);
        Assert.Equal("Synthetic test avenue 123", (await context.Establishments.SingleAsync()).Address);
        Assert.Equal("001", (await context.EmissionPoints.SingleAsync()).Code);
        var roles = await context.Roles.Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission).ToListAsync();
        Assert.Equal(3, roles.Count);
        foreach (var role in roles)
            Assert.Equal(TenantDefaults.RolePermissions[role.Code].Order(), role.RolePermissions.Select(rp => rp.Permission.Code).Order());
        var sri = await context.CompanySriSettings.SingleAsync();
        Assert.False(sri.IsEnabled); Assert.False(sri.CertificateConfigured);
        Assert.Equal(1, sri.Environment); Assert.Equal(1, sri.EmissionType);
        Assert.Empty(await context.Products.ToListAsync()); Assert.Empty(await context.DocumentSequences.ToListAsync());
        Assert.Empty(await context.CompanyEmailSettings.ToListAsync()); Assert.Empty(await context.CashSessions.ToListAsync());
        var audit = await context.PlatformTenantEvents.SingleAsync();
        Assert.DoesNotContain(Password, audit.ProvisioningSnapshot!);
        Assert.DoesNotContain("password-518", JsonSerializer.Serialize(result), StringComparison.OrdinalIgnoreCase);
        using var factory = new PlatformApiFactory(database);
        using var client = factory.CreateClient();
        var companyId = result.Tenant.Company.Id;
        var username = request.InitialAdmin.Username;
        var auth = new { username, password = Password };
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/Auth/login", auth)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/Companies")).StatusCode);
        var platform = await LoginAsync(client, "/api/platform/auth/login", actor.Username);
        using var activate = new HttpRequestMessage(HttpMethod.Post, $"/api/platform/tenants/{companyId}/activate")
            { Content = JsonContent.Create(new { reason = "Synthetic initial activation" }) };
        activate.Headers.Authorization = new AuthenticationHeaderValue("Bearer", platform);
        await ErrorAsync(await client.SendAsync(activate), 409, "PRIVACY_FIRST_ACTIVATION_REQUIREMENTS");
        await CompleteFirstActivationAsync(actor, companyId, username, proveCustody: true);
        var token = await LoginAsync(client, "/api/Auth/login", username, OwnedPassword);
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(client, HttpMethod.Get, "/api/Auth/me", token)).StatusCode);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Three_stage_enrollment_uses_original_credentials_and_never_grants_commercial_access_to_contractual_accounts(bool samePerson)
    {
        const string limited = "/api/privacy/enrollment";
        const string repInitial = "synthetic-only-representative-initial";
        const string repPrivate = "synthetic-only-representative-private";
        var actor = await ActorAsync();
        var request = Request("privacy-enrollment", 19354);
        var admin = request.InitialAdmin.Username;
        var rep = samePerson ? admin : "representative-only";
        request = request with { Representative = new(samePerson, samePerson ? null : new(rep, "rep@test.local", repInitial),
            "Synthetic verified authority", true, false, samePerson ? null : "LAB-193-DPA-NOT-APPLICABLE") };

        using var factory = new PlatformApiFactory(database);
        using var platform = factory.CreateClient();
        using var enrollment = factory.CreateClient();
        using var operations = factory.CreateClient();
        platform.DefaultRequestHeaders.Authorization = new("Bearer", await LoginAsync(platform, "/api/platform/auth/login", actor.Username));
        const string directory = "/api/platform/tenants";
        const string releases = "/api/platform/privacy/legal-releases";
        var release = await ReadSuccess<PrivacyLegalDocument>(await platform.PostAsJsonAsync(releases,
            new PrivacyLegalInput("enrollment-1", "Synthetic terms", "Synthetic DPA", "Synthetic policy", "LAB-193", true)));
        await ErrorAsync(await platform.PostAsJsonAsync(directory, request with { Representative = null }),
            400, "PRIVACY_REPRESENTATION_VERIFICATION_REQUIRED");
        await ErrorAsync(await platform.PostAsJsonAsync(directory, request with { Representative = request.Representative! with { Verified = false } }),
            400, "PRIVACY_REPRESENTATION_VERIFICATION_REQUIRED");
        await using var db = database.CreateDbContext();
        Assert.False(await db.Companies.AnyAsync());
        var created = await ReadSuccess<TenantProvisionResult>(await platform.PostAsJsonAsync(directory, request));
        var id = created.Tenant.Company.Id;
        var route = $"{directory}/{id}";
        var privacy = $"{route}/privacy";
        var state = await ReadSuccess<PrivacyPlatformStatus>(await platform.GetAsync(privacy));
        Assert.Equal(rep, state.Representation?.Username);
        Assert.Equal(!samePerson, state.Representation?.ContractualOnly);
        var initial = samePerson ? Password : repInitial;
        var owned = samePerson ? OwnedPassword : repPrivate;
        await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/handoff", new PrivacyHandoffRequest(rep, initial + "x", owned, owned)),
            401, "PRIVACY_ENROLLMENT_CREDENTIALS");
        await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/review", new PrivacyReviewRequest(rep, initial)),
            409, "PRIVACY_CUSTODY_VERIFICATION_REQUIRED");
        await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/handoff", new PrivacyHandoffRequest(rep, initial, owned, owned + "x")),
            400, "PASSWORD_POLICY_INVALID");
        Assert.True((await HandoffResultAsync(await enrollment.PostAsJsonAsync($"{limited}/handoff",
            new PrivacyHandoffRequest(rep, initial, owned, owned)))).ReviewDocuments);
        await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/review", new PrivacyReviewRequest(rep, initial)),
            401, "PRIVACY_ENROLLMENT_CREDENTIALS");
        var review = await ReadSuccess<PrivacyEnrollmentReview>(await enrollment.PostAsJsonAsync($"{limited}/review", new PrivacyReviewRequest(rep, owned)));
        Assert.Equal(request.Company.Name, review.CompanyName);
        Assert.Equal(request.Company.Ruc, review.CompanyRuc);
        Assert.Equal(samePerson, review.DpaRequired);
        Assert.Equal(samePerson ? release.ProcessingAgreement : "", review.Document.ProcessingAgreement);
        var confirmation = new PrivacyEnrollmentConfirmation(rep, owned, review.RepresentationId, release.Id, true, true);
        CheckNoContent(await enrollment.PostAsJsonAsync($"{limited}/confirm", confirmation));
        CheckNoContent(await enrollment.PostAsJsonAsync($"{limited}/confirm", confirmation));
        Assert.Equal(samePerson ? 3 : 2, await db.PrivacyLegalEvidence.CountAsync(x => x.CompanyId == id));
        Assert.Equal(HttpStatusCode.Unauthorized, (await enrollment.GetAsync("/api/auth/me")).StatusCode);
        await ErrorAsync(await platform.PostAsJsonAsync($"{route}/activate", new TenantLifecycleRequest("Synthetic first activation")),
            409, "PRIVACY_FIRST_ACTIVATION_REQUIREMENTS");
        CheckNoContent(await platform.PutAsJsonAsync($"{privacy}/representation/{review.RepresentationId}/custody",
            new PrivacyCustodyInput("Synthetic receipt confirmed directly", true)));
        if (!samePerson)
        {
            await ErrorAsync(await platform.PostAsJsonAsync($"{route}/activate", new TenantLifecycleRequest("Synthetic first activation")),
                409, "PRIVACY_INITIAL_ADMIN_PASSWORD_REQUIRED");
            Assert.False((await HandoffResultAsync(await enrollment.PostAsJsonAsync($"{limited}/handoff",
                new PrivacyHandoffRequest(admin, Password, OwnedPassword, OwnedPassword)))).ReviewDocuments);
            await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/review", new PrivacyReviewRequest(admin, OwnedPassword)),
                401, "PRIVACY_ENROLLMENT_CREDENTIALS");
        }
        Assert.True((await ReadSuccess<TenantProvisionResult>(await platform.PostAsJsonAsync(directory, request))).WasAlreadyProcessed);
        var snapshot = await db.PlatformTenantEvents.Where(e => e.CompanyId == id && e.RequestId != null)
            .Select(e => e.ProvisioningSnapshot!).SingleAsync();
        Assert.DoesNotContain(Password, snapshot);
        Assert.DoesNotContain(repInitial, snapshot);
        Assert.Single(await db.PrivacyRepresentations.Where(r => r.CompanyId == id).ToListAsync());
        var active = await ReadSuccess<PlatformTenantDetailDto>(await platform.PostAsJsonAsync($"{route}/activate",
            new TenantLifecycleRequest("Synthetic first activation")));
        Assert.Contains(active.Events, e => e.EventType == "Activated");
        Assert.Equal(samePerson ? 4 : 3, await db.PrivacyLegalEvidence.CountAsync(x => x.CompanyId == id));
        Assert.Equal(HttpStatusCode.Unauthorized, (await operations.PostAsJsonAsync("/api/auth/login", new { username = admin, password = Password })).StatusCode);
        var jwt = await LoginAsync(operations, "/api/auth/login", admin, OwnedPassword);
        var historical = await ReadSuccess<PrivacyLegalDocument>(await platform.GetAsync($"{releases}/{release.Id}"));
        Assert.Equal(release, historical with { PublishedAt = release.PublishedAt });
        Assert.InRange((release.PublishedAt - historical.PublishedAt).Duration(), TimeSpan.Zero, TimeSpan.FromMicroseconds(1));
        if (!samePerson)
        {
            var identity = await db.Users.Include(x => x.Role).Include(x => x.ContractualIdentity).AsNoTracking()
                .SingleAsync(x => x.CompanyId == id && x.Username == rep);
            Assert.NotNull(identity.ContractualIdentity);
            Assert.Null(identity.EstablishmentId);
            Assert.Equal(AppRoles.Contractual, identity.Role.Code);
            Assert.False(await db.RolePermissions.AnyAsync(x => x.RoleId == identity.RoleId));
            foreach (var afterRevoke in new[] { false, true })
            {
                if (afterRevoke)
                    CheckNoContent(await platform.DeleteAsync($"{privacy}/representation/{review.RepresentationId}"));
                Assert.Equal(HttpStatusCode.Unauthorized, (await operations.PostAsJsonAsync("/api/auth/login", new { username = rep, password = owned })).StatusCode);
                Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(operations, HttpMethod.Get, $"/api/Users/{identity.Id}", jwt)).StatusCode);
                Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(operations, HttpMethod.Get, $"/api/Roles/{identity.RoleId}", jwt)).StatusCode);
                using var update = new HttpRequestMessage(HttpMethod.Put, $"/api/Users/{identity.Id}") {
                    Content = JsonContent.Create(new { email = identity.Email, isActive = true, roleId = identity.RoleId,
                        emissionPointId = identity.EmissionPointId }) };
                update.Headers.Authorization = new("Bearer", jwt);
                Assert.Equal(HttpStatusCode.NotFound, (await operations.SendAsync(update)).StatusCode);
                using var roleUpdate = new HttpRequestMessage(HttpMethod.Put, $"/api/Roles/{identity.RoleId}") {
                    Content = JsonContent.Create(new { name = "Synthetic operational role", isActive = true }) };
                roleUpdate.Headers.Authorization = new("Bearer", jwt);
                Assert.Equal(HttpStatusCode.NotFound, (await operations.SendAsync(roleUpdate)).StatusCode);
                using var recovery = new HttpRequestMessage(HttpMethod.Post, $"/api/account/recovery/users/{identity.Id}") {
                    Content = JsonContent.Create(new { currentPassword = OwnedPassword, reason = "Synthetic test",
                        deliveryReference = "Test case", identityConfirmed = true }) };
                recovery.Headers.Authorization = new("Bearer", jwt);
                await ErrorAsync(await operations.SendAsync(recovery), 409, "RECOVERY_NOT_ALLOWED");
            }
            await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/review", new PrivacyReviewRequest(rep, owned)),
                401, "PRIVACY_ENROLLMENT_CREDENTIALS");

            Assert.True(identity.IsActive);
            Assert.True(await db.PrivacyRepresentations.AnyAsync(r => r.Id == review.RepresentationId && r.RevokedAt != null));
            var lifecycle = new MasterDataLifecycleService(db, new TenantAdministrationGuard(db));
            var guardError = await Assert.ThrowsAsync<MasterDataLifecycleException>(() =>
                lifecycle.SetEmissionPointActiveAsync(id, identity.EmissionPointId, false));
            Assert.Equal("EMISSION_POINT_HAS_ACTIVE_USERS", guardError.Message);
            var operationalAdmin = await db.Users.SingleAsync(x => x.CompanyId == id && x.Username == admin);
            var otherPoint = new EmissionPoint { EstablishmentId = operationalAdmin.EstablishmentId!.Value,
                Code = "002", Name = "Synthetic operational point", IsActive = true, CreatedAt = DateTime.UtcNow };
            db.EmissionPoints.Add(otherPoint);
            await db.SaveChangesAsync();
            operationalAdmin.EmissionPointId = otherPoint.Id;
            await db.SaveChangesAsync();
            await lifecycle.SetEmissionPointActiveAsync(id, identity.EmissionPointId, false);
            Assert.False(await db.EmissionPoints.Where(e => e.Id == identity.EmissionPointId).Select(e => e.IsActive).SingleAsync());
            Assert.True(await db.Users.AnyAsync(u => u.Id == identity.Id && u.IsActive && u.ContractualIdentity != null));

            const string newRepresentative = "representative-replacement";
            CheckNoContent(await platform.PutAsJsonAsync($"{privacy}/representation",
                new PrivacyRepresentationInput(0, "Synthetic replacement authority", false, true,
                    ContractualAccount: new(newRepresentative, "replacement@test.local", repInitial))));
            var replacement = await HandoffResultAsync(await enrollment.PostAsJsonAsync($"{limited}/handoff",
                new PrivacyHandoffRequest(newRepresentative, repInitial, repPrivate, repPrivate)));
            Assert.True(replacement.ReviewDocuments);
            Assert.True(replacement.WaitForCustody);
            await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/review", new PrivacyReviewRequest(newRepresentative, repPrivate)),
                409, "PRIVACY_CUSTODY_VERIFICATION_REQUIRED");
            Assert.True((await ReadSuccess<PlatformTenantDetailDto>(await platform.GetAsync(route))).Company.IsActive);
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Privacy_separate_handoff_validates_and_changes_only_the_actors_credential(bool representativeFirst)
    {
        const string rep = "synthetic-separate-handoff-representative";
        const string repInitial = "synthetic-handoff-provisional-rep";
        const string privateChoice = "synthetic-handoff-common-choice";
        const string handoff = "/api/privacy/enrollment/handoff";
        var actor = await ActorAsync();
        var request = Request("privacy-separate-handoff", 19355) with
        {
            Representative = new(false, new(rep, "synthetic-separate-handoff@test.local", repInitial),
                "Synthetic verified authority", true)
        };
        var admin = request.InitialAdmin.Username;
        using var factory = new PlatformApiFactory(database);
        using var platform = factory.CreateClient();
        using var enrollment = factory.CreateClient();
        platform.DefaultRequestHeaders.Authorization = new("Bearer", await LoginAsync(platform, "/api/platform/auth/login", actor.Username));
        var representative = request.Representative!;
        await ErrorAsync(await platform.PostAsJsonAsync("/api/platform/tenants", request with
        {
            Representative = representative with { Account = representative.Account! with { Password = request.InitialAdmin.Password } }
        }), 400, "PRIVACY_SEPARATE_IDENTITY_REQUIRED");
        var created = await ReadSuccess<TenantProvisionResult>(await platform.PostAsJsonAsync("/api/platform/tenants", request));
        await ErrorAsync(await enrollment.PostAsJsonAsync(handoff, new PrivacyHandoffRequest(rep, repInitial + "x", privateChoice, privateChoice)),
            401, "PRIVACY_ENROLLMENT_CREDENTIALS");
        await using var db = database.CreateDbContext();
        var companyId = created.Tenant.Company.Id;
        async Task<(string PasswordHash, long SessionVersion)> CredentialAsync(string username)
        {
            var user = await db.Users.Where(x => x.CompanyId == companyId && x.Username == username)
                .Select(x => new { x.PasswordHash, x.SessionVersion }).SingleAsync();
            return (user.PasswordHash, user.SessionVersion);
        }
        async Task HandoffAsync(string username, string currentPassword, string otherUsername)
        {
            var previous = await CredentialAsync(username);
            var other = await CredentialAsync(otherUsername);
            var next = await HandoffResultAsync(await enrollment.PostAsJsonAsync(handoff,
                new PrivacyHandoffRequest(username, currentPassword, privateChoice, privateChoice)));
            Assert.Equal(username == rep, next.ReviewDocuments);
            Assert.False(next.WaitForCustody);
            var updated = await CredentialAsync(username);
            Assert.NotEqual(previous.PasswordHash, updated.PasswordHash);
            Assert.Equal(previous.SessionVersion + 1, updated.SessionVersion);
            Assert.Equal(other, await CredentialAsync(otherUsername));
        }
        if (representativeFirst)
        {
            await HandoffAsync(rep, repInitial, admin);
            await HandoffAsync(admin, Password, rep);
        }
        else
        {
            await HandoffAsync(admin, Password, rep);
            await HandoffAsync(rep, repInitial, admin);
        }
        var state = await ReadSuccess<PrivacyPlatformStatus>(
            await platform.GetAsync($"/api/platform/tenants/{companyId}/privacy"));
        Assert.True(state.InitialAdminPasswordReady);
        Assert.True(state.Representation?.HandoffComplete);
    }

    [Fact]
    public async Task Privacy_HTTP_reissues_only_before_activation_and_isolates_private_and_public_documents()
    {
        const string provisional = "synthetic-reissue-initial-193";
        const string recovered = "synthetic-reissue-owned-193";
        const string companyBUsername = "admin-privacy-http-b";
        var actor = await ActorAsync();
        await using var db = database.CreateDbContext();
        var service = Service(db, actor);
        var a = (await service.ProvisionAsync(Request("privacy-http-a", 19351))).Tenant.Company.Id;
        var b = (await service.ProvisionAsync(Request("privacy-http-b", 19352))).Tenant.Company.Id;
        await CompleteFirstActivationAsync(actor, b, companyBUsername);
        using var factory = new PlatformApiFactory(database);
        using var platform = factory.CreateClient();
        using var enrollment = factory.CreateClient();
        using var companyA = factory.CreateClient();
        using var companyB = factory.CreateClient();
        var platformJwt = await LoginAsync(platform, "/api/platform/auth/login", actor.Username);
        platform.DefaultRequestHeaders.Authorization = new("Bearer", platformJwt);
        const string username = "admin-privacy-http-a";
        var representative = await db.Users.AsNoTracking().SingleAsync(x => x.CompanyId == a && x.Username == username);
        var tenantRoute = $"/api/platform/tenants/{a}";
        var privacyRoute = $"{tenantRoute}/privacy";
        const string limited = "/api/privacy/enrollment";
        CheckNoContent(await platform.PutAsJsonAsync($"{privacyRoute}/representation",
            new PrivacyRepresentationInput(representative.Id, "Synthetic authority", false, true)));
        var initial = Assert.IsType<PrivacyRepresentationStatus>((await platform.GetFromJsonAsync<PrivacyPlatformStatus>(privacyRoute))!.Representation);

        async Task<int> ReissueAsync(int prior, string password)
        {
            CheckNoContent(await platform.PostAsJsonAsync($"{privacyRoute}/representation/{prior}/reissue",
                new PrivacyProvisionalReissue(password, "Synthetic independent verification of identity and authority", true)));
            var state = (await platform.GetFromJsonAsync<PrivacyPlatformStatus>(privacyRoute))!;
            var rep = Assert.IsType<PrivacyRepresentationStatus>(state.Representation);
            Assert.NotEqual(prior, rep.Id);
            Assert.False(rep.CustodyVerified);
            Assert.False(state.ReadyForActivation);
            return rep.Id;
        }
        async Task<PrivacyEnrollmentReview> HandoffAsync(int id, string initialPassword, string finalPassword)
        {
            Assert.True((await HandoffResultAsync(await enrollment.PostAsJsonAsync($"{limited}/handoff",
                new PrivacyHandoffRequest(username, initialPassword, finalPassword)))).ReviewDocuments);
            CheckNoContent(await platform.PutAsJsonAsync($"{privacyRoute}/representation/{id}/custody", new PrivacyCustodyInput("Synthetic custody", true)));
            return await ReadSuccess<PrivacyEnrollmentReview>(await enrollment.PostAsJsonAsync($"{limited}/review",
                new PrivacyReviewRequest(username, finalPassword)));
        }
        async Task<HttpResponseMessage> ConfirmAsync(PrivacyEnrollmentReview review, string password, bool policy = true) =>
            await enrollment.PostAsJsonAsync($"{limited}/confirm",
                new PrivacyEnrollmentConfirmation(username, password, review.RepresentationId, review.Document.Id, true, policy));

        var replaced = await ReissueAsync(initial.Id, provisional);
        await ErrorAsync(await enrollment.PostAsJsonAsync($"{limited}/handoff", new PrivacyHandoffRequest(username, Password, OwnedPassword)),
            401, "PRIVACY_ENROLLMENT_CREDENTIALS");
        var review = await HandoffAsync(replaced, provisional, OwnedPassword);
        CheckNoContent(await ConfirmAsync(review, OwnedPassword));
        Assert.Equal(HttpStatusCode.Unauthorized, (await enrollment.GetAsync("/api/privacy/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await enrollment.GetAsync("/api/notifications")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await companyA.PostAsJsonAsync("/api/auth/login", new { username, password = OwnedPassword })).StatusCode);

        var final = await ReissueAsync(replaced, provisional);
        await ErrorAsync(await ConfirmAsync(review, OwnedPassword), 401, "PRIVACY_ENROLLMENT_CREDENTIALS");
        var newReview = await HandoffAsync(final, provisional, recovered);
        Assert.False(newReview.ContractRecorded);
        Assert.False(newReview.PolicyReceived);
        CheckNoContent(await ConfirmAsync(newReview, recovered, policy: false));
        await ErrorAsync(await platform.PostAsJsonAsync($"{tenantRoute}/activate", new TenantLifecycleRequest("Synthetic activation")),
            409, "PRIVACY_FIRST_ACTIVATION_REQUIREMENTS");
        CheckNoContent(await ConfirmAsync(newReview, recovered));
        var active = await ReadSuccess<PlatformTenantDetailDto>(await platform.PostAsJsonAsync($"{tenantRoute}/activate",
            new TenantLifecycleRequest("Synthetic activation")));
        Assert.True(active.Company.IsActive);
        Assert.Equal(2, await db.PrivacyRepresentations.CountAsync(x => x.CompanyId == a && x.ReissuedFromId != null));
        Assert.Equal(2, await db.PrivacyLegalEvidence.CountAsync(x => x.CompanyId == a && x.RepresentationId == replaced
            && (x.Kind == "TermsAccepted" || x.Kind == "DpaAccepted")));
        await ErrorAsync(await platform.PostAsJsonAsync($"{privacyRoute}/representation/{final}/reissue",
            new PrivacyProvisionalReissue(provisional, "Synthetic no reissue after activation", true)),
            409, "PRIVACY_REISSUE_FIRST_ACTIVATION_ONLY");

        companyA.DefaultRequestHeaders.Authorization = new("Bearer", await LoginAsync(companyA, "/api/auth/login", username, recovered));
        companyB.DefaultRequestHeaders.Authorization = new("Bearer", await LoginAsync(companyB, "/api/auth/login", companyBUsername, OwnedPassword));
        Assert.Equal(HttpStatusCode.Unauthorized, (await platform.GetAsync("/api/privacy/me")).StatusCode);
        Assert.Contains((await companyA.GetAsync(privacyRoute)).StatusCode, new[] { HttpStatusCode.Unauthorized, HttpStatusCode.Forbidden });
        var fields = new PrivacyNoticeFields("Synthetic A public controller", "a@example.invalid",
            new("Only for A users", "None", "None", "Private A user notice"),
            new("Synthetic buyers", "None", "None", "Public A buyer notice"),
            [new("users", "accounts", "contract", "Lab duration"), new("buyers", "sale", "contract", "Lab duration")]);
        var draft = await ReadSuccess<PrivacyDraftView>(await companyA.PutAsJsonAsync("/api/privacy/draft", new PrivacyDraftInput(null, fields)));
        var publicId = await db.PrivacyTenants.Where(x => x.CompanyId == a).Select(x => x.PublicNoticeId).SingleAsync();
        var buyerPath = $"/api/privacy/buyers/{publicId}";
        Assert.Equal(HttpStatusCode.NotFound, (await enrollment.GetAsync(buyerPath)).StatusCode);
        var preview = await ReadSuccess<PrivacyNoticePreview>(await companyA.PostAsJsonAsync("/api/privacy/preview", fields));
        await ReadSuccess<PrivacyPublishedNotice>(await companyA.PostAsJsonAsync("/api/privacy/publish",
            new PrivacyPublishInput(draft.Revision!.Value, preview.Hash, true)));
        Assert.Equal(preview.UsersText, (await companyA.GetFromJsonAsync<PrivacyNoticeVersion>("/api/privacy/versions/1"))!.UsersText);
        Assert.Equal(HttpStatusCode.NotFound, (await companyB.GetAsync("/api/privacy/versions/1")).StatusCode);
        await ErrorAsync(await companyB.PostAsJsonAsync("/api/privacy/versions/1/receive", new PrivacyConfirmation(true)), 409, "PRIVACY_REVIEW_STALE");
        Assert.Empty((await companyB.GetFromJsonAsync<PrivacyNoticeSummary[]>("/api/privacy/versions"))!);
        await ReadSuccess<PrivacyDraftView>(await companyA.PutAsJsonAsync("/api/privacy/draft",
            new PrivacyDraftInput(draft.Revision, fields with { ControllerName = "Unpublished replacement" })));
        using var buyer = await enrollment.GetAsync(buyerPath);
        buyer.EnsureSuccessStatusCode();
        var publicBody = await buyer.Content.ReadAsStringAsync();
        Assert.Contains("Public A buyer notice", publicBody);
        Assert.DoesNotContain("Private A user notice", publicBody);
        Assert.DoesNotContain("Unpublished replacement", publicBody);

        var cashier = new User
        {
            CompanyId = a, EstablishmentId = representative.EstablishmentId, EmissionPointId = representative.EmissionPointId,
            RoleId = await db.Roles.Where(x => x.CompanyId == a && x.Code == AppRoles.Cashier).Select(x => x.Id).SingleAsync(),
            Username = "cashier-privacy-http-a", Email = "cashier-privacy-http-a@test.local", IsActive = true, CreatedAt = DateTime.UtcNow
        };
        cashier.PasswordHash = new PasswordHasher<User>().HashPassword(cashier, Password);
        db.Users.Add(cashier);
        await db.SaveChangesAsync();
        using var cashierClient = factory.CreateClient();
        cashierClient.DefaultRequestHeaders.Authorization = new("Bearer", await LoginAsync(cashierClient, "/api/auth/login", cashier.Username));
        CheckNoContent(await cashierClient.PostAsJsonAsync("/api/privacy/versions/1/receive", new PrivacyConfirmation(true)));

        const string companyEvidence = "/api/privacy/evidence?own=false";
        const string ownEvidence = "/api/privacy/evidence?own=true";
        await ErrorAsync(await cashierClient.GetAsync(companyEvidence), 403, "PRIVACY_PERMISSION_REQUIRED");
        var cashierReceipt = Assert.Single(await ReadSuccess<PrivacyEvidenceEntry[]>(await cashierClient.GetAsync(ownEvidence)));
        Assert.Equal(cashier.Username, cashierReceipt.Username);
        Assert.Equal("NoticeReceived", cashierReceipt.Kind);

        var companyAOwn = await ReadSuccess<PrivacyEvidenceEntry[]>(await companyA.GetAsync(ownEvidence));
        Assert.Contains(companyAOwn, row => row.Kind == "PolicyReceived");
        Assert.All(companyAOwn, row => Assert.Equal(username, row.Username));

        var companyAEvidence = await ReadSuccess<PrivacyEvidenceEntry[]>(await companyA.GetAsync(companyEvidence));
        Assert.Contains(companyAEvidence, row => row.Username == username && row.Kind == "PolicyReceived");
        Assert.Contains(cashierReceipt, companyAEvidence);
        Assert.All(companyAEvidence, row => Assert.Contains(row.Username, new[] { username, cashier.Username }));

        var companyBEvidence = await ReadSuccess<PrivacyEvidenceEntry[]>(await companyB.GetAsync(companyEvidence));
        Assert.Contains(companyBEvidence, row => row.Kind == "PolicyReceived");
        Assert.All(companyBEvidence, row => Assert.Equal(companyBUsername, row.Username));
    }

    [Fact]
    public async Task Privacy_confirmation_waits_for_real_revocation_and_cannot_record_stale_authority()
    {
        var actor = await ActorAsync();
        const string username = "admin-privacy-race";
        var ready = new UncommittedSaveGate(db => db.ChangeTracker.Entries<PrivacyRepresentation>()
            .Any(e => e.State == EntityState.Modified && e.Entity.RevokedAt != null));
        int companyId;
        PrivacyEnrollmentReview review;
        await using (var setup = database.CreateDbContext())
        {
            companyId = (await Service(setup, actor).ProvisionAsync(Request("privacy-race", 19353))).Tenant.Company.Id;
            var legal = Legal(setup, actor);
            await legal.PublishAsync(new("race-193", "Synthetic terms", "Synthetic agreement", "Synthetic policy", "Synthetic approval", true));
            var userId = await setup.Users.Where(x => x.CompanyId == companyId).Select(x => x.Id).SingleAsync();
            await legal.DesignateAsync(companyId, new(userId, "Synthetic authority", false, true));
            await legal.HandoffAsync(new(username, Password, OwnedPassword));
            var repId = await setup.PrivacyRepresentations.Where(x => x.CompanyId == companyId).Select(x => x.Id).SingleAsync();
            await legal.VerifyCustodyAsync(companyId, repId, new("Synthetic custody", true));
            review = await legal.ReviewAsync(new(username, OwnedPassword));
        }
        await using var revoking = database.CreateDbContext(ready);
        await using var confirming = database.CreateDbContext();
        await revoking.Database.OpenConnectionAsync();
        await confirming.Database.OpenConnectionAsync();
        var revoke = Legal(revoking, actor).RevokeAsync(companyId, review.RepresentationId);
        Task? confirm = null;
        try
        {
            await ready.Saved.WaitAsync();
            confirm = Legal(confirming, actor).ConfirmAsync(new(username, OwnedPassword, review.RepresentationId, review.Document.Id, true, true));
            await AssertBlockedAsync(confirm, confirming, revoking);
        }
        finally
        {
            ready.Release.Set();
            await revoke.WaitAsync(Timeout);
        }
        Assert.Equal(401, (await Assert.ThrowsAsync<PlatformException>(() => confirm!.WaitAsync(Timeout))).StatusCode);
        Assert.False(await confirming.PrivacyLegalEvidence.AnyAsync(x => x.CompanyId == companyId));
    }

    [Fact]
    public async Task Dev532_company_gate_allows_reads_and_excludes_provisioning_and_tenant_writes()
    {
        await using var baseline = await database.UseMigrationBaselineAsync(PostgresDatabaseFixture.PreDev532Migration);
        var tenant = await TestDataBuilder.CreateTenantAsync(database, "dev532-lock", 53210, 1m);
        await using (var setup = database.CreateDbContext())
        {
            setup.Roles.Add(new Role { CompanyId = tenant.CompanyId, Code = AppRoles.Admin, Name = "Synthetic admin",
                IsActive = true, CreatedAt = DateTime.UtcNow });
            await setup.SaveChangesAsync();
        }
        await using var catalog = database.CreateDbContext();
        await catalog.Database.OpenConnectionAsync();
        await using var catalogTx = await catalog.Database.BeginTransactionAsync();
        await catalog.Database.ExecuteSqlRawAsync("""LOCK TABLE "Permissions" IN SHARE ROW EXCLUSIVE MODE""");

        await using var migration = database.CreateDbContext();
        await using var provision = database.CreateDbContext();
        await using var admin = database.CreateDbContext();
        await using var operational = database.CreateDbContext();
        await migration.Database.OpenConnectionAsync();
        await provision.Database.OpenConnectionAsync();
        await admin.Database.OpenConnectionAsync();
        await operational.Database.OpenConnectionAsync();

        async Task AdminWriteAsync()
        {
            await using var tx = await new TenantAdministrationGuard(admin).BeginChangeAsync(tenant.CompanyId);
            await tx.CommitAsync();
        }
        async Task OperationalWriteAsync()
        {
            await using var tx = await operational.Database.BeginTransactionAsync();
            await new TenantAdministrationGuard(operational).LockOperationalWriteAsync(tenant.OperationalContext);
            await tx.CommitAsync();
        }

        var applying = migration.GetService<IMigrator>().MigrateAsync(TenantAdminBatchPriceMigrationTests.MigrationId);
        Task provisioning = Task.CompletedTask, changing = Task.CompletedTask, operating = Task.CompletedTask;
        try
        {
            await AssertBlockedAsync(applying, migration, catalog);
            // Exercise the Companies INSERT taken by provisioning, without invoking newer application
            // code against the intentionally historical EF schema.
            provision.Companies.Add(new Company { Name = "Synthetic provisioning gate", Ruc = "9000053211001",
                IsActive = false, CreatedAt = DateTime.UtcNow });
            provisioning = provision.SaveChangesAsync();
            changing = AdminWriteAsync();
            operating = OperationalWriteAsync();
            await AssertBlockedAsync(provisioning, provision, migration);
            await AssertBlockedAsync(changing, admin, migration);
            await AssertBlockedAsync(operating, operational, migration);
            Assert.Equal(1, await catalog.Companies.CountAsync());
        }
        finally
        {
            await catalogTx.RollbackAsync();
            await Task.WhenAll(applying, provisioning, changing, operating).WaitAsync(Timeout);
        }

        var grant = await provision.RolePermissions.Where(rp => rp.Permission.Code == AppPermissions.CatalogProductPricesBatch)
            .Select(rp => new { rp.Role.Code, rp.Role.AuthorizationVersion, rp.Role.CompanyId }).SingleAsync();
        Assert.Equal(AppRoles.Admin, grant.Code);
        Assert.Equal(2, grant.AuthorizationVersion);
        Assert.Equal(tenant.CompanyId, grant.CompanyId);
        Assert.Equal(2, await provision.Companies.CountAsync());
        Assert.Contains(TenantAdminBatchPriceMigrationTests.MigrationId,
            await migration.Database.GetAppliedMigrationsAsync());
    }

    [Fact]
    public async Task Provision_accepts_non_default_codes_and_binds_them_to_replay_without_password_snapshot()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var request = Request("codes526", 526) with
        { InitialEstablishment = new("Matriz", " Synthetic test address 526 ", " 017 "), InitialEmissionPoint = new("Caja", " 009 ") };
        var service = Service(context, actor);
        await service.ProvisionAsync(request);
        Assert.True((await service.ProvisionAsync(request)).WasAlreadyProcessed);
        Assert.Equal("017", (await context.Establishments.SingleAsync()).Code);
        Assert.Equal("009", (await context.EmissionPoints.SingleAsync()).Code);
        Assert.Equal("Synthetic test address 526", (await context.Companies.SingleAsync()).MatrixAddress);
        Assert.DoesNotContain(Password, (await context.PlatformTenantEvents.SingleAsync()).ProvisioningSnapshot!);
        var conflict = await Assert.ThrowsAsync<PlatformException>(() => service.ProvisionAsync(request with
            { InitialEmissionPoint = new("Caja", "010") }));
        Assert.Equal("TENANT_PROVISIONING_REQUEST_CONFLICT", conflict.Message);
    }

    [Fact]
    public async Task Legacy_provisioning_snapshot_without_codes_remains_replayable_without_rewriting_history()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var request = Request("legacy526", 527);
        var service = Service(context, actor);
        await service.ProvisionAsync(request);
        var ledger = await context.PlatformTenantEvents.SingleAsync();
        var json = System.Text.Json.Nodes.JsonNode.Parse(ledger.ProvisioningSnapshot!)!;
        json["InitialEstablishment"]!.AsObject().Remove("Code");
        json["InitialEmissionPoint"]!.AsObject().Remove("Code");
        json["InitialEstablishment"]!["Address"] = "N/A";
        ledger.ProvisioningSnapshot = json.ToJsonString();
        var establishment = await context.Establishments.SingleAsync(); establishment.Address = "N/A";
        await context.SaveChangesAsync();
        Assert.True((await service.ProvisionAsync(request with { InitialEstablishment = new("Matriz", null) })).WasAlreadyProcessed);
        Assert.Equal("N/A", establishment.Address); Assert.Single(await context.Companies.ToListAsync());
    }

    [Fact]
    public async Task Platform_login_me_session_stale_inactive_and_invalid_credentials_do_not_enumerate()
    {
        var actor = await ActorAsync();
        using var factory = new PlatformApiFactory(database);
        using var client = factory.CreateClient();
        var token = await LoginAsync(client, "/api/platform/auth/login", actor.Username);
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(token);
        Assert.Contains(jwt.Claims, c => c.Type == PlatformClaims.TokenType && c.Value == "platform");
        Assert.DoesNotContain(jwt.Claims, c => c.Type == AppClaims.CompanyId || c.Type == AppClaims.Permission);
        var me = await SendAsync(client, HttpMethod.Get, "/api/platform/auth/me", token);
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        Assert.DoesNotContain("passwordHash", await me.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        foreach (var username in new[] { actor.Username, "absent-identity" })
            await ErrorAsync(await client.PostAsJsonAsync("/api/platform/auth/login", new { username, password = "wrong-password" }), 401, "INVALID_CREDENTIALS");
        await using var context = database.CreateDbContext();
        await context.PlatformUsers.ExecuteUpdateAsync(u => u.SetProperty(p => p.SessionVersion, 2L));
        await ErrorAsync(await SendAsync(client, HttpMethod.Get, "/api/platform/auth/me", token), 401, "PLATFORM_SESSION_STALE");
        var fresh = await LoginAsync(client, "/api/platform/auth/login", actor.Username);
        await context.PlatformUsers.ExecuteUpdateAsync(u => u.SetProperty(p => p.IsActive, false));
        await ErrorAsync(await SendAsync(client, HttpMethod.Get, "/api/platform/auth/me", fresh), 401, "PLATFORM_USER_INACTIVE_OR_NOT_FOUND");
    }

    [Fact]
    public async Task Platform_and_tenant_tokens_never_cross_planes_and_existing_restrictions_remain()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var service = Service(context, actor);
        var first = await service.ProvisionAsync(Request("first", 302));
        var second = await service.ProvisionAsync(Request("second", 303));
        await CompleteFirstActivationAsync(actor, first.Tenant.Company.Id, "admin-first");
        using var factory = new PlatformApiFactory(database);
        using var client = factory.CreateClient();
        var platform = await LoginAsync(client, "/api/platform/auth/login", actor.Username);
        var tenant = await LoginAsync(client, "/api/Auth/login", "admin-first", OwnedPassword);
        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(client, HttpMethod.Get, "/api/platform/tenants", tenant)).StatusCode);
        foreach (var route in new[] { "/api/platform/fiscal-trust", "/api/platform/fiscal-trust/preflight" })
            Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(client, HttpMethod.Get, route, platform)).StatusCode);
        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Post, HttpMethod.Delete })
        {
            var response = await SendAsync(client, method, "/api/FiscalSettings/sri/certificate", platform);
            Assert.Contains(response.StatusCode, new[] { HttpStatusCode.Unauthorized, HttpStatusCode.Forbidden });
        }
        await ErrorAsync(await SendAsync(client, HttpMethod.Get, "/api/Auth/me", platform), 401, "INVALID_CLAIMS");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/platform/tenants")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/platform/tenants", Request("public", 304))).StatusCode);
        var list = await SendAsync(client, HttpMethod.Get, "/api/platform/tenants", platform);
        Assert.Equal(2, (await list.Content.ReadFromJsonAsync<PagedResultDto<PlatformTenantDto>>())!.TotalItems);
        var companies = await SendAsync(client, HttpMethod.Get, "/api/Companies", tenant);
        using var json = JsonDocument.Parse(await companies.Content.ReadAsStringAsync());
        Assert.Equal(first.Tenant.Company.Id, json.RootElement.EnumerateArray().Single().GetProperty("id").GetInt32());
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(client, HttpMethod.Get, $"/api/Companies/{second.Tenant.Company.Id}", tenant)).StatusCode);
        await ErrorAsync(await SendAsync(client, HttpMethod.Post, "/api/Companies", tenant), 403, "PLATFORM_OPERATION_REQUIRED");
        await ErrorAsync(await SendAsync(client, HttpMethod.Delete, $"/api/Companies/{first.Tenant.Company.Id}", tenant), 403, "PLATFORM_OPERATION_REQUIRED");
        await ErrorAsync(await client.PostAsJsonAsync("/api/Auth/register", new { username = "new", email = "new@test.local", password = Password }), 400, "PUBLIC_REGISTRATION_NOT_SUPPORTED");
    }

    [Fact]
    public async Task Idempotence_compares_normalized_payload_and_password_without_storing_password()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var service = Service(context, actor);
        var request = Request("replay", 305);
        var first = await service.ProvisionAsync(request);
        var replay = await service.ProvisionAsync(request with { Company = request.Company with { Name = "  Tenant replay  " } });
        Assert.Equal(first.Tenant.Company.Id, replay.Tenant.Company.Id);
        Assert.True(replay.WasAlreadyProcessed);
        foreach (var changed in new[] { request with { Company = request.Company with { Name = "changed" } },
            request with { InitialAdmin = request.InitialAdmin with { Password = "another-synthetic-password" } } })
            Assert.Equal("TENANT_PROVISIONING_REQUEST_CONFLICT", (await Assert.ThrowsAsync<PlatformException>(() => service.ProvisionAsync(changed))).Message);
        Assert.Equal(1, await context.Companies.CountAsync());
        Assert.Equal(1, await context.PlatformTenantEvents.CountAsync());
    }

    [Theory]
    [InlineData("ruc", "TENANT_RUC_ALREADY_EXISTS")]
    [InlineData("username", "USERNAME_ALREADY_EXISTS")]
    [InlineData("email", "EMAIL_ALREADY_EXISTS")]
    public async Task Global_duplicates_roll_back_the_entire_graph(string field, string code)
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var original = Request("original", 306);
        await Service(context, actor).ProvisionAsync(original);
        var duplicate = Request("duplicate", 307);
        duplicate = field switch
        {
            "ruc" => duplicate with { Company = duplicate.Company with { Ruc = original.Company.Ruc } },
            "username" => duplicate with { InitialAdmin = duplicate.InitialAdmin with { Username = original.InitialAdmin.Username } },
            _ => duplicate with { InitialAdmin = duplicate.InitialAdmin with { Email = original.InitialAdmin.Email } }
        };
        Assert.Equal(code, (await Assert.ThrowsAsync<PlatformException>(() => Service(context, actor).ProvisionAsync(duplicate))).Message);
        await using var verify = database.CreateDbContext();
        Assert.Equal(1, await verify.Companies.CountAsync()); Assert.Equal(1, await verify.Users.CountAsync());
        Assert.Equal(3, await verify.Roles.CountAsync()); Assert.Equal(1, await verify.Establishments.CountAsync());
    }

    [Fact]
    public async Task Concurrent_identical_provisioning_has_one_graph_and_conflicting_requests_are_safe()
    {
        var actor = await ActorAsync();
        await using var one = database.CreateDbContext();
        await using var two = database.CreateDbContext();
        var request = Request("concurrent", 308);
        var results = await Task.WhenAll(Service(one, actor).ProvisionAsync(request), Service(two, actor).ProvisionAsync(request)).WaitAsync(Timeout);
        Assert.Equal(results[0].Tenant.Company.Id, results[1].Tenant.Company.Id);
        Assert.Single(results.Where(r => r.WasAlreadyProcessed));
        var conflict = await Assert.ThrowsAsync<PlatformException>(() => Service(two, actor).ProvisionAsync(request with { RequestId = Guid.NewGuid() }));
        Assert.Equal("TENANT_RUC_ALREADY_EXISTS", conflict.Message);
        Assert.Equal(1, await one.Companies.CountAsync()); Assert.Equal(3, await one.Roles.CountAsync());
    }

    [Fact]
    public async Task Synthetic_failure_after_company_insertion_rolls_back_everything()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext(new FailProvisioning());
        await Assert.ThrowsAsync<InvalidOperationException>(() => Service(context, actor).ProvisionAsync(Request("rollback", 309)));
        await using var verify = database.CreateDbContext();
        Assert.Empty(await verify.Companies.ToListAsync()); Assert.Empty(await verify.Roles.ToListAsync());
        Assert.Empty(await verify.Users.ToListAsync()); Assert.Empty(await verify.Establishments.ToListAsync());
        Assert.Empty(await verify.Permissions.ToListAsync()); Assert.Empty(await verify.PlatformTenantEvents.ToListAsync());
    }

    [Fact]
    public async Task Listing_filter_count_pagination_and_legacy_detail_are_server_side()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var service = Service(context, actor);
        var one = await service.ProvisionAsync(Request("directory-one", 310));
        var two = await service.ProvisionAsync(Request("directory-two", 311));
        await CompleteFirstActivationAsync(actor, two.Tenant.Company.Id, "admin-directory-two");
        await using var separate = database.CreateDbContext();
        await Service(separate, actor).SetActiveAsync(two.Tenant.Company.Id, false, new("Synthetic suspension"));
        var filtered = await service.GetAsync(new() { Search = "directory", Status = "Suspended", PageSize = 1 });
        Assert.Equal(1, filtered.TotalItems); Assert.Equal(two.Tenant.Company.Id, Assert.Single(filtered.Items).Id);
        var pending = await service.GetAsync(new() { Search = "directory", Status = "PendingActivation", PageSize = 1 });
        Assert.Equal(one.Tenant.Company.Id, Assert.Single(pending.Items).Id);
        var second = await service.GetAsync(new() { Page = 2, PageSize = 1 });
        Assert.Equal(2, second.TotalItems); Assert.Single(second.Items);
        var byRuc = await service.GetAsync(new() { Search = one.Tenant.Company.Ruc, PageSize = 1000 });
        Assert.Equal(200, byRuc.PageSize); Assert.Single(byRuc.Items);
        var legacy = await FiscalTestData.CreateFiscalTenantAsync(database, "legacy-platform", 312, 0m);
        var detail = await service.GetByIdAsync(legacy.CompanyId);
        Assert.Empty(detail.Events); Assert.Equal(1, detail.UserCount); Assert.Equal(1, detail.EstablishmentCount);
    }

    [Fact]
    public async Task Suspend_revokes_every_session_and_reactivate_never_revives_old_jwt()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var request = Request("lifecycle", 313);
        var service = Service(context, actor);
        var result = await service.ProvisionAsync(request);
        await CompleteFirstActivationAsync(actor, result.Tenant.Company.Id, request.InitialAdmin.Username);
        context.ChangeTracker.Clear();
        using var factory = new PlatformApiFactory(database);
        using var client = factory.CreateClient();
        var token = await LoginAsync(client, "/api/Auth/login", request.InitialAdmin.Username, OwnedPassword);
        var suspended = await service.SetActiveAsync(result.Tenant.Company.Id, false, new("Synthetic reason"));
        Assert.False(suspended.Company.IsActive);
        Assert.Equal(3, (await context.Users.AsNoTracking().SingleAsync()).SessionVersion);
        await ErrorAsync(await SendAsync(client, HttpMethod.Get, "/api/Auth/me", token), 401, "SESSION_STALE");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/Auth/login", new { username = request.InitialAdmin.Username, password = OwnedPassword })).StatusCode);
        await service.SetActiveAsync(result.Tenant.Company.Id, false, new(null));
        var activated = await service.SetActiveAsync(result.Tenant.Company.Id, true, new("Synthetic reactivation"));
        Assert.True(activated.Company.IsActive);
        await service.SetActiveAsync(result.Tenant.Company.Id, true, new(null));
        await ErrorAsync(await SendAsync(client, HttpMethod.Get, "/api/Auth/me", token), 401, "SESSION_STALE");
        var fresh = await LoginAsync(client, "/api/Auth/login", request.InitialAdmin.Username, OwnedPassword);
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(client, HttpMethod.Get, "/api/Auth/me", fresh)).StatusCode);
        Assert.Equal(4, await context.PlatformTenantEvents.CountAsync());
        Assert.True(await context.Establishments.AllAsync(e => e.IsActive));
        Assert.True(await context.EmissionPoints.AllAsync(e => e.IsActive));
        Assert.True(await context.Users.AllAsync(u => u.IsActive));
    }

    [Theory]
    [InlineData("ruc", "TENANT_RUC_ALREADY_EXISTS")]
    [InlineData("username", "USERNAME_ALREADY_EXISTS")]
    [InlineData("email", "EMAIL_ALREADY_EXISTS")]
    [InlineData("request", "TENANT_PROVISIONING_REQUEST_CONFLICT")]
    public async Task Concurrent_conflicting_requests_commit_only_one_graph(string field, string code)
    {
        var actor = await ActorAsync();
        await using var one = database.CreateDbContext();
        await using var two = database.CreateDbContext();
        var first = Request("race-one", 320);
        var second = Request("race-two", 321);
        second = field switch
        {
            "ruc" => second with { Company = second.Company with { Ruc = first.Company.Ruc } },
            "username" => second with { InitialAdmin = second.InitialAdmin with { Username = first.InitialAdmin.Username } },
            "email" => second with { InitialAdmin = second.InitialAdmin with { Email = first.InitialAdmin.Email } },
            _ => second with { RequestId = first.RequestId }
        };
        async Task<PlatformException?> Attempt(PosDbContext db, TenantProvisionRequest request)
        {
            try { await Service(db, actor).ProvisionAsync(request); return null; }
            catch (PlatformException exception) { return exception; }
        }
        var results = await Task.WhenAll(Attempt(one, first), Attempt(two, second)).WaitAsync(Timeout);
        Assert.Single(results.Where(r => r is null));
        Assert.Equal(code, Assert.Single(results.Where(r => r is not null))!.Message);
        await using var verify = database.CreateDbContext();
        Assert.Equal(1, await verify.Companies.CountAsync()); Assert.Equal(1, await verify.Users.CountAsync());
        Assert.Equal(3, await verify.Roles.CountAsync()); Assert.Equal(1, await verify.PlatformTenantEvents.CountAsync());
    }

    [Fact]
    public async Task Suspension_waits_for_existing_operational_writer_to_commit()
    {
        var actor = await ActorAsync();
        var tenant = await FiscalTestData.CreateFiscalTenantAsync(database, "writer-first", 322, 5m);
        await using (var setup = new TestServiceScope(database, tenant.OperationalContext))
            await setup.CashSessions.OpenAsync(new OpenCashSessionDto { OpeningAmount = 20m });
        var gate = new UncommittedSaveGate(db => db.ChangeTracker.Entries<Sale>().Any(e => e.State == EntityState.Added));
        await using var writer = new TestServiceScope(database, tenant.OperationalContext, gate);
        await using var lifecycle = database.CreateDbContext();
        await writer.DbContext.Database.OpenConnectionAsync();
        await lifecycle.Database.OpenConnectionAsync();
        var sale = writer.Sales.CreateWithPreviewAsync(SaleRequest(tenant));
        await gate.Saved.WaitAsync();
        var suspend = Service(lifecycle, actor).SetActiveAsync(tenant.CompanyId, false, new("Synthetic concurrent suspension"));
        try { await AssertBlockedAsync(suspend, lifecycle, writer.DbContext); }
        finally { gate.Release.Set(); }
        await sale.WaitAsync(Timeout);
        await suspend.WaitAsync(Timeout);
        await using var verify = database.CreateDbContext();
        Assert.Single(await verify.Sales.ToListAsync());
        Assert.Equal(4m, await TestDataBuilder.GetStockAsync(verify, tenant, tenant.Products[0].Id));
        Assert.False((await verify.Companies.SingleAsync()).IsActive);
        Assert.Equal(2, (await verify.Users.SingleAsync()).SessionVersion);
    }

    [Fact]
    public async Task Writer_waiting_behind_suspension_revalidates_and_cannot_write()
    {
        var actor = await ActorAsync();
        var tenant = await FiscalTestData.CreateFiscalTenantAsync(database, "suspend-first", 323, 5m);
        await using (var setup = new TestServiceScope(database, tenant.OperationalContext))
            await setup.CashSessions.OpenAsync(new OpenCashSessionDto { OpeningAmount = 20m });
        var gate = new UncommittedSaveGate(db => db.ChangeTracker.Entries<PlatformTenantEvent>()
            .Any(e => e.State == EntityState.Added && e.Entity.EventType == PlatformTenantEventType.Suspended));
        await using var lifecycle = database.CreateDbContext(gate);
        await using var writer = new TestServiceScope(database, tenant.OperationalContext);
        await lifecycle.Database.OpenConnectionAsync();
        await writer.DbContext.Database.OpenConnectionAsync();
        var suspend = Service(lifecycle, actor).SetActiveAsync(tenant.CompanyId, false, new("Synthetic barrier"));
        await gate.Saved.WaitAsync();
        var sale = writer.Sales.CreateWithPreviewAsync(SaleRequest(tenant));
        try { await AssertBlockedAsync(sale, writer.DbContext, lifecycle); }
        finally { gate.Release.Set(); }
        await suspend.WaitAsync(Timeout);
        Assert.Equal("CONTEXT_MISMATCH", (await Assert.ThrowsAsync<OperationalContextException>(() => sale.WaitAsync(Timeout))).ErrorCode);
        await using var verify = database.CreateDbContext();
        Assert.Empty(await verify.Sales.ToListAsync()); Assert.Empty(await verify.InventoryMovements.ToListAsync());
        Assert.Equal(5m, await TestDataBuilder.GetStockAsync(verify, tenant, tenant.Products[0].Id));
        Assert.False((await verify.Companies.SingleAsync()).IsActive);
    }

    private static SaleCreateDto SaleRequest(TestTenant tenant) => new()
    {
        RequestId = Guid.NewGuid(), CashReceived = tenant.Products[0].Price,
        DocumentType = SaleDocumentType.Ticket, PaymentMethod = SalePaymentMethod.Cash,
        Items = [new SaleItemCreateDto { ProductId = tenant.Products[0].Id, Quantity = 1m, UnitPrice = tenant.Products[0].Price }]
    };

    private async Task AssertBlockedAsync(Task operation, PosDbContext waiter, PosDbContext blocker)
    {
        using var timeout = new CancellationTokenSource(Timeout);
        await using var observer = new NpgsqlConnection(database.ConnectionString);
        await observer.OpenAsync(timeout.Token);
        await using var command = new NpgsqlCommand("SELECT pg_blocking_pids(@waiter)", observer);
        command.Parameters.AddWithValue("waiter", ((NpgsqlConnection)waiter.Database.GetDbConnection()).ProcessID);
        var blockerId = ((NpgsqlConnection)blocker.Database.GetDbConnection()).ProcessID;
        while (true)
        {
            var blockers = (int[])(await command.ExecuteScalarAsync(timeout.Token))!;
            if (blockers.Contains(blockerId)) { Assert.False(operation.IsCompleted); return; }
            Assert.False(operation.IsCompleted, "Operation did not wait for the Company barrier.");
            timeout.Token.ThrowIfCancellationRequested();
            await Task.Yield();
        }
    }

    private sealed class UncommittedSaveGate(Func<DbContext, bool> matches) : SaveChangesInterceptor
    {
        public AsyncTestSignal Saved { get; } = new();
        public AsyncTestSignal Release { get; } = new();
        private bool pause;
        private bool used;
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData data,
            InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            pause = !used && data.Context is not null && matches(data.Context);
            if (pause) used = true;
            return ValueTask.FromResult(result);
        }
        public override async ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData data,
            int result, CancellationToken cancellationToken = default)
        {
            if (pause) { Saved.Set(); await Release.WaitAsync(cancellationToken); }
            return result;
        }
    }

    [Fact]
    public async Task Missing_platform_metadata_fails_closed_and_mixed_claims_are_rejected()
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var claims = new List<Claim> { new(ClaimTypes.NameIdentifier, actor.UserId.ToString()),
            new(AppClaims.Username, actor.Username), new(ClaimTypes.Role, PlatformClaims.AdminRole),
            new(PlatformClaims.TokenType, "platform"), new(PlatformClaims.SessionVersion, "1") };
        var http = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "synthetic")) };
        var accessor = new HttpContextAccessor { HttpContext = http };
        var platform = new PlatformContextAccessor(accessor, context);
        var tenant = new OperationalContextAccessor(accessor, context,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<OperationalContextAccessor>.Instance);
        var invoked = false;
        var middleware = new OperationalSessionMiddleware(_ => { invoked = true; return Task.CompletedTask; });
        http.SetEndpoint(new Endpoint(_ => Task.CompletedTask,
            new EndpointMetadataCollection(new AuthorizeAttribute(AppPolicies.PlatformAdmin)), "forgotten-platform-marker"));
        Assert.Equal("INVALID_CLAIMS", (await Assert.ThrowsAsync<OperationalContextException>(() => middleware.InvokeAsync(http, tenant, platform))).ErrorCode);
        Assert.False(invoked);
        http.SetEndpoint(new Endpoint(_ => Task.CompletedTask, new EndpointMetadataCollection(
            new AuthorizeAttribute(AppPolicies.PlatformAdmin), new RequirePlatformContextAttribute()), "explicit-platform-marker"));
        await middleware.InvokeAsync(http, tenant, platform);
        Assert.True(invoked);
        var mixed = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(
            claims.Append(new Claim(AppClaims.CompanyId, "1")), "synthetic")) };
        accessor.HttpContext = mixed;
        Assert.Equal("INVALID_PLATFORM_CLAIMS", (await Assert.ThrowsAsync<PlatformException>(() => platform.GetRequiredContextAsync())).Message);
    }

    [Theory]
    [InlineData("name", "TENANT_PROVISIONING_INVALID")]
    [InlineData("ruc", "INVALID_COMPANY_RUC")]
    [InlineData("timezone", "COMPANY_TIMEZONE_INVALID")]
    [InlineData("email", "TENANT_ADMIN_INVALID")]
    [InlineData("password", "TENANT_ADMIN_INVALID")]
    [InlineData("request", "TENANT_PROVISIONING_INVALID")]
    public async Task Invalid_provisioning_never_creates_a_partial_tenant(string field, string code)
    {
        var actor = await ActorAsync();
        await using var context = database.CreateDbContext();
        var request = Request("validation", 340);
        request = field switch
        {
            "name" => request with { Company = request.Company with { Name = " " } },
            "ruc" => request with { Company = request.Company with { Ruc = "123" } },
            "timezone" => request with { Company = request.Company with { TimeZoneId = "Invalid/Synthetic" } },
            "email" => request with { InitialAdmin = request.InitialAdmin with { Email = "invalid-email" } },
            "password" => request with { InitialAdmin = request.InitialAdmin with { Password = "short" } },
            _ => request with { RequestId = Guid.Empty }
        };
        var exception = await Record.ExceptionAsync(() => Service(context, actor).ProvisionAsync(request));
        Assert.NotNull(exception);
        var actualCode = exception is OperationalContextException operational ? operational.ErrorCode : exception.Message;
        Assert.Equal(code, actualCode);
        Assert.Empty(await context.Companies.ToListAsync()); Assert.Empty(await context.Users.ToListAsync());
    }

    [Fact]
    public async Task Suspension_requires_reason_and_revokes_inactive_users_without_changing_assignments()
    {
        var actor = await ActorAsync();
        var tenant = await FiscalTestData.CreateFiscalTenantAsync(database, "all-sessions", 341, 1m);
        await using var context = database.CreateDbContext();
        var user = await context.Users.SingleAsync();
        context.Users.Add(new User { CompanyId = user.CompanyId, EstablishmentId = user.EstablishmentId,
            EmissionPointId = user.EmissionPointId, RoleId = user.RoleId, Username = "inactive-synthetic",
            Email = "inactive@test.local", PasswordHash = "synthetic-only", IsActive = false, CreatedAt = DateTime.UtcNow });
        await context.SaveChangesAsync();
        var service = Service(context, actor);
        Assert.Equal("TENANT_REASON_REQUIRED", (await Assert.ThrowsAsync<PlatformException>(() => service.SetActiveAsync(tenant.CompanyId, false, new(" ")))).Message);
        Assert.True(await context.Companies.AllAsync(c => c.IsActive));
        Assert.Empty(await context.PlatformTenantEvents.ToListAsync());
        await service.SetActiveAsync(tenant.CompanyId, false, new("Synthetic required reason"));
        Assert.True(await context.Users.AllAsync(u => u.SessionVersion == 2));
        Assert.Equal(1, await context.Users.CountAsync(u => u.IsActive));
        Assert.True(await context.Users.AllAsync(u => u.RoleId == user.RoleId && u.CompanyId == tenant.CompanyId));
    }

    private async Task<PlatformContext> ActorAsync()
    {
        await using var context = database.CreateDbContext();
        await PlatformBootstrap.RunAsync(context, Bootstrap());
        var actor = await context.PlatformUsers.SingleAsync();
        return new(actor.Id, actor.Username, actor.Email, actor.SessionVersion);
    }
    private static PlatformBootstrapOptions Bootstrap() => new() { Enabled = true, Username = "platform-test", Email = "platform@test.local", Password = Password };
    private PlatformTenantService Service(PosDbContext context, PlatformContext actor) => new(context,
        new StaticPlatformAccessor(actor), new FixedBusinessClock(), new TenantAdministrationGuard(context), Legal(context, actor));
    private static PrivacyLegalService Legal(PosDbContext context, PlatformContext actor) => new(context,
        new StaticPlatformAccessor(actor), new TenantAdministrationGuard(context), new FixedBusinessClock(), new ConfigurationBuilder().Build());

    private async Task CompleteFirstActivationAsync(PlatformContext actor, int companyId, string username, bool proveCustody = false)
    {
        await using var db = database.CreateDbContext();
        var legal = Legal(db, actor);
        var user = await db.Users.AsNoTracking().SingleAsync(u => u.CompanyId == companyId && u.Username == username);
        var release = await legal.PublishAsync(new("193-test", "Synthetic terms", "Synthetic DPA", "Synthetic policy", "LAB-193", true));
        await legal.DesignateAsync(companyId, new(user.Id, "LAB-193-REP", false, true));
        var rep = await db.PrivacyRepresentations.AsNoTracking().SingleAsync(x => x.CompanyId == companyId);
        if (proveCustody)
        {
            await Assert.ThrowsAsync<PlatformException>(() => legal.VerifyCustodyAsync(companyId, rep.Id, new("LAB-193-CUSTODY", true)));
            await Assert.ThrowsAsync<PlatformException>(() =>
                legal.ConfirmAsync(new(username, Password, rep.Id, release.Id, true, true)));
        }
        await legal.HandoffAsync(new(username, Password, OwnedPassword));
        await legal.VerifyCustodyAsync(companyId, rep.Id, new("LAB-193-CUSTODY", true));
        if (proveCustody)
            Assert.Equal(401, (await Assert.ThrowsAsync<PlatformException>(() =>
                legal.ConfirmAsync(new(username, Password, rep.Id, release.Id, true, true)))).StatusCode);
        await legal.ConfirmAsync(new(username, OwnedPassword, rep.Id, release.Id, true, true));
        await Service(db, actor).SetActiveAsync(companyId, true, new("Synthetic initial activation"));
    }
    private static TenantProvisionRequest Request(string key, int seed) => new(Guid.NewGuid(),
        new("Tenant " + key, $"9{seed:D9}001", "America/Guayaquil"), new("Matriz", "Synthetic test avenue 123"), new("Caja Principal"),
        new("admin-" + key, key + "@test.local", Password));
    private static async Task<string> LoginAsync(HttpClient client, string url, string username, string password = Password)
    {
        var response = await client.PostAsJsonAsync(url, new { username, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("token").GetString()!;
    }
    private static Task<HttpResponseMessage> SendAsync(HttpClient client, HttpMethod method, string url, string token)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client.SendAsync(request);
    }
    private static async Task ErrorAsync(HttpResponseMessage response, int status, string code)
    {
        Assert.Equal(status, (int)response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(code, json.RootElement.GetProperty("error").GetString());
    }
    private static async Task<PrivacyHandoffResult> HandoffResultAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<PrivacyHandoffResult>())!;
    }

    private static void CheckNoContent(HttpResponseMessage response)
    {
        using (response) Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }
    private static async Task<T> ReadSuccess<T>(HttpResponseMessage response)
    {
        using (response)
        {
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<T>())!;
        }
    }
    private sealed class StaticPlatformAccessor(PlatformContext actor) : IPlatformContextAccessor
    { public Task<PlatformContext> GetRequiredContextAsync() => Task.FromResult(actor); }
    private sealed class FailProvisioning : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData data,
            InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (data.Context!.ChangeTracker.Entries<PlatformTenantEvent>().Any(e => e.State == EntityState.Added))
                throw new InvalidOperationException("Synthetic provisioning failure");
            return ValueTask.FromResult(result);
        }
    }
    private sealed class PlatformApiFactory(PostgresDatabaseFixture fixture) : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configuration) => configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = fixture.ConnectionString, ["SeedDemoData"] = "false", ["PlatformBootstrap:Enabled"] = "false",
                ["Jwt:Key"] = "synthetic-platform-http-test-key-long-enough-518", ["Jwt:Issuer"] = "hfpos-platform-test", ["Jwt:Audience"] = "hfpos-platform-test"
            }));
        }
    }
}
