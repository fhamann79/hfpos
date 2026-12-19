using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Security;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;
using static Pos.Backend.Api.Infrastructure.Services.PrivacyLegalService;

namespace Pos.Backend.Api.Infrastructure.Services;

public sealed class InternalNotificationService(PosDbContext db, IOperationalContextAccessor accessor,
    TenantAdministrationGuard guard, IEnumerable<IInternalNotificationSource> sources, IBusinessClockService clock)
{
    public async Task<InternalNotificationPage> ListAsync(int page, int size)
    {
        var actor = await accessor.GetRequiredContextAsync();
        var items = await CandidatesAsync(actor);
        var keys = items.Select(x => x.Key).ToArray();
        var read = await db.InternalNotificationReads.Where(x => x.CompanyId == actor.CompanyId && x.UserId == actor.UserId
            && keys.Contains(x.Key)).Select(x => x.Key).ToListAsync();
        size = Math.Clamp(size, 1, 20);
        var skip = (Math.Clamp(page, 1, 100_000) - 1) * size;
        return new(items.Skip(skip).Take(size).Select(x => x with { Read = read.Contains(x.Key) }).ToArray(),
            items.Count - read.Count, items.Count > skip + size);
    }

    public async Task MarkReadAsync(string key)
    {
        var actor = await accessor.GetRequiredContextAsync();
        await using var tx = await db.Database.BeginTransactionAsync();
        await guard.LockOperationalWriteAsync(actor);
        if (key.Length > 96 || !(await CandidatesAsync(actor)).Any(x => x.Key == key))
            throw Error("NOTIFICATION_NOT_FOUND", 404);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "InternalNotificationReads" ("CompanyId", "UserId", "Key", "ReadAt")
            VALUES ({actor.CompanyId}, {actor.UserId}, {key}, {clock.UtcNow})
            ON CONFLICT ("CompanyId", "UserId", "Key") DO NOTHING
            """);
        await tx.CommitAsync();
    }

    private async Task<List<InternalNotification>> CandidatesAsync(OperationalContext actor)
    {
        var result = new List<InternalNotification>();
        foreach (var source in sources) result.AddRange(await source.GetAsync(actor));
        return result;
    }
}

public sealed class PrivacyNotificationSource(PosDbContext db, PrivacyNoticeService privacy, PrivacyLegalService legal)
    : IInternalNotificationSource
{
    public async Task<IReadOnlyList<InternalNotification>> GetAsync(OperationalContext actor)
    {
        var release = await CurrentAsync(db);
        var notice = await privacy.LatestAsync(actor.CompanyId);
        var result = new List<InternalNotification>();
        if (release is not null)
            result.Add(new($"privacy:policy:{release.Id}", "pendingAction", "Política de privacidad de HF One",
                "privacy", Resolved: await privacy.HasPolicyAsync(actor, release.Id)));
        if (notice is not null)
            result.Add(new($"privacy:notice:{notice.Version}", "pendingAction", "Aviso de privacidad del comercio",
                "privacy", Resolved: await privacy.HasReceiptAsync(actor, notice.Version)));
        if (await privacy.Permissions(actor).AnyAsync(p => p.Code == AppPermissions.PrivacyNoticeManage))
        {
            if (notice is null)
                result.Add(new("privacy:configure", "pendingAction", "Publicar los avisos de privacidad", "privacy"));
            else
                result.Add(new($"privacy:published:{notice.Version}", "information", "Avisos de privacidad publicados", "privacy"));

            var communicated = await db.PrivacyTenants.Where(x => x.CompanyId == actor.CompanyId)
                .Select(x => x.RegularizationCommunicatedAt).SingleOrDefaultAsync();
            if (communicated is not null)
            {
                result.Add(new($"privacy:regularize-contract:{communicated.Value.Ticks}", "pendingAction",
                    "Regularizar el contrato o la operación propia", "privacy", communicated.Value.AddDays(30),
                    Resolved: release is not null && await legal.HasTenantContractAsync(actor.CompanyId, release.Id)));
                result.Add(new($"privacy:regularize-users:{communicated.Value.Ticks}", "pendingAction",
                    "Regularizar las constancias de usuarios", "privacy", communicated.Value.AddDays(30),
                    Resolved: notice is not null && release is not null
                        && !await MissingReceiptsAsync(actor.CompanyId, notice.Version, release.Id)));
            }
        }
        // The first-activation requirement is shown in the limited enrollment flow, never in an operational session.
        return result;
    }

    private Task<bool> MissingReceiptsAsync(int companyId, int version, int legal) =>
        db.Users.AnyAsync(u => u.CompanyId == companyId && u.IsActive
            && (!db.PrivacyNoticeReceipts.Any(r => r.CompanyId == companyId && r.UserId == u.Id && r.Version == version)
                || !db.PrivacyLegalEvidence.Any(r => r.CompanyId == companyId && r.UserId == u.Id
                    && r.Kind == Policy && r.ReleaseId == legal)));
}
