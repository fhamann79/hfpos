using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Pos.Backend.Api.Configuration;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Security;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;
using Pos.Backend.Api.Infrastructure.Services;
using Pos.Backend.Api.Tests.Infrastructure;

namespace Pos.Backend.Api.Tests.Integration;

[Collection(PostgresIntegrationCollection.Name)]
public sealed class PrivacyLifecycleTests(PostgresDatabaseFixture database) : IAsyncLifetime
{
    private const string Initial = "synthetic-privacy-password-193";
    private const string Private = "synthetic-new-representative-password-193";
    private const string PrivateSecond = "synthetic-replacement-representative-password-193";
    private static readonly FixedBusinessClock Clock = new();
    private static readonly IConfiguration Config = new ConfigurationBuilder().Build();
    public Task InitializeAsync() => database.ResetDataAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Separate_account_reissues_are_audited_and_change_only_the_target_credential()
    {
        const string admin = "admin-193";
        const string rep = "rep-193";
        await using var db = database.CreateDbContext();
        var platform = await PlatformAsync(db);
        var legal = Legal(db, platform);
        var tenant = new PlatformTenantService(db, platform, Clock, new TenantAdministrationGuard(db), legal);
        var created = await tenant.ProvisionAsync(new(Guid.NewGuid(),
            new("Synthetic privacy", "9000000193001", "America/Guayaquil"), new("Matriz", "Synthetic avenue 193"),
            new("Caja"), new(admin, "admin-193@test.local", Initial),
            new(false, new(rep, "rep-193@test.local", PrivateSecond), "Synthetic authority", true)));
        var company = created.Tenant.Company.Id;
        var before = Assert.IsType<PrivacyRepresentationStatus>((await legal.StatusAsync(company, null)).Representation);
        var repCredential = await db.Users.Where(x => x.Id == before.UserId)
            .Select(x => new { x.PasswordHash, x.SessionVersion }).SingleAsync();
        await legal.HandoffAsync(new(admin, Initial, Private, Private));
        Assert.True((await legal.StatusAsync(company, null)).InitialAdminPasswordReady);
        Assert.Equal("PRIVACY_REISSUE_PASSWORD_REUSED", (await Assert.ThrowsAsync<PlatformException>(() =>
            legal.ReissueInitialAdminAsync(company, new(Private, "Synthetic administrator identity", true)))).Message);
        await legal.ReissueInitialAdminAsync(company, new(PrivateSecond, "Synthetic administrator identity", true));
        var after = await legal.StatusAsync(company, null);
        Assert.Equal(before, after.Representation);
        Assert.Equal(repCredential, await db.Users.Where(x => x.Id == before.UserId)
            .Select(x => new { x.PasswordHash, x.SessionVersion }).SingleAsync());
        Assert.False(after.InitialAdminPasswordReady);
        Assert.Equal(401, (await Assert.ThrowsAsync<PlatformException>(() =>
            legal.HandoffAsync(new(admin, Private, Initial, Initial)))).StatusCode);
        await legal.HandoffAsync(new(admin, PrivateSecond, Private, Private));
        Assert.True((await legal.StatusAsync(company, null)).InitialAdminPasswordReady);
        var audit = Assert.Single(await db.PlatformTenantEvents
            .Where(e => e.CompanyId == company && e.EventType == PlatformTenantEventType.InitialAdminCredentialReissued).ToListAsync());
        Assert.Equal("Synthetic administrator identity", audit.Reason);

        var adminCredential = await db.Users.Where(x => x.CompanyId == company && x.Username == admin)
            .Select(x => new { x.PasswordHash, x.SessionVersion }).SingleAsync();
        Assert.Equal("PRIVACY_REISSUE_PASSWORD_REUSED", (await Assert.ThrowsAsync<PlatformException>(() =>
            legal.ReissueProvisionalAsync(company, before.Id, new(PrivateSecond, "Synthetic representative identity", true)))).Message);
        await legal.ReissueProvisionalAsync(company, before.Id, new(Private, "Synthetic representative identity", true));
        var replacement = await db.PrivacyRepresentations.AsNoTracking()
            .SingleAsync(x => x.CompanyId == company && x.ReissuedFromId == before.Id);
        Assert.Null(replacement.CustodyVerifiedAt);
        Assert.Equal(repCredential.SessionVersion + 1, await db.Users.Where(x => x.Id == before.UserId)
            .Select(x => x.SessionVersion).SingleAsync());
        Assert.Equal(adminCredential, await db.Users.Where(x => x.CompanyId == company && x.Username == admin)
            .Select(x => new { x.PasswordHash, x.SessionVersion }).SingleAsync());
        Assert.Equal(401, (await Assert.ThrowsAsync<PlatformException>(() =>
            legal.HandoffAsync(new(rep, PrivateSecond, Initial, Initial)))).StatusCode);
    }

