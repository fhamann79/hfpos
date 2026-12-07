using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Infrastructure.Services;
using Pos.Backend.Api.Tests.Infrastructure;

namespace Pos.Backend.Api.Tests.Unit;

public sealed class InvoiceSmtpTransportTests
{
    [Theory]
    [InlineData("250 accepted", null, "250 OK", null)]
    [InlineData("452 synthetic quota", null, "250 OK", true)]
    [InlineData("550 synthetic rejection", null, "250 OK", false)]
    [InlineData(null, null, "250 OK", null)]
    [InlineData(null, "451 synthetic DATA rejection", "250 OK", true)]
    [InlineData(null, "251 unexpected DATA reply", "451 cleanup failed", null)]
    public async Task Only_explicit_smtp_data_outcome_controls_retry_not_cleanup(
        string? finalReply, string? dataRejection, string resetReply, bool? retryable)
    {
        var smtp = new SyntheticInvoiceSmtp();
        Task Send() => smtp.SendAsync(new OutboundEmailMessage
        {
            To = "receiver@example.test", Subject = "Synthetic invoice", TextBody = "Synthetic body", HtmlBody = "<p>Synthetic body</p>"
        }, finalReply, dataRejection, resetReply);

        if (retryable.HasValue)
        {
            var rejected = await Assert.ThrowsAsync<InvoiceSmtpRejection>(Send);
            Assert.Equal(retryable.Value, rejected.IsRetryable);
        }
        else if (finalReply is null)
        {
            var unknown = await Record.ExceptionAsync(Send);
            Assert.NotNull(unknown);
            Assert.IsNotType<InvoiceSmtpRejection>(unknown);
        }
        else
        {
            await Send();
        }
        Assert.Equal(1, smtp.DataCommands);
        Assert.Equal(dataRejection is null ? 1 : 0, smtp.CompletedBodies);
        Assert.Equal(finalReply == "250 accepted" ? 1 : 0, smtp.Acknowledged);
    }
}
