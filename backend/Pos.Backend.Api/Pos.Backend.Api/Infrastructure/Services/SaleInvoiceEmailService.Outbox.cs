using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Enums;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Infrastructure.Data;

namespace Pos.Backend.Api.Infrastructure.Services;

public partial class SaleInvoiceEmailService
{
    private const string Queued = "Queued";
    private const string Sending = "Sending";
    private const string Uncertain = "Uncertain";
    private const string Skipped = "Skipped";
    private const string ManualHandled = "SALE_INVOICE_EMAIL_MANUAL_HANDLED";
    private const string RecipientUnavailable = "SALE_INVOICE_EMAIL_RECIPIENT_UNAVAILABLE";
    private const string SenderUnavailable = "SALE_INVOICE_EMAIL_SENDER_UNAVAILABLE";
    private const string PolicyRevoked = "SALE_INVOICE_EMAIL_POLICY_REVOKED";
    private const string IdentityChanged = "SALE_INVOICE_EMAIL_IDENTITY_CHANGED";
    private const string RetryScheduled = "SALE_INVOICE_EMAIL_RETRY_SCHEDULED";
    private const string SmtpRejected = "SALE_INVOICE_EMAIL_SMTP_REJECTED";
    private const string AttemptsExhausted = "SALE_INVOICE_EMAIL_ATTEMPTS_EXHAUSTED";
    private const int MaxAttempts = 3;

    private sealed record DeliveryScope(int SaleId, int CompanyId, int EstablishmentId, int EmissionPointId);

    internal static async Task EnqueueAutomaticAsync(
        PosDbContext context, Sale sale, SriSubmissionAttempt authorization, DateTime now, CancellationToken ct)
    {
        // Fiscal completion captures committed intent without waiting for a sender configuration edit.
        var visibleRevision = await context.CompanyEmailSettings.AsNoTracking()
            .Where(s => s.CompanyId == sale.CompanyId)
            .Select(s => s.AutomaticInvoiceEmailRevision)
            .SingleOrDefaultAsync(ct);
        if (visibleRevision is not { } revision)
            return;

        var recipient = NormalizeOptional(sale.BuyerEmailSnapshot);
        if (recipient is null || recipient.Length > 320 || !IsValidEmail(recipient))
            recipient = null;

        var delivery = NewDelivery(sale, recipient ?? string.Empty, $"Factura electronica {ValueOrDash(sale.Number)}", now);
        delivery.AutomaticPolicyRevision = revision;
        delivery.AuthorizationAttempt = authorization;
        if (recipient is null)
            SetState(delivery, DeliveryStatusFailed, RecipientUnavailable);
        else
            SetState(delivery, Queued, next: now);
        context.SaleInvoiceEmailDeliveries.Add(delivery);
    }

    internal async Task<List<int>> FindDueAsync(CancellationToken ct)
    {
        var now = await DatabaseTimeAsync(ct);
        var rows = _context.SaleInvoiceEmailDeliveries.AsNoTracking();
        var due = rows.Where(d => d.Status == Queued && d.AuthorizationAttemptId != null
                && d.NextAttemptAt <= now && d.SaleId != null
                && !rows.Any(other => other.SaleId == d.SaleId && other.Status == Sending && other.SendExpiresAt > now))
            .Select(d => new { d.Id, At = d.NextAttemptAt })
            .Concat(rows.Where(d => d.Status == Sending && d.SaleId != null && d.SendExpiresAt <= now)
                .Select(d => new { d.Id, At = d.SendExpiresAt }));
        return await due.OrderBy(d => d.At).ThenBy(d => d.Id).Select(d => d.Id).Take(8).ToListAsync(ct);
    }

