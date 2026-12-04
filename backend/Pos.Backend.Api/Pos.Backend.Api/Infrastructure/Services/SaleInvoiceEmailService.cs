using System.Globalization;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Enums;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;

namespace Pos.Backend.Api.Infrastructure.Services;

public partial class SaleInvoiceEmailService : ISaleInvoiceEmailService
{
    private const string SuccessMessage = "Factura aceptada por el servidor de correo.";
    private const string XmlContentType = "application/xml";
    private const string DeliveryStatusSucceeded = "Succeeded";
    private const string DeliveryStatusFailed = "Failed";
    private const string DeliverySendFailedCode = "SALE_INVOICE_EMAIL_SEND_FAILED";
    private const string DeliveryBusyCode = "SALE_INVOICE_EMAIL_BUSY";
    private const string DeliveryUncertainCode = "SALE_INVOICE_EMAIL_UNCERTAIN";
    private const string ConfirmResendCode = "SALE_INVOICE_EMAIL_CONFIRM_RESEND";
    private const string RequestMismatchCode = "SALE_INVOICE_EMAIL_REQUEST_MISMATCH";

    private readonly PosDbContext _context;
    private readonly IOperationalContextAccessor _operationalContextAccessor;
    private readonly ISriSubmissionService _sriSubmissionService;
    private readonly ISriRidePdfService _sriRidePdfService;
    private readonly CompanyEmailSettingsService _companyEmailSettingsService;
    private readonly IEmailSenderService _emailSenderService;
    private readonly ILogger<SaleInvoiceEmailService> _logger;

    public SaleInvoiceEmailService(
        PosDbContext context,
        IOperationalContextAccessor operationalContextAccessor,
        ISriSubmissionService sriSubmissionService,
        ISriRidePdfService sriRidePdfService,
        CompanyEmailSettingsService companyEmailSettingsService,
        IEmailSenderService emailSenderService,
        ILogger<SaleInvoiceEmailService> logger)
    {
        _context = context;
        _operationalContextAccessor = operationalContextAccessor;
        _sriSubmissionService = sriSubmissionService;
        _sriRidePdfService = sriRidePdfService;
        _companyEmailSettingsService = companyEmailSettingsService;
        _emailSenderService = emailSenderService;
        _logger = logger;
    }

