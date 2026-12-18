using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Security;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;

namespace Pos.Backend.Api.Infrastructure.Services;

public sealed class PrivacyLegalService(PosDbContext db, IPlatformContextAccessor platform,
    TenantAdministrationGuard guard, IBusinessClockService clock, IConfiguration configuration)
{
    private const long ReleaseLock = 193_20261218;
    internal const string Terms = "TermsAccepted";
    internal const string Dpa = "DpaAccepted";
    internal const string Policy = "PolicyReceived";
    private const string EnrollmentReceipt = "EnrollmentReceipt";
    private static readonly PasswordHasher<User> Hasher = new();
    private static readonly User Dummy = new();
    private static readonly string DummyHash = Hasher.HashPassword(Dummy, Guid.NewGuid().ToString());

    public async Task<PrivacyLegalDocument> PublishAsync(PrivacyLegalInput request)
    {
        if (!request.Confirmed) throw Error("PRIVACY_LEGAL_APPROVAL_REQUIRED");
        var version = RequireText(request.Version, 40);
        var terms = ExactDocument(request.Terms);
        var dpa = ExactDocument(request.ProcessingAgreement);
        var policy = ExactDocument(request.Policy);
        var reference = RequireText(request.ApprovalReference, 240);
        var actor = await platform.GetRequiredContextAsync();
        await using var tx = await db.Database.BeginTransactionAsync();
        await LockPlatformAsync(actor);
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock({ReleaseLock})");
        var release = await db.PrivacyLegalReleases.SingleOrDefaultAsync(x => x.Version == version);
        if (release is not null)
        {
            if (release.Terms != terms || release.ProcessingAgreement != dpa || release.Policy != policy
                || release.ApprovalReference != reference)
                throw Error("PRIVACY_VERSION_ALREADY_EXISTS", 409);
            return Document(release);
        }
        release = new PrivacyLegalRelease { Version = version, Terms = terms, ProcessingAgreement = dpa, Policy = policy,
            ApprovalReference = reference, PlatformUserId = actor.UserId, PublishedAt = clock.UtcNow };
        db.PrivacyLegalReleases.Add(release);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Document(release);
    }

    public async Task<PrivacyPlatformStatus> StatusAsync(int companyId, string? search)
    {
        await platform.GetRequiredContextAsync();
        if (!await db.Companies.AnyAsync(x => x.Id == companyId)) throw Error("TENANT_NOT_FOUND", 404);
        var state = await db.PrivacyTenants.AsNoTracking().SingleOrDefaultAsync(x => x.CompanyId == companyId);
        var rep = await ActiveRepresentation(companyId).SingleOrDefaultAsync();
        var representation = rep is null ? null : await db.Users.Where(x => x.Id == rep.UserId && x.CompanyId == companyId)
            .Select(x => new PrivacyRepresentationStatus(rep.Id, x.Id, x.Username, rep.Reference, rep.OwnOperation, rep.VerifiedAt,
                rep.HandoffSessionVersion == x.SessionVersion, rep.HandoffSessionVersion == x.SessionVersion && rep.CustodyVerifiedAt != null))
            .SingleAsync();
        var candidates = db.Users.Where(x => x.CompanyId == companyId && x.IsActive);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var query = RequireText(search, 100);
            candidates = candidates.Where(x => x.Username.Contains(query));
        }
        return new(state?.FirstActivationPending == true, state?.RegularizationCommunicatedAt, representation,
            await ReadyAsync(companyId),
            await candidates.OrderBy(x => x.Username).Take(30)
                .Select(x => new PrivacyRepresentativeCandidate(x.Id, x.Username)).ToListAsync());
    }

    public async Task DesignateAsync(int companyId, PrivacyRepresentationInput request)
    {
        if (!request.Verified) throw Error("PRIVACY_REPRESENTATION_VERIFICATION_REQUIRED");
        var reference = RequireText(request.Reference, 240);
        var actor = await platform.GetRequiredContextAsync();
        await using var tx = await guard.BeginChangeAsync(companyId);
        await LockPlatformAsync(actor);
        var company = await db.Companies.AsNoTracking().SingleOrDefaultAsync(x => x.Id == companyId)
            ?? throw Error("TENANT_NOT_FOUND", 404);
        if (!await EligibleUsers(companyId).AnyAsync(x => x.Id == request.UserId))
            throw Error("PRIVACY_REPRESENTATIVE_NOT_ELIGIBLE", 409);
        if (request.OwnOperation && (!ValidOwnOperation(company.Ruc) ||
            (await db.PrivacyRepresentations.AnyAsync(x => x.CompanyId == companyId && !x.OwnOperation)
                && await db.PrivacyLegalEvidence.AnyAsync(x => x.CompanyId == companyId && x.Kind == Terms))))
            throw Error("PRIVACY_OWN_OPERATION_NOT_VERIFIED", 409);
        var prior = await ActiveRepresentation(companyId).SingleOrDefaultAsync();
        if (prior?.UserId == request.UserId && prior.OwnOperation == request.OwnOperation && prior.Reference == reference)
            return;
        if (prior?.Id != request.ExpectedRepresentationId)
            throw Error("PRIVACY_REVIEW_STALE", 409);
        await RevokeAsync(prior, actor.UserId);
        db.PrivacyRepresentations.Add(new PrivacyRepresentation { CompanyId = companyId, UserId = request.UserId,
            VerifiedByPlatformUserId = actor.UserId, Reference = reference, OwnOperation = request.OwnOperation,
            VerifiedAt = clock.UtcNow });
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    public async Task RevokeAsync(int companyId, int representationId)
    {
        var actor = await platform.GetRequiredContextAsync();
        await using var tx = await guard.BeginChangeAsync(companyId);
        await LockPlatformAsync(actor);
        var current = await ActiveRepresentation(companyId).SingleOrDefaultAsync(x => x.Id == representationId);
        await RevokeAsync(current, actor.UserId);
        await tx.CommitAsync();
    }

    public async Task CommunicateRegularizationAsync(int companyId)
    {
        var actor = await platform.GetRequiredContextAsync();
        await using var tx = await guard.BeginChangeAsync(companyId);
        await LockPlatformAsync(actor);
        if (!await db.Companies.AnyAsync(x => x.Id == companyId && x.IsActive))
            throw Error("PRIVACY_REGULARIZATION_ACTIVE_ONLY", 409);
        var state = await db.PrivacyTenants.FindAsync(companyId);
        if (state is null)
        {
            state = new PrivacyTenant { CompanyId = companyId };
            db.PrivacyTenants.Add(state);
        }
        state.RegularizationCommunicatedAt ??= clock.UtcNow;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    public async Task<PrivacyEnrollmentReview> ReviewAsync(PrivacyReviewRequest request)
    {
        var candidate = await VerifyCredentialsAsync(request.Username, request.Password);
        await using var tx = await guard.BeginChangeAsync(candidate.CompanyId);
        var eligibility = await ResolveAsync(candidate);
        RequireCustody(eligibility.Rep, candidate.SessionVersion);
        var document = await GetCurrentUnderLockAsync(db) ?? throw Error("PRIVACY_LEGAL_RELEASE_UNAVAILABLE", 409);
        var recorded = await HasContractAsync(eligibility.Rep, document.Id);
        var evidence = Evidence(candidate.CompanyId, candidate.Id, document.Id);
        var received = eligibility.FirstActivationPending
            ? await evidence.AnyAsync(x => x.Kind == EnrollmentReceipt && x.RepresentationId == eligibility.Rep.Id)
            : await evidence.AnyAsync(x => x.Kind == Policy);
        await tx.CommitAsync();
        return new(eligibility.Rep.Id, eligibility.Rep.OwnOperation, eligibility.FirstActivationPending,
            EnrollmentDocument(document, eligibility.Rep), recorded, received);
    }

    public async Task ConfirmAsync(PrivacyEnrollmentConfirmation request)
    {
        if (!request.AcceptContract && !request.ReceivedPolicy) throw Error("PRIVACY_CONFIRMATION_REQUIRED");
        var candidate = await VerifyCredentialsAsync(request.Username, request.Password);
        await using var tx = await guard.BeginChangeAsync(candidate.CompanyId);
        var eligibility = await ResolveAsync(candidate);
        var rep = eligibility.Rep;
        RequireCustody(rep, candidate.SessionVersion);
        var document = await GetCurrentUnderLockAsync(db);
        if (rep.Id != request.RepresentationId || document?.Id != request.ReleaseId)
            throw Error("PRIVACY_REVIEW_STALE", 409);
        if (request.AcceptContract && rep.OwnOperation) throw Error("PRIVACY_CONTRACT_NOT_APPLICABLE", 409);
        var evidence = Evidence(candidate.CompanyId, candidate.Id, request.ReleaseId);
        if (request.AcceptContract)
        {
            await AddEvidenceAsync(evidence, candidate, request.ReleaseId, Terms, rep.Id);
            await AddEvidenceAsync(evidence, candidate, request.ReleaseId, Dpa, rep.Id);
        }
        if (request.ReceivedPolicy)
        {
            await AddEvidenceAsync(evidence, candidate, request.ReleaseId, Policy, null);
            if (eligibility.FirstActivationPending)
                await AddEvidenceAsync(evidence, candidate, request.ReleaseId, EnrollmentReceipt, rep.Id);
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    public async Task EnsureFirstActivationAsync(int companyId)
    {
        var state = await db.PrivacyTenants.FindAsync(companyId);
        if (state?.FirstActivationPending != true) return;
        var release = await GetCurrentUnderLockAsync(db);
        if (release is null || !await ReadyAsync(companyId, release.Id))
            throw Error("PRIVACY_FIRST_ACTIVATION_REQUIREMENTS", 409);
        state.FirstActivationPending = false;
    }

    public async Task HandoffAsync(PrivacyHandoffRequest request)
    {
        if (!PasswordPolicy.IsValid(request.NewPassword) || request.NewPassword == request.Password)
            throw Error("PASSWORD_POLICY_INVALID");
        var candidate = await VerifyCredentialsAsync(request.Username, request.Password);
        var newHash = Hasher.HashPassword(candidate, request.NewPassword);
        await using var tx = await guard.BeginChangeAsync(candidate.CompanyId);
        var eligibility = await ResolveAsync(candidate);
        var rep = eligibility.Rep;
        if (rep.HandoffSessionVersion == candidate.SessionVersion)
            throw Error("PRIVACY_HANDOFF_ALREADY_COMPLETED", 409);
        var user = await db.Users.SingleAsync(x => x.Id == candidate.Id && x.CompanyId == candidate.CompanyId);
        user.PasswordHash = newHash;
        user.SessionVersion = checked(user.SessionVersion + 1);
        if (rep.HandoffSessionVersion is not null)
        {
            // Keep the prior custody evidence and signatures attached to their original representation revision.
            rep.RevokedAt = clock.UtcNow;
            await db.SaveChangesAsync();
            rep = new PrivacyRepresentation { CompanyId = rep.CompanyId, UserId = rep.UserId,
                Reference = rep.Reference, OwnOperation = rep.OwnOperation,
                VerifiedAt = rep.VerifiedAt, VerifiedByPlatformUserId = rep.VerifiedByPlatformUserId };
            db.PrivacyRepresentations.Add(rep);
        }
        rep.HandoffSessionVersion = user.SessionVersion;
        rep.HandoffAt = clock.UtcNow;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    public async Task VerifyCustodyAsync(int companyId, int representationId, PrivacyCustodyInput request)
    {
        if (!request.Verified) throw Error("PRIVACY_CUSTODY_VERIFICATION_REQUIRED");
        var reference = RequireText(request.Reference, 240);
        var actor = await platform.GetRequiredContextAsync();
        await using var tx = await guard.BeginChangeAsync(companyId);
        await LockPlatformAsync(actor);
        var rep = await ActiveRepresentation(companyId).SingleOrDefaultAsync(x => x.Id == representationId);
        if (rep?.HandoffSessionVersion is null || !await EligibleUsers(companyId)
            .AnyAsync(x => x.Id == rep.UserId && x.SessionVersion == rep.HandoffSessionVersion))
            throw Error("PRIVACY_HANDOFF_REQUIRED", 409);
        if (rep.CustodyVerifiedAt is not null)
        {
            if (rep.CustodyReference != reference) throw Error("PRIVACY_CUSTODY_ALREADY_VERIFIED", 409);
            return;
        }
        rep.CustodyReference = reference;
        rep.CustodyVerifiedAt = clock.UtcNow;
        rep.CustodyVerifiedByPlatformUserId = actor.UserId;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    public async Task ReissueProvisionalAsync(int companyId, int representationId, PrivacyProvisionalReissue request)
    {
        var actor = await platform.GetRequiredContextAsync();
        if (!request.Verified) throw Error("PRIVACY_REISSUE_VERIFICATION_REQUIRED");
        var reference = RequireText(request.Reference, 240);
        if (!PasswordPolicy.IsValid(request.NewProvisionalPassword)) throw Error("PASSWORD_POLICY_INVALID");
        var hash = Hasher.HashPassword(Dummy, request.NewProvisionalPassword);

        await using var tx = await guard.BeginChangeAsync(companyId);
        await LockPlatformAsync(actor);
        if (!await db.PrivacyTenants.AnyAsync(x => x.CompanyId == companyId && x.FirstActivationPending)
            || !await db.Companies.AnyAsync(x => x.Id == companyId && !x.IsActive))
            throw Error("PRIVACY_REISSUE_FIRST_ACTIVATION_ONLY", 409);
        var rep = await ActiveRepresentation(companyId).SingleOrDefaultAsync(x => x.Id == representationId)
            ?? throw Error("PRIVACY_REVIEW_STALE", 409);
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == rep.UserId && u.CompanyId == companyId
            && u.IsActive && u.Role.CompanyId == companyId && u.Role.IsActive)
            ?? throw Error("PRIVACY_REPRESENTATIVE_NOT_ELIGIBLE", 409);
        if (Hasher.VerifyHashedPassword(user, user.PasswordHash, request.NewProvisionalPassword) != PasswordVerificationResult.Failed)
            throw Error("PRIVACY_REISSUE_PASSWORD_REUSED", 409);

        await RevokeAsync(rep, actor.UserId);
        user.PasswordHash = hash;
        user.SessionVersion = checked(user.SessionVersion + 1);
        db.PrivacyRepresentations.Add(new PrivacyRepresentation { CompanyId = companyId, UserId = user.Id,
            OwnOperation = rep.OwnOperation, Reference = reference, VerifiedAt = clock.UtcNow, VerifiedByPlatformUserId = actor.UserId,
            ReissuedFromId = rep.Id });
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    internal static Task<PrivacyLegalRelease?> CurrentAsync(PosDbContext db) =>
        db.PrivacyLegalReleases.AsNoTracking().OrderByDescending(x => x.Id).FirstOrDefaultAsync();

    internal static async Task<PrivacyLegalRelease?> GetCurrentUnderLockAsync(PosDbContext db)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock_shared({ReleaseLock})");
        return await CurrentAsync(db);
    }

    private async Task<bool> ReadyAsync(int companyId, int? lockedReleaseId = null)
    {
        var releaseId = lockedReleaseId ?? (await CurrentAsync(db))?.Id;
        if (releaseId is null) return false;
        var rep = await VerifiedRepresentationAsync(companyId);
        return rep is not null && await HasContractAsync(rep, releaseId.Value)
            && await Evidence(companyId, rep.UserId, releaseId.Value)
                .AnyAsync(x => x.Kind == EnrollmentReceipt && x.RepresentationId == rep.Id);
    }

    internal async Task<bool> HasTenantContractAsync(int companyId, int releaseId)
    {
        // Completed contracts remain evidence for this version even if the signer later rotates
        // credentials or leaves. First activation and new signatures use the stricter current proof.
        var signed = await db.PrivacyLegalEvidence
            .Where(x => x.CompanyId == companyId && x.ReleaseId == releaseId && x.RepresentationId != null
                && (x.Kind == Terms || x.Kind == Dpa))
            .GroupBy(x => new { x.UserId, x.RepresentationId }).AnyAsync(g => g.Count() == 2);
        if (signed) return true;
        return await ActiveRepresentation(companyId).AnyAsync(x => x.OwnOperation)
            && ValidOwnOperation(await db.Companies.Where(c => c.Id == companyId).Select(c => c.Ruc).SingleAsync());
    }

    private async Task<PrivacyRepresentation?> VerifiedRepresentationAsync(int companyId)
    {
        var rep = await ActiveRepresentation(companyId).AsNoTracking().SingleOrDefaultAsync();
        if (rep is null || rep.CustodyVerifiedAt is null || !await EligibleUsers(companyId)
            .AnyAsync(u => u.Id == rep.UserId && u.SessionVersion == rep.HandoffSessionVersion))
            return null;
        if (rep.OwnOperation && !ValidOwnOperation(await db.Companies.Where(c => c.Id == companyId)
            .Select(c => c.Ruc).SingleAsync())) return null;
        return rep;
    }

    private IQueryable<User> EligibleUsers(int companyId) => db.Users.AsNoTracking().Where(x =>
        x.CompanyId == companyId && x.IsActive && x.Role.CompanyId == companyId && x.Role.IsActive);

    private IQueryable<PrivacyRepresentation> ActiveRepresentation(int companyId) =>
        db.PrivacyRepresentations.Where(x => x.CompanyId == companyId && x.RevokedAt == null);

    private IQueryable<PrivacyLegalEvidence> Evidence(int companyId, int userId, int releaseId) =>
        db.PrivacyLegalEvidence.Where(x => x.CompanyId == companyId && x.UserId == userId && x.ReleaseId == releaseId);

    private async Task<bool> HasContractAsync(PrivacyRepresentation rep, int releaseId) =>
        rep.OwnOperation || await Evidence(rep.CompanyId, rep.UserId, releaseId)
            .CountAsync(x => x.RepresentationId == rep.Id && (x.Kind == Terms || x.Kind == Dpa)) == 2;

    private async Task AddEvidenceAsync(IQueryable<PrivacyLegalEvidence> existing, User actor, int releaseId, string kind, int? repId)
    {
        if (await existing.AnyAsync(x => x.Kind == kind && x.RepresentationId == repId)) return;
        db.PrivacyLegalEvidence.Add(new PrivacyLegalEvidence { CompanyId = actor.CompanyId, UserId = actor.Id,
            ReleaseId = releaseId, Kind = kind, RepresentationId = repId, RecordedAt = clock.UtcNow });
    }

    private async Task<PrivacyRepresentation?> RevokeAsync(PrivacyRepresentation? rep, int platformUserId)
    {
        if (rep is null) return null;
        rep.RevokedAt = clock.UtcNow;
        rep.RevokedByPlatformUserId = platformUserId;
        await db.SaveChangesAsync();
        return rep;
    }

    private async Task<User> VerifyCredentialsAsync(string? username, string? password)
    {
        username = username?.Trim();
        if (string.IsNullOrEmpty(username) || username.Length > 100 || string.IsNullOrEmpty(password) || password.Length > 1024)
            throw Error("PRIVACY_ENROLLMENT_CREDENTIALS", 401);
        var candidate = await db.Users.AsNoTracking().SingleOrDefaultAsync(x => x.Username == username);
        var valid = Hasher.VerifyHashedPassword(candidate ?? Dummy, candidate?.PasswordHash ?? DummyHash, password)
            != PasswordVerificationResult.Failed;
        if (!valid || candidate is null) throw Error("PRIVACY_ENROLLMENT_CREDENTIALS", 401);
        return candidate;
    }

    private async Task<(PrivacyRepresentation Rep, bool FirstActivationPending)> ResolveAsync(User candidate)
    {
        var current = await EligibleUsers(candidate.CompanyId).Where(x => x.Id == candidate.Id)
            .Select(x => new { x.PasswordHash, x.SessionVersion, x.Company.IsActive, x.Company.Ruc }).SingleOrDefaultAsync();
        var enrollment = await db.PrivacyTenants.AsNoTracking().SingleOrDefaultAsync(x => x.CompanyId == candidate.CompanyId);
        var pending = enrollment?.FirstActivationPending == true;
        var rep = await ActiveRepresentation(candidate.CompanyId).SingleOrDefaultAsync(x => x.UserId == candidate.Id);
        if (current is null || current.PasswordHash != candidate.PasswordHash || current.SessionVersion != candidate.SessionVersion
            || (!pending && !current.IsActive) || rep is null || (rep.OwnOperation && !ValidOwnOperation(current.Ruc)))
            throw Error("PRIVACY_ENROLLMENT_CREDENTIALS", 401);
        return (rep, pending);
    }

    private static void RequireCustody(PrivacyRepresentation rep, long sessionVersion)
    {
        if (rep.HandoffSessionVersion != sessionVersion || rep.CustodyVerifiedAt is null)
            throw Error("PRIVACY_CUSTODY_VERIFICATION_REQUIRED", 409);
    }

    private bool ValidOwnOperation(string ruc) =>
        string.Equals(configuration["Privacy:VerifiedOperatorRuc"], ruc, StringComparison.Ordinal);

    private async Task LockPlatformAsync(PlatformContext actor)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM \"PlatformUsers\" WHERE \"Id\" = {actor.UserId} FOR SHARE");
        await PlatformContextAccessor.RevalidateAsync(db, actor);
    }

    internal static PrivacyLegalDocument Document(PrivacyLegalRelease release) =>
        new(release.Id, release.Version, release.Terms, release.ProcessingAgreement, release.Policy, release.PublishedAt);

    private static PrivacyLegalDocument EnrollmentDocument(PrivacyLegalRelease release, PrivacyRepresentation rep) =>
        rep.OwnOperation ? Document(release) with { Terms = "", ProcessingAgreement = "" } : Document(release);

    internal static string RequireText(string? value, int max)
    {
        value = value?.Trim();
        if (string.IsNullOrEmpty(value) || value.Length > max || value.Contains('\0'))
            throw Error("PRIVACY_FIELDS_INVALID");
        return value;
    }

    private static string ExactDocument(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 40_000 || value.Contains('\0'))
            throw Error("PRIVACY_FIELDS_INVALID");
        return value;
    }

    internal static PlatformException Error(string code, int status = 400) => new(code, status);
}
