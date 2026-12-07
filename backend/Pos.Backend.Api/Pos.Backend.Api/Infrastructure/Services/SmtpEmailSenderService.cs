using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Services;

namespace Pos.Backend.Api.Infrastructure.Services;

public class SmtpEmailSenderService : IEmailSenderService
{
    public Task SendAsync(
        CompanyEmailSettings settings,
        string smtpPassword,
        OutboundEmailMessage message,
        CancellationToken cancellationToken = default)
        => SendCoreAsync(settings, smtpPassword, message, classifyInvoiceFailure: false, cancellationToken);

    public Task SendInvoiceAsync(
        CompanyEmailSettings settings,
        string smtpPassword,
        OutboundEmailMessage message,
        CancellationToken cancellationToken)
        => SendCoreAsync(settings, smtpPassword, message, classifyInvoiceFailure: true, cancellationToken);

    private static async Task SendCoreAsync(
        CompanyEmailSettings settings,
        string smtpPassword,
        OutboundEmailMessage message,
        bool classifyInvoiceFailure,
        CancellationToken cancellationToken)
    {
        using var client = new SmtpClient
        {
            Timeout = 30000
        };
        MimeMessage mimeMessage;
        try
        {
            mimeMessage = BuildMessage(settings, message);
        }
        catch (Exception) when (classifyInvoiceFailure)
        {
            throw new InvoiceSmtpRejection(Retryable: false);
        }

        try
        {
            await client.ConnectAsync(
                settings.SmtpHost!,
                settings.SmtpPort,
                ResolveSocketOptions(settings.EncryptionMode),
                cancellationToken);

            if (!string.IsNullOrWhiteSpace(settings.SmtpUsername)
                || !string.IsNullOrWhiteSpace(smtpPassword))
            {
                await client.AuthenticateAsync(
                    settings.SmtpUsername ?? string.Empty, smtpPassword, cancellationToken);
            }
        }
        catch (Exception ex) when (classifyInvoiceFailure)
        {
            throw new InvoiceSmtpRejection(Retryable: ex switch
            {
                SmtpCommandException command => (int)command.StatusCode is >= 400 and < 500,
                IOException or System.Net.Sockets.SocketException or OperationCanceledException => true,
                _ => false
            });
        }

        try
        {
            await client.SendAsync(mimeMessage, cancellationToken);
        }
        catch (SmtpCommandException ex) when (classifyInvoiceFailure && IsExplicitSendRejection(ex))
        {
            throw new InvoiceSmtpRejection(Retryable: (int)ex.StatusCode < 500);
        }

        // The server accepted DATA. A failed QUIT cannot undo that acceptance.
        using var quitDeadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        quitDeadline.CancelAfter(TimeSpan.FromSeconds(2));
        try
        {
            await client.DisconnectAsync(true, quitDeadline.Token);
        }
        catch (Exception)
        {
            // Dispose closes the connection even if graceful shutdown fails.
        }
    }

    // Within MailKit 4.17 SendAsync, UnexpectedStatusCode is the reply to DATA before 354.
    // The final DATA/BDAT reply uses MessageNotAccepted, and RSET does not replace the original exception.
    private static bool IsExplicitSendRejection(SmtpCommandException ex)
        => (int)ex.StatusCode is >= 400 and < 600
            && ex.ErrorCode is SmtpErrorCode.SenderNotAccepted or SmtpErrorCode.RecipientNotAccepted
                or SmtpErrorCode.MessageNotAccepted or SmtpErrorCode.UnexpectedStatusCode;

    private static MimeMessage BuildMessage(CompanyEmailSettings settings, OutboundEmailMessage message)
    {
        var mimeMessage = new MimeMessage();
        mimeMessage.From.Add(new MailboxAddress(settings.FromDisplayName ?? string.Empty, settings.FromEmail!));
        mimeMessage.To.Add(MailboxAddress.Parse(message.To));

        if (!string.IsNullOrWhiteSpace(message.Cc))
        {
            mimeMessage.Cc.Add(MailboxAddress.Parse(message.Cc));
        }

        mimeMessage.Subject = message.Subject;

        if (!string.IsNullOrWhiteSpace(settings.ReplyToEmail))
        {
            mimeMessage.ReplyTo.Add(MailboxAddress.Parse(settings.ReplyToEmail));
        }

        var body = new BodyBuilder
        {
            HtmlBody = message.HtmlBody,
            TextBody = message.TextBody
        };

        foreach (var attachment in message.Attachments)
        {
            body.Attachments.Add(
                attachment.FileName,
                attachment.Bytes,
                ContentType.Parse(attachment.ContentType));
        }

        mimeMessage.Body = body.ToMessageBody();

        return mimeMessage;
    }

    private static SecureSocketOptions ResolveSocketOptions(string encryptionMode)
        => encryptionMode switch
        {
            "None" => SecureSocketOptions.None,
            "SslOnConnect" => SecureSocketOptions.SslOnConnect,
            _ => SecureSocketOptions.StartTls
        };
}

internal sealed class InvoiceSmtpRejection(bool Retryable) : Exception
{
    public bool IsRetryable { get; } = Retryable;
}