    public async Task<SendSaleInvoiceEmailResultDto> SendAuthorizedInvoiceEmailAsync(
        int saleId,
        SendSaleInvoiceEmailRequestDto dto)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();
        var toEmail = NormalizeAndValidateEmail(dto.ToEmail, required: true);
        var ccEmail = NormalizeAndValidateEmail(dto.CcEmail, required: false);
        var customSubject = NormalizeSubject(dto.Subject);
        var customMessage = NormalizeMessage(dto.Message);
        if (dto.RequestId == Guid.Empty || (dto.ConfirmResend && !dto.RequestId.HasValue))
            throw new InvalidOperationException("SALE_INVOICE_EMAIL_OPERATION_FAILED");
        var payloadHash = dto.RequestId.HasValue
            ? SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new[] { toEmail, ccEmail, customSubject, customMessage }))
            : null;

        var scope = new DeliveryScope(saleId, operationalContext.CompanyId, operationalContext.EstablishmentId, operationalContext.EmissionPointId);
        SaleInvoiceEmailDelivery delivery;
        OutboundEmailMessage message;
        CompanyEmailSenderSettings sender;
        using var deadline = new CancellationTokenSource();
        await using (var tx = await _context.Database.BeginTransactionAsync())
        {
            await new TenantAdministrationGuard(_context).LockOperationalWriteAsync(operationalContext);
            var sale = await LockSaleAsync(scope, default) ?? throw new KeyNotFoundException("SALE_NOT_FOUND");
            ValidateSaleCanBeSentByEmail(sale);
            var now = await DatabaseTimeAsync(default);
            var live = await RecoverExpiredSendAsync(scope, now, default);
            if (dto.RequestId.HasValue)
            {
                var previous = await Deliveries(scope).AsNoTracking().SingleOrDefaultAsync(d =>
                    d.CreatedByUserId == operationalContext.UserId && d.ManualRequestId == dto.RequestId);
                if (previous is not null)
                {
                    await tx.CommitAsync();
                    if (previous.ManualPayloadHash is null || !CryptographicOperations.FixedTimeEquals(previous.ManualPayloadHash, payloadHash!))
                        throw new InvalidOperationException(RequestMismatchCode);
                    return ManualResult(previous);
                }
            }

            // Commit stale-state recovery even when the next manual request is refused.
            var refusal = live ? DeliveryBusyCode
                : await Deliveries(scope).AnyAsync(d => d.Status == Uncertain) ? DeliveryUncertainCode
                : !dto.ConfirmResend && await Deliveries(scope).AnyAsync(d => d.Status == DeliveryStatusSucceeded
                    && (d.AttemptCount > 0 || dto.RequestId.HasValue)) ? ConfirmResendCode
                : null;
            if (refusal is not null)
            {
                await tx.CommitAsync();
                throw new InvalidOperationException(refusal);
            }

            var subject = customSubject ?? DefaultSubject(sale);
            var xml = await GetAuthorizedXmlAsync(sale.Id);
            var ride = await GetRidePdfAsync(sale.Id);
            message = BuildEmailMessage(sale, toEmail!, ccEmail, subject, customMessage, xml, ride);
            var settings = await LockSettingsAsync(scope.CompanyId, default);
            sender = _companyEmailSettingsService.ResolveSender(settings
                ?? throw new InvalidOperationException("COMPANY_EMAIL_SETTINGS_NOT_CONFIGURED"));

            delivery = NewDelivery(sale, toEmail!, subject, now);
            delivery.CcEmail = ccEmail;
            delivery.CreatedByUserId = operationalContext.UserId;
            delivery.ManualRequestId = dto.RequestId;
            delivery.ManualPayloadHash = payloadHash;
            _context.SaleInvoiceEmailDeliveries.Add(delivery);
            StartSending(delivery, await DatabaseTimeAsync(default), deadline);
            await _context.SaveChangesAsync();
            await tx.CommitAsync();
        }

        await DispatchAsync(scope, delivery, sender, message, deadline.Token);
        return ManualResult(delivery);
    }

    private static SendSaleInvoiceEmailResultDto ManualResult(SaleInvoiceEmailDelivery delivery)
    {
        if (delivery.Status != DeliveryStatusSucceeded || !delivery.SentAt.HasValue)
            throw new InvalidOperationException(delivery.Status switch
            {
                Sending => DeliveryBusyCode,
                Uncertain => DeliveryUncertainCode,
                _ => DeliverySendFailedCode
            });
        return new SendSaleInvoiceEmailResultDto
        {
            Success = true,
            Message = SuccessMessage,
            SentAt = delivery.SentAt.Value,
            ToEmail = delivery.ToEmail,
            CcEmail = delivery.CcEmail,
            DocumentNumber = delivery.DocumentNumberSnapshot,
            AuthorizationNumber = delivery.AuthorizationNumberSnapshot
        };
    }

    public async Task<IReadOnlyList<SaleInvoiceEmailDeliveryDto>> GetDeliveriesAsync(int saleId)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();

        var saleExists = await _context.Sales
            .AsNoTracking()
            .AnyAsync(s => s.Id == saleId
                && s.CompanyId == operationalContext.CompanyId
                && s.EstablishmentId == operationalContext.EstablishmentId
                && s.EmissionPointId == operationalContext.EmissionPointId);

        if (!saleExists)
        {
            throw new KeyNotFoundException("SALE_NOT_FOUND");
        }

        return await Deliveries(new DeliveryScope(saleId, operationalContext.CompanyId,
                operationalContext.EstablishmentId, operationalContext.EmissionPointId))
            .AsNoTracking()
            .OrderByDescending(d => d.CreatedAt)
            .ThenByDescending(d => d.Id)
            .Select(d => new SaleInvoiceEmailDeliveryDto
            {
                Id = d.Id,
                SaleId = d.SaleId,
                CreditNoteId = null,
                ToEmail = d.ToEmail,
                CcEmail = d.CcEmail,
                Subject = d.Subject,
                Status = d.Status,
                SentAt = d.SentAt,
                CreatedAt = d.CreatedAt,
                CreatedByUserId = d.CreatedByUserId,
                IsAutomatic = d.AuthorizationAttemptId != null,
                DocumentNumberSnapshot = d.DocumentNumberSnapshot,
                AuthorizationNumberSnapshot = d.AuthorizationNumberSnapshot,
                ErrorCode = d.ErrorCode
            })
            .ToListAsync();
    }

    private static void ValidateSaleCanBeSentByEmail(Sale sale)
    {
        if (sale.DocumentType != SaleDocumentType.Invoice)
        {
            throw new InvalidOperationException("SALE_NOT_INVOICE");
        }

        if (sale.Status == SaleStatus.Voided)
        {
            throw new InvalidOperationException("SALE_VOIDED");
        }

        var isAuthorized = sale.DocumentStatus == SaleDocumentStatus.Authorized
            || string.Equals(sale.SriAuthorizationStatus, "AUTORIZADO", StringComparison.OrdinalIgnoreCase);

        if (!isAuthorized)
        {
            throw new InvalidOperationException("SALE_NOT_AUTHORIZED");
        }

        if (string.IsNullOrWhiteSpace(sale.AuthorizationNumber))
        {
            throw new InvalidOperationException("SALE_NOT_AUTHORIZED");
        }
    }

    private async Task<string> GetAuthorizedXmlAsync(int saleId)
    {
        try
        {
            var authorizedXml = await _sriSubmissionService.GetAuthorizedXmlAsync(saleId);

            if (string.IsNullOrWhiteSpace(authorizedXml))
            {
                throw new InvalidOperationException("SRI_AUTHORIZED_XML_NOT_AVAILABLE");
            }

            return authorizedXml;
        }
        catch (Exception ex) when (ex is KeyNotFoundException or InvalidOperationException)
        {
            _logger.LogWarning("Authorized XML is not available for invoice email. SaleId {SaleId}", saleId);
            throw new InvalidOperationException("SRI_AUTHORIZED_XML_NOT_AVAILABLE");
        }
    }

    private async Task<SriRidePdfFileResult> GetRidePdfAsync(int saleId)
    {
        try
        {
            var ridePdf = await _sriRidePdfService.GenerateAsync(saleId);

            if (ridePdf.Bytes.Length == 0 || string.IsNullOrWhiteSpace(ridePdf.FileName))
            {
                throw new InvalidOperationException("SRI_RIDE_PDF_NOT_AVAILABLE");
            }

            return ridePdf;
        }
        catch (Exception ex) when (ex is KeyNotFoundException or InvalidOperationException)
        {
            _logger.LogWarning("RIDE PDF is not available for invoice email. SaleId {SaleId}", saleId);
            throw new InvalidOperationException("SRI_RIDE_PDF_NOT_AVAILABLE");
        }
    }

    private static OutboundEmailMessage BuildEmailMessage(
        Sale sale,
        string toEmail,
        string? ccEmail,
        string subject,
        string? customMessage,
        string authorizedXml,
        SriRidePdfFileResult ridePdf,
        string? issuerName = null)
    {
        var documentNumber = ValueOrDash(sale.Number);
        var authorizationNumber = ValueOrDash(sale.AuthorizationNumber);
        var authorizationDate = FormatDateTime(sale.AuthorizedAt);
        var total = FormatMoney(sale.Total);
        var companyName = issuerName ?? CompanyName(sale.Company);
        var safeCustomMessage = FormatHtmlParagraphs(customMessage);

        var htmlBody = $"""
            <p>Estimado cliente,</p>
            {safeCustomMessage}
            <p>Adjuntamos el comprobante electronico autorizado por el SRI.</p>
            <table style="border-collapse: collapse; margin: 12px 0;">
              <tr><td style="padding: 4px 12px 4px 0;"><strong>Factura</strong></td><td>{HtmlEncode(documentNumber)}</td></tr>
              <tr><td style="padding: 4px 12px 4px 0;"><strong>Autorizacion</strong></td><td>{HtmlEncode(authorizationNumber)}</td></tr>
              <tr><td style="padding: 4px 12px 4px 0;"><strong>Fecha autorizacion</strong></td><td>{HtmlEncode(authorizationDate)}</td></tr>
              <tr><td style="padding: 4px 12px 4px 0;"><strong>Total</strong></td><td>{HtmlEncode(total)}</td></tr>
              <tr><td style="padding: 4px 12px 4px 0;"><strong>Emisor</strong></td><td>{HtmlEncode(companyName)}</td></tr>
            </table>
            <p>Se adjunta el XML autorizado y el RIDE PDF.</p>
            <p>Este correo fue generado automaticamente por HFPOS.</p>
            """;

        var textBody = $"""
            Estimado cliente,

            {TextParagraph(customMessage)}
            Adjuntamos el comprobante electronico autorizado por el SRI.

            Factura: {documentNumber}
            Autorizacion: {authorizationNumber}
            Fecha autorizacion: {authorizationDate}
            Total: {total}
            Emisor: {companyName}

            Se adjunta el XML autorizado y el RIDE PDF.
            Este correo fue generado automaticamente por HFPOS.
            """;

        return new OutboundEmailMessage
        {
            To = toEmail,
            Cc = ccEmail,
            Subject = subject,
            HtmlBody = htmlBody,
            TextBody = textBody,
            Attachments =
            [
                new OutboundEmailAttachment
                {
                    FileName = BuildAuthorizedXmlFileName(sale),
                    ContentType = XmlContentType,
                    Bytes = Encoding.UTF8.GetBytes(authorizedXml)
                },
                new OutboundEmailAttachment
                {
                    FileName = ridePdf.FileName,
                    ContentType = ridePdf.ContentType,
                    Bytes = ridePdf.Bytes
                }
            ]
        };
    }

    private static string? NormalizeAndValidateEmail(string? value, bool required)
    {
        var normalized = NormalizeOptional(value);

        if (required && normalized is null)
        {
            throw new InvalidOperationException("COMPANY_EMAIL_INVALID_ADDRESS");
        }

        if (normalized is null)
        {
            return null;
        }

        if (normalized.Length > 320 || !IsValidEmail(normalized))
        {
            throw new InvalidOperationException("COMPANY_EMAIL_INVALID_ADDRESS");
        }

        return normalized;
    }

    private static string? NormalizeSubject(string? value)
    {
        var normalized = NormalizeOptional(value);

        if (normalized is not null && normalized.Length > 180)
        {
            throw new InvalidOperationException("SALE_INVOICE_EMAIL_OPERATION_FAILED");
        }

        return normalized;
    }

    private static string DefaultSubject(Sale sale)
    {
        var subject = $"Factura electronica {ValueOrDash(sale.Number)} - {CompanyName(sale.Company)}";
        return subject.Length <= 180 ? subject : subject[..(char.IsHighSurrogate(subject[179]) ? 179 : 180)];
    }

    private static string? NormalizeMessage(string? value)
    {
        var normalized = NormalizeOptional(value);

        if (normalized is not null && normalized.Length > 2000)
        {
            throw new InvalidOperationException("SALE_INVOICE_EMAIL_OPERATION_FAILED");
        }

        return normalized;
    }

    private static bool IsValidEmail(string value)
    {
        try
        {
            var address = new MailAddress(value);
            return string.Equals(address.Address, value, StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    private static string BuildAuthorizedXmlFileName(Sale sale)
    {
        var identifier = NormalizeOptional(sale.Number) ?? $"sale-{sale.Id}";
        return $"{SanitizeFileNamePart(identifier)}-autorizado.xml";
    }

    private static string SanitizeFileNamePart(string value)
    {
        var builder = new StringBuilder(value.Length);

        foreach (var character in value.Trim())
        {
            builder.Append(char.IsLetterOrDigit(character) || character == '-' ? character : '-');
        }

        var sanitized = builder.ToString().Trim('-');
        return string.IsNullOrWhiteSpace(sanitized) ? "factura" : sanitized;
    }

    private static string FormatHtmlParagraphs(string? value)
    {
        if (value is null)
        {
            return string.Empty;
        }

        var encoded = HtmlEncode(value)
            .Replace("\r\n", "\n", StringComparison.Ordinal)
            .Replace('\r', '\n')
            .Replace("\n", "<br>", StringComparison.Ordinal);

        return $"<p>{encoded}</p>";
    }

    private static string TextParagraph(string? value)
        => value is null ? string.Empty : $"{value}\n\n";

    private static string FormatDateTime(DateTime? value)
        => value?.ToString("dd/MM/yyyy HH:mm", CultureInfo.InvariantCulture) ?? "-";

    private static string FormatMoney(decimal value)
        => "$" + value.ToString("#,##0.00", CultureInfo.GetCultureInfo("en-US"));

    private static string CompanyName(Company company)
        => NormalizeOptional(company.TradeName) ?? company.Name;

    private static string ValueOrDash(string? value)
        => NormalizeOptional(value) ?? "-";

    private static string HtmlEncode(string value)
        => HtmlEncoder.Default.Encode(value);

    private static string? NormalizeOptional(string? value)
    {
        var normalized = value?.Trim();
        return string.IsNullOrWhiteSpace(normalized) ? null : normalized;
    }
}
