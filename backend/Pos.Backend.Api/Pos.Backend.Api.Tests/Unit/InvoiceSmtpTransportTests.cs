using System.Net;
using System.Net.Sockets;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Infrastructure.Services;

namespace Pos.Backend.Api.Tests.Unit;

public sealed class InvoiceSmtpTransportTests
{
    [Theory]
    [InlineData("250 accepted", null)]
    [InlineData("452 synthetic quota", true)]
    [InlineData("550 synthetic rejection", false)]
    [InlineData(null, null)]
    public async Task Only_explicit_smtp_data_outcome_controls_retry_not_quit(string? response, bool? retryable)
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var server = ServeAsync(listener, response, deadline.Token);
        var sending = new SmtpEmailSenderService().SendInvoiceAsync(new CompanyEmailSettings
        {
            SmtpHost = IPAddress.Loopback.ToString(), SmtpPort = ((IPEndPoint)listener.LocalEndpoint).Port,
            FromEmail = "sender@example.test", EncryptionMode = "None"
        }, string.Empty, new OutboundEmailMessage
        {
            To = "receiver@example.test", Subject = "Synthetic invoice", TextBody = "Synthetic body", HtmlBody = "<p>Synthetic body</p>"
        }, deadline.Token);
        try
        {
            if (retryable.HasValue)
            {
                var rejected = await Assert.ThrowsAsync<InvoiceSmtpRejection>(() => sending);
                Assert.Equal(retryable.Value, rejected.IsRetryable);
            }
            else if (response is null)
            {
                var unknown = await Record.ExceptionAsync(() => sending);
                Assert.NotNull(unknown);
                Assert.IsNotType<InvoiceSmtpRejection>(unknown);
            }
            else
            {
                await sending;
            }
        }
        finally { await server; }
    }

    private static async Task ServeAsync(TcpListener listener, string? response, CancellationToken ct)
    {
        using var client = await listener.AcceptTcpClientAsync(ct);
        await using var stream = client.GetStream();
        using var reader = new StreamReader(stream);
        await using var writer = new StreamWriter(stream) { NewLine = "\r\n", AutoFlush = true };
        await writer.WriteLineAsync("220 local.example.test Ready");
        var readingData = false;
        while (await reader.ReadLineAsync(ct) is { } line)
        {
            if (readingData)
            {
                if (line != ".")
                    continue;
                readingData = false;
                if (response is null)
                    return;
                await writer.WriteLineAsync(response);
                continue;
            }

            var command = line.Split(' ', 2)[0];
            switch (command)
            {
                case "EHLO":
                    await writer.WriteLineAsync("250 local.example.test");
                    break;
                case "DATA":
                    readingData = true;
                    await writer.WriteLineAsync("354 End with dot");
                    break;
                case "QUIT":
                    return; // Drop the QUIT connection after accepted DATA.
                default:
                    await writer.WriteLineAsync("250 OK");
                    break;
            }
        }
    }
}