    internal async Task ProcessAsync(int id, CancellationToken ct)
    {
        var scope = await _context.SaleInvoiceEmailDeliveries.AsNoTracking()
            .Where(d => d.Id == id && d.SaleId.HasValue)
            .Select(d => new DeliveryScope(d.SaleId!.Value, d.CompanyId, d.EstablishmentId, d.EmissionPointId))
            .SingleOrDefaultAsync(ct);
        if (scope is null)
            return;

        SaleInvoiceEmailDelivery delivery;
        CompanyEmailSenderSettings sender;
        OutboundEmailMessage message;
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        await using (var tx = await _context.Database.BeginTransactionAsync(ct))
        {
            var sale = await LockSaleAsync(scope, ct);
            var now = await DatabaseTimeAsync(ct);
            if (await RecoverExpiredSendAsync(scope, now, ct))
                return;

            var candidate = await Deliveries(scope).SingleOrDefaultAsync(d => d.Id == id && d.Status == Queued
                && d.AuthorizationAttemptId != null && d.NextAttemptAt <= now, ct);
            if (candidate is null)
            {
                await tx.CommitAsync(ct);
                return;
            }

            delivery = candidate;
            async Task StopAsync(string status, string code)
            {
                SetState(delivery, status, code);
                await _context.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
            }

            if (sale is null || sale.DocumentType != SaleDocumentType.Invoice || sale.Status == SaleStatus.Voided
                || sale.DocumentStatus != SaleDocumentStatus.Authorized
                || string.IsNullOrWhiteSpace(sale.AuthorizationNumber)
                || sale.AuthorizationNumber != delivery.AuthorizationNumberSnapshot || sale.Number != delivery.DocumentNumberSnapshot
                || !string.Equals(NormalizeOptional(sale.BuyerEmailSnapshot), delivery.ToEmail, StringComparison.Ordinal)
                || delivery.ToEmail.Length == 0 || !IsValidEmail(delivery.ToEmail))
            {
                await StopAsync(DeliveryStatusFailed, IdentityChanged);
                return;
            }

            if (await Deliveries(scope).AnyAsync(d => d.AuthorizationAttemptId == null
                && d.AttemptCount > 0 && (d.Status == DeliveryStatusSucceeded || d.Status == Uncertain), ct))
            {
                await StopAsync(Skipped, ManualHandled);
                return;
            }

            (string Xml, SriRideDto Ride) artifacts;
            try
            {
                artifacts = await SriSubmissionService.GetInvoiceEmailArtifactsAsync(
                    _context, sale, delivery.AuthorizationAttemptId!.Value, ct);
            }
            catch (InvalidOperationException)
            {
                await StopAsync(DeliveryStatusFailed, "SRI_AUTHORIZED_XML_NOT_AVAILABLE");
                return;
            }

            SriRidePdfFileResult pdf;
            try
            {
                pdf = SriRidePdfService.Render(artifacts.Ride);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                await StopAsync(DeliveryStatusFailed, "SRI_RIDE_PDF_NOT_AVAILABLE");
                return;
            }

            var settings = await LockSettingsAsync(scope.CompanyId, ct);
            if (settings?.AutomaticInvoiceEmailRevision is not { } revision || revision != delivery.AutomaticPolicyRevision)
            {
                await StopAsync(Skipped, PolicyRevoked);
                return;
            }

            try
            {
                sender = _companyEmailSettingsService.ResolveSender(settings);
            }
            catch (InvalidOperationException)
            {
                await StopAsync(DeliveryStatusFailed, SenderUnavailable);
                return;
            }

            message = BuildEmailMessage(sale, delivery.ToEmail, null, delivery.Subject, null, artifacts.Xml, pdf,
                NormalizeOptional(artifacts.Ride.Issuer.TradeName) ?? NormalizeOptional(artifacts.Ride.Issuer.LegalName) ?? "-");
            StartSending(delivery, await DatabaseTimeAsync(ct), deadline);
            await _context.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        await DispatchAsync(scope, delivery, sender, message, deadline.Token);
    }

    private async Task DispatchAsync(DeliveryScope scope, SaleInvoiceEmailDelivery delivery,
        CompanyEmailSenderSettings sender, OutboundEmailMessage message, CancellationToken sendToken)
    {
        var status = DeliveryStatusSucceeded;
        string? code = null;
        TimeSpan? retryDelay = null;
        try
        {
            sendToken.ThrowIfCancellationRequested();
            await _emailSenderService.SendInvoiceAsync(sender.Settings, sender.SmtpPassword, message, sendToken);
        }
        catch (InvoiceSmtpRejection rejection)
        {
            if (rejection.IsRetryable && delivery.AuthorizationAttemptId.HasValue && delivery.AttemptCount < MaxAttempts)
            {
                status = Queued;
                code = RetryScheduled;
                retryDelay = delivery.AttemptCount == 1 ? TimeSpan.FromMinutes(5) : TimeSpan.FromMinutes(30);
            }
            else
            {
                status = DeliveryStatusFailed;
                code = rejection.IsRetryable && delivery.AuthorizationAttemptId.HasValue ? AttemptsExhausted : SmtpRejected;
            }
        }
        catch (Exception)
        {
            status = Uncertain;
            code = DeliveryUncertainCode;
        }

        try
        {
            // Record the SMTP outcome even if the caller disconnected or the worker is stopping.
            using var persistence = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            var ct = persistence.Token;
            await using var tx = await _context.Database.BeginTransactionAsync(ct);
            await LockSaleRowAsync(scope, ct);
            var current = await Deliveries(scope).AsNoTracking().SingleAsync(d => d.Id == delivery.Id, ct);
            if (current.Status != Sending || current.AttemptCount != delivery.AttemptCount)
            {
                SetState(delivery, Uncertain, DeliveryUncertainCode);
                return;
            }

            var now = await DatabaseTimeAsync(ct);
            SetState(delivery, status, code, now + retryDelay);
            if (status == DeliveryStatusSucceeded)
                delivery.SentAt = now;
            if (delivery.AuthorizationAttemptId is null && status is DeliveryStatusSucceeded or Uncertain)
                await SuppressAutomaticAsync(scope, ct);
            await _context.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch (Exception)
        {
            // The committed Sending marker is enough to prevent a second automatic attempt.
            _logger.LogWarning("Could not record invoice SMTP outcome. DeliveryId {DeliveryId}", delivery.Id);
            SetState(delivery, Uncertain, DeliveryUncertainCode);
        }
    }

    private async Task<bool> RecoverExpiredSendAsync(DeliveryScope scope, DateTime now, CancellationToken ct)
    {
        var active = await Deliveries(scope).SingleOrDefaultAsync(d => d.Status == Sending, ct);
        if (active is null)
            return false;
        if (active.SendExpiresAt > now)
            return true;

        SetState(active, Uncertain, DeliveryUncertainCode);
        if (active.AuthorizationAttemptId is null)
            await SuppressAutomaticAsync(scope, ct);
        await _context.SaveChangesAsync(ct);
        return false;
    }

    private async Task SuppressAutomaticAsync(DeliveryScope scope, CancellationToken ct)
    {
        var queued = await Deliveries(scope).SingleOrDefaultAsync(d => d.AuthorizationAttemptId != null && d.Status == Queued, ct);
        if (queued is not null)
            SetState(queued, Skipped, ManualHandled);
    }

    private IQueryable<SaleInvoiceEmailDelivery> Deliveries(DeliveryScope scope) => _context.SaleInvoiceEmailDeliveries
        .Where(d => d.SaleId == scope.SaleId && d.CompanyId == scope.CompanyId
            && d.EstablishmentId == scope.EstablishmentId && d.EmissionPointId == scope.EmissionPointId);

    private async Task<Sale?> LockSaleAsync(DeliveryScope scope, CancellationToken ct)
    {
        // Tenant lifecycle writers lock Company first; fiscal completion uses Company -> Sale.
        await _context.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Companies\" WHERE \"Id\" = {scope.CompanyId} FOR SHARE", ct);
        var sale = await LockSaleRowAsync(scope, ct);
        if (sale is null)
            return null;

        sale.Company = (await _context.Companies.AsNoTracking().SingleOrDefaultAsync(c => c.Id == scope.CompanyId && c.IsActive, ct))!;
        var pointActive = await _context.Database.SqlQuery<int>($@"
            SELECT 1 AS ""Value"" FROM ""Establishments"" e JOIN ""EmissionPoints"" p ON p.""EstablishmentId"" = e.""Id""
            WHERE e.""Id"" = {scope.EstablishmentId} AND e.""CompanyId"" = {scope.CompanyId}
                AND p.""Id"" = {scope.EmissionPointId} AND e.""IsActive"" AND p.""IsActive""
            FOR SHARE OF e, p").AnyAsync(ct);
        return sale.Company is not null && pointActive ? sale : null;
    }

    private Task<Sale?> LockSaleRowAsync(DeliveryScope scope, CancellationToken ct)
        => _context.Sales.FromSqlInterpolated($@"
            SELECT * FROM ""Sales"" WHERE ""Id"" = {scope.SaleId} AND ""CompanyId"" = {scope.CompanyId}
            AND ""EstablishmentId"" = {scope.EstablishmentId} AND ""EmissionPointId"" = {scope.EmissionPointId}
            FOR UPDATE").AsNoTracking().SingleOrDefaultAsync(ct);

    private Task<CompanyEmailSettings?> LockSettingsAsync(int companyId, CancellationToken ct)
        => LockedSettings(_context, companyId).SingleOrDefaultAsync(ct);

    private static IQueryable<CompanyEmailSettings> LockedSettings(PosDbContext context, int companyId)
        => context.CompanyEmailSettings.FromSqlInterpolated($@"
            SELECT * FROM ""CompanyEmailSettings"" WHERE ""CompanyId"" = {companyId} FOR SHARE").AsNoTracking();

    private Task<DateTime> DatabaseTimeAsync(CancellationToken ct)
        => _context.Database.SqlQuery<DateTime>($"SELECT clock_timestamp() AS \"Value\"").SingleAsync(ct);

    private static SaleInvoiceEmailDelivery NewDelivery(Sale sale, string to, string subject, DateTime now)
        => new()
        {
            SaleId = sale.Id, CompanyId = sale.CompanyId, EstablishmentId = sale.EstablishmentId,
            EmissionPointId = sale.EmissionPointId, ToEmail = to, Subject = subject, CreatedAt = now,
            DocumentNumberSnapshot = sale.Number, AuthorizationNumberSnapshot = sale.AuthorizationNumber
        };

    private static void StartSending(SaleInvoiceEmailDelivery delivery, DateTime now, CancellationTokenSource deadline)
    {
        SetState(delivery, Sending);
        delivery.AttemptCount++;
        delivery.SendExpiresAt = now.AddMinutes(2);
        deadline.CancelAfter(TimeSpan.FromSeconds(45));
    }

    private static void SetState(SaleInvoiceEmailDelivery delivery, string status, string? code = null, DateTime? next = null)
    {
        delivery.Status = status;
        delivery.ErrorCode = code;
        delivery.SendExpiresAt = null;
        delivery.NextAttemptAt = next;
    }
}