    [Fact]
    public async Task First_activation_requires_current_legal_release_and_custody_preserves_prior_evidence()
    {
        await using var db = database.CreateDbContext();
        var platform = await PlatformAsync(db);
        var legal = Legal(db, platform);
        var tenant = new PlatformTenantService(db, platform, Clock, new TenantAdministrationGuard(db), legal);
        var created = await tenant.ProvisionAsync(new(Guid.NewGuid(),
            new("Synthetic privacy", "9000000193001", "America/Guayaquil"), new("Matriz", "Synthetic avenue 193"),
            new("Caja"), new("rep-193", "rep-193@test.local", Initial)));
        var company = created.Tenant.Company.Id;
        var representative = await db.Users.AsNoTracking().SingleAsync();
        await legal.PublishAsync(Release("v1"));
        await legal.DesignateAsync(company, new(representative.Id, "synthetic power of representation", false, true));
        await legal.HandoffAsync(new(representative.Username, Initial, Private));
        var first = await db.PrivacyRepresentations.AsNoTracking().SingleAsync();
        await legal.VerifyCustodyAsync(company, first.Id, new("handoff verified case 1", true));
        var review = await legal.ReviewAsync(new(representative.Username, Private));
        var approval = new PrivacyEnrollmentConfirmation(representative.Username, Private, first.Id, review.Document.Id, true, true);
        async Task ConfirmAsync()
        {
            await using var separate = database.CreateDbContext();
            await Legal(separate, platform).ConfirmAsync(approval);
        }
        await Task.WhenAll(ConfirmAsync(), ConfirmAsync());
        Assert.Equal(4, await db.PrivacyLegalEvidence.CountAsync());
        await legal.PublishAsync(Release("v2"));
        Assert.Equal("PRIVACY_REVIEW_STALE", (await Assert.ThrowsAsync<PlatformException>(() => legal.ConfirmAsync(approval))).Message);
        Assert.Equal("PRIVACY_FIRST_ACTIVATION_REQUIREMENTS", (await Assert.ThrowsAsync<PlatformException>(() =>
            tenant.SetActiveAsync(company, true, new("synthetic activation")))).Message);

        var current = await legal.ReviewAsync(new(representative.Username, Private));
        await legal.ConfirmAsync(approval with { ReleaseId = current.Document.Id });
        var user = await db.Users.SingleAsync();
        user.PasswordHash = new PasswordHasher<User>().HashPassword(user, PrivateSecond);
        ++user.SessionVersion;
        await db.SaveChangesAsync();
        await legal.HandoffAsync(new(representative.Username, PrivateSecond, Private));
        var reps = await db.PrivacyRepresentations.AsNoTracking().OrderBy(x => x.Id).ToListAsync();
        Assert.Equal(2, reps.Count);
        Assert.NotNull(reps[0].RevokedAt);
        Assert.Equal("handoff verified case 1", reps[0].CustodyReference);
        Assert.Null(reps[1].CustodyVerifiedAt);
        await legal.VerifyCustodyAsync(company, reps[1].Id, new("handoff verified case 2", true));
        Assert.False((await legal.ReviewAsync(new(representative.Username, Private))).ContractRecorded);
        Assert.Equal("PRIVACY_FIRST_ACTIVATION_REQUIREMENTS", (await Assert.ThrowsAsync<PlatformException>(() =>
            tenant.SetActiveAsync(company, true, new("synthetic activation")))).Message);
        await legal.ConfirmAsync(approval with { RepresentationId = reps[1].Id, ReleaseId = current.Document.Id, ReceivedPolicy = false });
        Assert.False((await legal.ReviewAsync(new(representative.Username, Private))).PolicyReceived);
        Assert.Equal("PRIVACY_FIRST_ACTIVATION_REQUIREMENTS", (await Assert.ThrowsAsync<PlatformException>(() =>
            tenant.SetActiveAsync(company, true, new("synthetic activation")))).Message);
        await legal.ConfirmAsync(approval with { RepresentationId = reps[1].Id, ReleaseId = current.Document.Id, AcceptContract = false });
        Assert.True((await tenant.SetActiveAsync(company, true, new("synthetic activation"))).Company.IsActive);
        Assert.Equal(6, await db.PrivacyLegalEvidence.CountAsync(x => x.RepresentationId == first.Id));
        Assert.Equal(3, await db.PrivacyLegalEvidence.CountAsync(x => x.RepresentationId == reps[1].Id));

        // An operational credential rotation does not undo any contract already perfected for v2.
        ++user.SessionVersion;
        await db.SaveChangesAsync();
        await legal.CommunicateRegularizationAsync(company);
        var actor = new OperationalContext { UserId = user.Id, Username = user.Username, CompanyId = company,
            EstablishmentId = user.EstablishmentId!.Value, EmissionPointId = user.EmissionPointId,
            CompanyTimeZoneId = "America/Guayaquil" };
        var accessor = new StaticOperationalContextAccessor(actor);
        var notifications = new InternalNotificationService(db, accessor, new TenantAdministrationGuard(db),
            [new PrivacyNotificationSource(db, Notices(db, actor), legal)], Clock);
        Assert.True(Assert.Single((await notifications.ListAsync(1, 20)).Items,
            x => x.Key.StartsWith("privacy:regularize-contract:")).Resolved);
        await legal.PublishAsync(Release("v3"));
        Assert.False(Assert.Single((await notifications.ListAsync(1, 20)).Items,
            x => x.Key.StartsWith("privacy:regularize-contract:")).Resolved);
    }

