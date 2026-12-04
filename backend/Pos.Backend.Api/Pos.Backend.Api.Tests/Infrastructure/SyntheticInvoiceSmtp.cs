using System.Net;
using System.Net.Sockets;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Infrastructure.Services;

namespace Pos.Backend.Api.Tests.Infrastructure;

internal sealed class SyntheticInvoiceSmtp
{
    private int _dataCommands;
    private int _completedBodies;
    private int _acknowledged;
    public int DataCommands => _dataCommands;
    public int CompletedBodies => _completedBodies;
    public int Acknowledged => _acknowledged;

    public async Task SendAsync(OutboundEmailMessage message, string? finalReply = "250 accepted",
        string? dataRejection = null, string resetReply = "250 OK", CancellationToken ct = default)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(10));
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var server = ServeAsync(listener, finalReply, dataRejection, resetReply, deadline.Token);
        try
        {
            await new SmtpEmailSenderService().SendInvoiceAsync(new CompanyEmailSettings
            {
                SmtpHost = IPAddress.Loopback.ToString(), SmtpPort = ((IPEndPoint)listener.LocalEndpoint).Port,
                FromEmail = "sender@example.test", EncryptionMode = "None"
            }, string.Empty, message, deadline.Token);
        }
        finally { await server; }
    }

    private async Task ServeAsync(TcpListener listener, string? finalReply, string? dataRejection,
        string resetReply, CancellationToken ct)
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
                Interlocked.Increment(ref _completedBodies);
                if (finalReply is null)
                    return;
                await writer.WriteLineAsync(finalReply);
                if (finalReply.StartsWith("250 ", StringComparison.Ordinal))
                    Interlocked.Increment(ref _acknowledged);
                continue;
            }

            switch (line.Split(' ', 2)[0])
            {
                case "EHLO":
                    await writer.WriteLineAsync("250 local.example.test");
                    break;
                case "DATA":
                    Interlocked.Increment(ref _dataCommands);
                    readingData = dataRejection is null;
                    await writer.WriteLineAsync(dataRejection ?? "354 End with dot");
                    break;
                case "RSET":
                    await writer.WriteLineAsync(resetReply);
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
