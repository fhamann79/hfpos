using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Security;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;
using static Pos.Backend.Api.Infrastructure.Services.PrivacyLegalService;

namespace Pos.Backend.Api.Infrastructure.Services;

public sealed class PrivacyNoticeService(PosDbContext db, IOperationalContextAccessor accessor,
    TenantAdministrationGuard guard, IBusinessClockService clock)
{
    public async Task<PrivacySelfStatus> SelfAsync()
    {
        var actor = await accessor.GetRequiredContextAsync();
        var release = await CurrentAsync(db);
        var notice = await LatestAsync(actor.CompanyId);
        var permissions = Permissions(actor);
        return new(release is null ? null : PolicyOnly(release),
            release is not null && await HasPolicyAsync(actor, release.Id),
            notice, notice is not null && await HasReceiptAsync(actor, notice.Version),
            await permissions.AnyAsync(p => p.Code == AppPermissions.PrivacyNoticeManage),
            await permissions.AnyAsync(p => p.Code == AppPermissions.PrivacyEvidenceRead));
    }

    public async Task<PrivacyDraftView> DraftAsync()
    {
        var actor = await accessor.GetRequiredContextAsync();
        await RequireAsync(actor, AppPermissions.PrivacyNoticeManage);
        var draft = await db.PrivacyNoticeDrafts.AsNoTracking()
            .Where(x => x.CompanyId == actor.CompanyId)
            .Select(x => new
            {
                Draft = x,
                Pending = !db.PrivacyNotices.Any(n => n.CompanyId == x.CompanyId && n.DraftRevision == x.Revision)
            })
            .SingleOrDefaultAsync();
        if (draft is not null) return new(draft.Draft.Revision, ReadFields(draft.Draft), draft.Pending);
        var name = await db.Companies.Where(x => x.Id == actor.CompanyId).Select(x => x.TradeName ?? x.Name).SingleAsync();
        var blank = new PrivacyAudience("", "", "", "");
        return new(null, new(name, "", blank, blank, []), false);
    }

    public async Task<PrivacyDraftView> SaveDraftAsync(PrivacyDraftInput input)
    {
        var json = JsonSerializer.Serialize(input.Fields);
        if (json.Length > 30_000 || input.Fields?.Users is null || input.Fields.Buyers is null
            || input.Fields.Purposes is null || input.Fields.Purposes.Count > 12
            || input.Fields.Purposes.Any(x => x is null || x.Audience is not ("users" or "buyers")
                || x.Purpose is null || !PrivacyNoticeTemplate.Purposes.ContainsKey(x.Purpose)))
            throw Error("PRIVACY_NOTICE_FIELDS_INVALID");
        var actor = await accessor.GetRequiredContextAsync();
        await using var tx = await db.Database.BeginTransactionAsync();
        await guard.LockExclusiveOperationalWriteAsync(actor);
        await RequireAsync(actor, AppPermissions.PrivacyNoticeManage);
        var draft = await db.PrivacyNoticeDrafts.FindAsync(actor.CompanyId);
        if (draft?.Revision != input.Revision)
        {
            if (draft is not null && draft.Fields == json) return new(draft.Revision, ReadFields(draft));
            throw Error("PRIVACY_DRAFT_STALE", 409);
        }
        if (draft is null)
        {
            draft = new PrivacyNoticeDraft { CompanyId = actor.CompanyId };
            db.PrivacyNoticeDrafts.Add(draft);
        }
        if (draft.Fields != json)
        {
            draft.Revision = Guid.NewGuid();
            draft.Fields = json;
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return new(draft.Revision, ReadFields(draft));
    }

    public async Task<PrivacyNoticePreview> PreviewAsync(PrivacyNoticeFields fields)
    {
        var actor = await accessor.GetRequiredContextAsync();
        await RequireAsync(actor, AppPermissions.PrivacyNoticeManage);
        // A saved revision can predate the current renderer. Keep its preview and retry identity.
        var json = JsonSerializer.Serialize(fields);
        var stored = await (
            from draft in db.PrivacyNoticeDrafts
            join notice in db.PrivacyNotices
                on new { draft.CompanyId, Revision = draft.Revision }
                equals new { notice.CompanyId, Revision = notice.DraftRevision }
            where draft.CompanyId == actor.CompanyId && draft.Fields == json
            select new { notice.UsersText, notice.BuyersText }
        ).SingleOrDefaultAsync();
        return stored is null ? PrivacyNoticeTemplate.Render(fields)
            : new(stored.UsersText, stored.BuyersText, PrivacyNoticeTemplate.Hash(stored.UsersText, stored.BuyersText));
    }

    public async Task<PrivacyPublishedNotice> PublishAsync(PrivacyPublishInput request)
    {
        if (!request.Confirmed || request.Revision == Guid.Empty || request.PreviewHash?.Length != 64)
            throw Error("PRIVACY_PUBLICATION_CONFIRMATION_REQUIRED");
        var actor = await accessor.GetRequiredContextAsync();
        await using var tx = await db.Database.BeginTransactionAsync();
        await guard.LockExclusiveOperationalWriteAsync(actor);
        await RequireAsync(actor, AppPermissions.PrivacyNoticeManage);
        var existing = await db.PrivacyNotices.AsNoTracking().SingleOrDefaultAsync(n =>
            n.CompanyId == actor.CompanyId && n.DraftRevision == request.Revision);
        var state = await db.PrivacyTenants.FindAsync(actor.CompanyId);
        if (existing is not null)
        {
            if (request.PreviewHash != PrivacyNoticeTemplate.Hash(existing.UsersText, existing.BuyersText)
                || state is null) throw Error("PRIVACY_PREVIEW_STALE", 409);
            return new(new(existing.Version, existing.PublishedAt), state.PublicNoticeId);
        }
        var draft = await db.PrivacyNoticeDrafts.FindAsync(actor.CompanyId);
        if (draft is null || draft.Revision != request.Revision) throw Error("PRIVACY_DRAFT_STALE", 409);
        var preview = PrivacyNoticeTemplate.Render(ReadFields(draft));
        if (request.PreviewHash != preview.Hash) throw Error("PRIVACY_PREVIEW_STALE", 409);
        var current = await LatestAsync(actor.CompanyId);
        var notice = new PrivacyNotice { CompanyId = actor.CompanyId, Version = checked((current?.Version ?? 0) + 1),
            PublishedAt = clock.UtcNow, PublishedByUserId = actor.UserId, DraftRevision = draft.Revision,
            UsersText = preview.UsersText, BuyersText = preview.BuyersText };
        if (state is null)
        {
            state = new PrivacyTenant { CompanyId = actor.CompanyId };
            db.PrivacyTenants.Add(state);
        }
        db.PrivacyNotices.Add(notice);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return new(new(notice.Version, notice.PublishedAt), state.PublicNoticeId);
    }

    public async Task<Guid?> PublicIdAsync()
    {
        var actor = await accessor.GetRequiredContextAsync();
        await RequireAsync(actor, AppPermissions.PrivacyNoticeManage);
        if (!await db.PrivacyNotices.AnyAsync(n => n.CompanyId == actor.CompanyId)) return null;
        return await db.PrivacyTenants.Where(x => x.CompanyId == actor.CompanyId).Select(x => (Guid?)x.PublicNoticeId).SingleAsync();
    }

    public async Task<IReadOnlyList<PrivacyNoticeSummary>> HistoryAsync(int before)
    {
        var actor = await accessor.GetRequiredContextAsync();
        return await db.PrivacyNotices.Where(x => x.CompanyId == actor.CompanyId && (before <= 0 || x.Version < before))
            .OrderByDescending(x => x.Version).Take(30).Select(x => new PrivacyNoticeSummary(x.Version, x.PublishedAt)).ToListAsync();
    }

    public async Task<PrivacyNoticeVersion> VersionAsync(int version)
    {
        var actor = await accessor.GetRequiredContextAsync();
        var includeBuyers = await Permissions(actor).AnyAsync(p => p.Code == AppPermissions.PrivacyNoticeManage);
        return await db.PrivacyNotices.Where(x => x.CompanyId == actor.CompanyId && x.Version == version)
            .Select(x => new PrivacyNoticeVersion(x.Version, x.PublishedAt, x.UsersText, includeBuyers ? x.BuyersText : null))
            .SingleOrDefaultAsync() ?? throw Error("PRIVACY_DOCUMENT_NOT_FOUND", 404);
    }

    public async Task<PrivacyBuyerNotice> BuyersAsync(Guid publicId) =>
        await (from tenant in db.PrivacyTenants
               join notice in db.PrivacyNotices on tenant.CompanyId equals notice.CompanyId
               where tenant.PublicNoticeId == publicId
               orderby notice.Version descending
               select new PrivacyBuyerNotice(notice.Version, notice.PublishedAt, notice.BuyersText))
            .FirstOrDefaultAsync() ?? throw Error("PRIVACY_DOCUMENT_NOT_FOUND", 404);

    public async Task<PrivacyLegalDocument> LegalVersionAsync(int id)
    {
        var actor = await accessor.GetRequiredContextAsync();
        var release = await db.PrivacyLegalReleases.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id)
            ?? throw Error("PRIVACY_DOCUMENT_NOT_FOUND", 404);
        var canAudit = await Permissions(actor).AnyAsync(p => p.Code == AppPermissions.PrivacyEvidenceRead);
        var visible = db.PrivacyLegalEvidence.Where(x => x.CompanyId == actor.CompanyId && x.ReleaseId == id
            && (x.UserId == actor.UserId || canAudit)
            && (x.RepresentationId == null || db.PrivacyRepresentations.Any(r =>
                r.CompanyId == x.CompanyId && r.Id == x.RepresentationId && r.CustodyVerifiedAt != null)));
        var signed = await visible.AnyAsync(x => x.Kind == Terms);
        if (!signed && !await visible.AnyAsync(x => x.Kind == Policy) && (await CurrentAsync(db))?.Id != id)
            throw Error("PRIVACY_DOCUMENT_NOT_FOUND", 404);
        return signed ? Document(release) with { ProcessingAgreement = await visible.AnyAsync(x => x.Kind == Dpa)
            ? release.ProcessingAgreement : "" } : PolicyOnly(release);
    }

    public async Task<PrivacyPublicPolicy> PublicPolicyAsync()
    {
        var release = await CurrentAsync(db) ?? throw Error("PRIVACY_DOCUMENT_NOT_FOUND", 404);
        return new(release.Version, release.PublishedAt, release.Policy);
    }

    public async Task ReceiveAsync(int version, bool platformPolicy, bool received)
    {
        if (!received) throw Error("PRIVACY_CONFIRMATION_REQUIRED");
        var actor = await accessor.GetRequiredContextAsync();
        await using var tx = await db.Database.BeginTransactionAsync();
        await guard.LockExclusiveOperationalWriteAsync(actor);
        if (platformPolicy)
        {
            if ((await GetCurrentUnderLockAsync(db))?.Id != version) throw Error("PRIVACY_REVIEW_STALE", 409);
            if (await HasPolicyAsync(actor, version)) return;
            db.PrivacyLegalEvidence.Add(new PrivacyLegalEvidence { CompanyId = actor.CompanyId, UserId = actor.UserId,
                ReleaseId = version, Kind = Policy, RecordedAt = clock.UtcNow });
        }
        else
        {
            if ((await LatestAsync(actor.CompanyId))?.Version != version) throw Error("PRIVACY_REVIEW_STALE", 409);
            if (await HasReceiptAsync(actor, version)) return;
            db.PrivacyNoticeReceipts.Add(new PrivacyNoticeReceipt { CompanyId = actor.CompanyId, UserId = actor.UserId,
                Version = version, ReceivedAt = clock.UtcNow });
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    internal Task<PrivacyNoticeSummary?> LatestAsync(int companyId) =>
        db.PrivacyNotices.Where(x => x.CompanyId == companyId).OrderByDescending(x => x.Version)
            .Select(x => new PrivacyNoticeSummary(x.Version, x.PublishedAt)).FirstOrDefaultAsync();

    internal Task<bool> HasPolicyAsync(OperationalContext actor, int id) => db.PrivacyLegalEvidence.AnyAsync(x =>
        x.CompanyId == actor.CompanyId && x.UserId == actor.UserId && x.ReleaseId == id && x.Kind == Policy);

    internal Task<bool> HasReceiptAsync(OperationalContext actor, int version) => db.PrivacyNoticeReceipts.AnyAsync(x =>
        x.CompanyId == actor.CompanyId && x.UserId == actor.UserId && x.Version == version);

    internal IQueryable<Permission> Permissions(OperationalContext actor) => db.Users
        .Where(x => x.Id == actor.UserId && x.CompanyId == actor.CompanyId && x.Role.CompanyId == actor.CompanyId)
        .SelectMany(x => x.Role.RolePermissions).Select(x => x.Permission).Where(x => x.IsActive);

    public async Task<IReadOnlyList<PrivacyEvidenceEntry>> EvidenceAsync(int page, bool own)
    {
        var actor = await accessor.GetRequiredContextAsync();
        if (!own) await RequireAsync(actor, AppPermissions.PrivacyEvidenceRead);
        var legal = from evidence in db.PrivacyLegalEvidence
                    join release in db.PrivacyLegalReleases on evidence.ReleaseId equals release.Id
                    join user in db.Users on evidence.UserId equals user.Id
                    where evidence.CompanyId == actor.CompanyId && user.CompanyId == actor.CompanyId
                        && (!own || evidence.UserId == actor.UserId)
                        && (evidence.Kind == Terms || evidence.Kind == Dpa || evidence.Kind == Policy)
                        && (evidence.RepresentationId == null || db.PrivacyRepresentations.Any(r => r.CompanyId == evidence.CompanyId
                            && r.Id == evidence.RepresentationId && r.CustodyVerifiedAt != null))
                    select new { Key = evidence.Id, evidence.Kind, DocumentId = release.Id, release.Version,
                        user.Username, evidence.RecordedAt };
        var notices = from receipt in db.PrivacyNoticeReceipts
                      join user in db.Users on receipt.UserId equals user.Id
                      where receipt.CompanyId == actor.CompanyId && user.CompanyId == actor.CompanyId
                        && (!own || receipt.UserId == actor.UserId)
                      select new { Key = receipt.UserId, Kind = "NoticeReceived", DocumentId = receipt.Version,
                          Version = receipt.Version.ToString(), user.Username, RecordedAt = receipt.ReceivedAt };
        return await legal.Concat(notices).OrderByDescending(x => x.RecordedAt).ThenBy(x => x.Kind)
            .ThenBy(x => x.Key).ThenBy(x => x.DocumentId)
            .Skip((Math.Clamp(page, 1, 100_000) - 1) * 30).Take(30)
            .Select(x => new PrivacyEvidenceEntry(x.Kind, x.DocumentId, x.Version, x.Username, x.RecordedAt)).ToListAsync();
    }

    private async Task RequireAsync(OperationalContext actor, string permission)
    {
        if (!await Permissions(actor).AnyAsync(p => p.Code == permission)) throw Error("PRIVACY_PERMISSION_REQUIRED", 403);
    }

    private static PrivacyNoticeFields ReadFields(PrivacyNoticeDraft draft) =>
        JsonSerializer.Deserialize<PrivacyNoticeFields>(draft.Fields)!;

    private static PrivacyLegalDocument PolicyOnly(PrivacyLegalRelease release) =>
        Document(release) with { Terms = "", ProcessingAgreement = "" };
}