    [Fact]
    public async Task Published_notices_are_immutable_tenant_scoped_and_reads_do_not_resolve()
    {
        var first = await TestDataBuilder.CreateTenantAsync(database, "privacy-a", 19301, 2m);
        var second = await TestDataBuilder.CreateTenantAsync(database, "privacy-b", 19302, 2m);
        await using var db = database.CreateDbContext();
        var platform = await PlatformAsync(db);
        await GrantAsync(db, first.OperationalContext, AppPermissions.PrivacyNoticeManage, AppPermissions.PrivacyEvidenceRead);
        var tenant = Notices(db, first.OperationalContext);
        var outsider = Notices(db, second.OperationalContext);
        Assert.Equal(403, (await Assert.ThrowsAsync<PlatformException>(() => outsider.DraftAsync())).StatusCode);
        var blank = await tenant.DraftAsync();
        Assert.False(blank.PendingPublication);
        Assert.Empty(blank.Fields.Purposes);
        Assert.Equal("", blank.Fields.RightsContact);

        var fields = Fields();
        var input = new PrivacyDraftInput(null, fields with { Buyers = fields.Buyers with { OtherInformation = "" } });
        var draft = await tenant.SaveDraftAsync(input);
        Assert.True((await tenant.DraftAsync()).PendingPublication);
        Assert.Null(await tenant.PublicIdAsync());
        var preview = await tenant.PreviewAsync(draft.Fields);
        Assert.DoesNotContain("users only", preview.BuyersText);
        Assert.Contains("As required by synthetic obligations.", preview.BuyersText);
        Assert.DoesNotContain("As required by synthetic obligations..", preview.BuyersText);
        Assert.DoesNotContain("Información complementaria:", preview.BuyersText);
        var request = new PrivacyPublishInput(draft.Revision!.Value, preview.Hash, true);
        async Task<PrivacyPublishedNotice> PublishAsync()
        {
            await using var separate = database.CreateDbContext();
            return await Notices(separate, first.OperationalContext).PublishAsync(request);
        }
        var versions = await Task.WhenAll(PublishAsync(), PublishAsync());
        Assert.Equal(versions[0], versions[1]);
        Assert.Equal(1, await db.PrivacyNotices.CountAsync());
        Assert.False((await tenant.DraftAsync()).PendingPublication);
        Assert.Equal(404, (await Assert.ThrowsAsync<PlatformException>(() => outsider.VersionAsync(1))).StatusCode);
        Assert.Equal(409, (await Assert.ThrowsAsync<PlatformException>(() => outsider.ReceiveAsync(1, false, true))).StatusCode);
        Assert.Equal(preview.BuyersText, (await outsider.BuyersAsync(versions[0].PublicId)).Text);

        var legal = Legal(db, platform);
        await legal.CommunicateRegularizationAsync(first.CompanyId);
        var notifications = new InternalNotificationService(db, new StaticOperationalContextAccessor(first.OperationalContext),
            new TenantAdministrationGuard(db), [new PrivacyNotificationSource(db, tenant, legal)], Clock);
        var pending = Assert.Single((await notifications.ListAsync(1, 20)).Items, x => x.Key == "privacy:notice:1");
        await notifications.MarkReadAsync(pending.Key);
        var read = Assert.Single((await notifications.ListAsync(1, 20)).Items, x => x.Key == pending.Key);
        Assert.True(read.Read);
        Assert.False(read.Resolved);
        await tenant.ReceiveAsync(1, false, true);
        await tenant.ReceiveAsync(1, false, true);
        Assert.Single(await tenant.EvidenceAsync(1, true));
        Assert.Empty(await outsider.EvidenceAsync(1, true));
        var regularization = (await notifications.ListAsync(1, 20)).Items.Where(x => x.Key.StartsWith("privacy:regularize-")).ToArray();
        Assert.Equal(2, regularization.Length);
        Assert.All(regularization, x => { Assert.False(x.Resolved); Assert.Equal(Clock.UtcNow.AddDays(30), x.DueAt); });
        Assert.True(await db.Companies.AllAsync(x => x.IsActive));

        var updated = await tenant.SaveDraftAsync(new(draft.Revision, draft.Fields with { RightsContact = "derechos2@test.local" }));
        Assert.True((await tenant.DraftAsync()).PendingPublication);
        Assert.Equal(preview.UsersText, (await tenant.VersionAsync(1)).UsersText);
        await tenant.PublishAsync(new(updated.Revision!.Value, (await tenant.PreviewAsync(updated.Fields)).Hash, true));
        Assert.Equal(2, (await outsider.BuyersAsync(versions[0].PublicId)).Version);
        Assert.Equal("PRIVACY_REVIEW_STALE", (await Assert.ThrowsAsync<PlatformException>(() => tenant.ReceiveAsync(1, false, true))).Message);
        Assert.Equal(preview.UsersText, (await tenant.VersionAsync(1)).UsersText);
        Assert.Equal(1, await db.PrivacyNoticeReceipts.CountAsync());

        // Seed the text a previous renderer would have stored and retry that published draft.
        var legacy = await db.PrivacyNotices.SingleAsync(n => n.CompanyId == first.CompanyId && n.Version == 2);
        legacy.BuyersText = legacy.BuyersText.Replace("synthetic obligations.", "synthetic obligations..", StringComparison.Ordinal);
        await db.SaveChangesAsync();
        var legacyPreview = await tenant.PreviewAsync(updated.Fields);
        Assert.Equal(legacy.BuyersText, legacyPreview.BuyersText);
        var retry = await tenant.PublishAsync(new(updated.Revision!.Value, legacyPreview.Hash, true));
        Assert.Equal(2, retry.Version.Version);
        Assert.Equal(legacy.BuyersText, (await outsider.BuyersAsync(retry.PublicId)).Text);
    }

    [Fact]
    public async Task Own_operation_requires_verified_operator_identity_and_never_records_contract()
    {
        await using var db = database.CreateDbContext();
        var platform = await PlatformAsync(db);
        var legal = Legal(db, platform);
        var guard = new TenantAdministrationGuard(db);
        var tenant = new PlatformTenantService(db, platform, Clock, guard, legal);
        const string ownRuc = "9000000194001";
        var provisioned = await tenant.ProvisionAsync(new(Guid.NewGuid(),
            new("Synthetic own operation", ownRuc, "America/Guayaquil"), new("Matriz", "Synthetic avenue 194"),
            new("Caja"), new("rep-own-193", "rep-own-193@test.local", Initial)));
        var companyId = provisioned.Tenant.Company.Id;
        var actor = await db.Users.AsNoTracking().SingleAsync();
        var origin = new PrivacyRepresentationInput(actor.Id, "synthetic same person verification", true, true);
        Assert.Equal("PRIVACY_OWN_OPERATION_NOT_VERIFIED", (await Assert.ThrowsAsync<PlatformException>(() =>
            legal.DesignateAsync(companyId, origin))).Message);
        var own = new PrivacyLegalService(db, platform, guard, Clock,
            new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Privacy:VerifiedOperatorRuc"] = ownRuc }).Build());
        await own.DesignateAsync(companyId, origin);
        await own.HandoffAsync(new(actor.Username, Initial, Private));
        var rep = await db.PrivacyRepresentations.AsNoTracking().SingleAsync();
        await own.VerifyCustodyAsync(companyId, rep.Id, new("synthetic custody for own operation", true));
        await own.PublishAsync(Release("own-v1") with { Policy = "  exact synthetic policy\n" });
        var review = await own.ReviewAsync(new(actor.Username, Private));
        Assert.Equal("  exact synthetic policy\n", review.Document.Policy);
        Assert.Empty(review.Document.Terms);
        Assert.Empty(review.Document.ProcessingAgreement);
        Assert.Equal("PRIVACY_CONTRACT_NOT_APPLICABLE", (await Assert.ThrowsAsync<PlatformException>(() =>
            own.ConfirmAsync(new(actor.Username, Private, rep.Id, review.Document.Id, true, false)))).Message);
        await own.ConfirmAsync(new(actor.Username, Private, rep.Id, review.Document.Id, false, true));
        Assert.Equal(new[] { "EnrollmentReceipt", "PolicyReceived" },
            await db.PrivacyLegalEvidence.OrderBy(x => x.Kind).Select(x => x.Kind).ToArrayAsync());
        Assert.True((await new PlatformTenantService(db, platform, Clock, guard, own)
            .SetActiveAsync(companyId, true, new("synthetic own first activation"))).Company.IsActive);
    }

    [Fact]
    public async Task Migration_permissions_change_only_admin_and_do_not_create_retroactive_evidence()
    {
        await using var baseline = await database.UseMigrationBaselineAsync("20261204210001_AddAutomaticInvoiceEmailOutbox");
        var tenant = await TestDataBuilder.CreateTenantAsync(database, "privacy-migration", 19303, 1m);
        await using var db = database.CreateDbContext();
        var cashier = await db.Roles.SingleAsync(x => x.CompanyId == tenant.CompanyId && x.Code == AppRoles.Cashier);
        var admin = new Role { CompanyId = tenant.CompanyId, Code = AppRoles.Admin, Name = "Synthetic admin",
            IsActive = true, CreatedAt = Clock.UtcNow, AuthorizationVersion = 7 };
        cashier.AuthorizationVersion = 7;
        db.Roles.Add(admin);
        await db.SaveChangesAsync();
        await db.GetService<IMigrator>().MigrateAsync();
        db.ChangeTracker.Clear();
        Assert.Equal(8, await db.Roles.Where(x => x.Id == admin.Id).Select(x => x.AuthorizationVersion).SingleAsync());
        Assert.Equal(7, await db.Roles.Where(x => x.Id == cashier.Id).Select(x => x.AuthorizationVersion).SingleAsync());
        Assert.Equal(2, await db.RolePermissions.CountAsync(x => x.RoleId == admin.Id && x.Permission.Code.StartsWith("PRIVACY_")));
        Assert.False(await db.RolePermissions.AnyAsync(x => x.RoleId == cashier.Id && x.Permission.Code.StartsWith("PRIVACY_")));
        Assert.True(await db.Companies.Where(x => x.Id == tenant.CompanyId).Select(x => x.IsActive).SingleAsync());
        Assert.Empty(await db.PrivacyTenants.ToListAsync());
        Assert.Empty(await db.PrivacyLegalEvidence.ToListAsync());
    }

    private static PrivacyNoticeFields Fields() => new("Synthetic controller", "derechos@test.local",
        new("users only", "None in lab", "None in lab", "Synthetic employee details"),
        new("Buyer data", "None in lab", "None in lab", "Synthetic buyer details"),
        [new("users", "accounts", "contract", "Until synthetic account ends"),
         new("buyers", "invoice", "law", "As required by synthetic obligations.")]);
    private static PrivacyLegalInput Release(string version) =>
        new(version, "Synthetic terms", "Synthetic agreement", "Synthetic policy", "LAB-193", true);
    private static PrivacyNoticeService Notices(PosDbContext db, OperationalContext actor) =>
        new(db, new StaticOperationalContextAccessor(actor), new TenantAdministrationGuard(db), Clock);
    private static PrivacyLegalService Legal(PosDbContext db, IPlatformContextAccessor actor) =>
        new(db, actor, new TenantAdministrationGuard(db), Clock, Config);

    private static async Task<IPlatformContextAccessor> PlatformAsync(PosDbContext db)
    {
        await PlatformBootstrap.RunAsync(db, new PlatformBootstrapOptions { Enabled = true, Username = "platform-193",
            Password = Initial, Email = "platform-193@test.local" });
        var actor = await db.PlatformUsers.AsNoTracking().SingleAsync();
        return new PlatformActor(new(actor.Id, actor.Username, actor.Email, actor.SessionVersion));
    }
    private static async Task GrantAsync(PosDbContext db, OperationalContext actor, params string[] codes)
    {
        var roleId = await db.Users.Where(x => x.Id == actor.UserId).Select(x => x.RoleId).SingleAsync();
        foreach (var code in codes)
            db.RolePermissions.Add(new RolePermission { RoleId = roleId,
                Permission = new Permission { Code = code, Description = code, IsActive = true, CreatedAt = Clock.UtcNow } });
        await db.SaveChangesAsync();
    }
    private sealed class PlatformActor(PlatformContext actor) : IPlatformContextAccessor
    {
        public Task<PlatformContext> GetRequiredContextAsync() => Task.FromResult(actor);
    }
}
