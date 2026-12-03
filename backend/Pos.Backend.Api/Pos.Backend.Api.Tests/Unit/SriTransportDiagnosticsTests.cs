using System.Net;
using Microsoft.Extensions.Options;
using Pos.Backend.Api.Configuration;
using Pos.Backend.Api.Infrastructure.Services;
using Pos.Backend.Api.Tests.Infrastructure;

namespace Pos.Backend.Api.Tests.Unit;

public sealed class SriTransportDiagnosticsTests
{
    private const string Private = "private-fixture-data";
    private const string Endpoint = "https://synthetic.invalid/reception?private-fixture-data";

    [Theory]
    [InlineData(500, "", "HttpStatus", "None")]
    [InlineData(500, "Server", "HttpStatus", "Server")]
    [InlineData(500, Private, "HttpStatus", "Other")]
    [InlineData(200, "Client", "Response", "Client")]
    [InlineData(200, "", "InvalidResponse", "None")]
    [InlineData(307, "", "HttpStatus", "None")]
    public async Task Response_logs_only_allowlisted_fields(int status, string faultCode, string failure, string fault)
    {
        var body = faultCode.Length == 0 ? Private : $"""
            <s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault>
              <faultcode>s:{faultCode}</faultcode><faultstring>{Private}</faultstring><detail>{Private}</detail>
            </s:Fault></s:Body></s:Envelope>
            """;
        using var http = new HttpClient(new Handler((_, _) =>
            Task.FromResult(new HttpResponseMessage((HttpStatusCode)status) { Content = new StringContent(body) })));
        var log = new SriTransportLog();
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Client(http, log).SubmitAsync($"<invoice>{Private}</invoice>", 1, SriTransportMode.Delegated, default));
        Assert.Equal("SRI_RECEPTION_COMMUNICATION_FAILED", ex.Message);
        Assert.Null(ex.InnerException);
        var entry = AssertSafe(log, "Reception", "Delegated", "Response", failure);
        Assert.Equal(status, entry.Fields["HttpStatus"]);
        Assert.Equal(fault, entry.Fields["SoapFault"]?.ToString());
    }

    [Fact]
    public async Task Transport_error_and_local_configuration_do_not_leak_details_or_imply_delivery()
    {
        using var http = new HttpClient(new Handler((_, _) =>
            throw new HttpRequestException(HttpRequestError.NameResolutionError, Private, new Exception(Private))));
        var log = new SriTransportLog();
        var client = Client(http, log);
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => client.CheckAuthorizationAsync(Private, 1));
        Assert.Null(ex.InnerException);
        var entry = AssertSafe(log, "Authorization", "Direct", "Exchange", "Transport");
        Assert.Equal(HttpRequestError.NameResolutionError, entry.Fields["TransportError"]);

        log.Entries.Clear();
        var local = await Assert.ThrowsAsync<InvalidOperationException>(() => client.CheckValidityAsync(Private, 1));
        Assert.Equal("SRI_VALIDITY_ENDPOINT_NOT_CONFIGURED", local.Message);
        AssertSafe(log, "Validity", "Direct", "Preparation", "Local");
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Caller_cancellation_is_not_a_timeout(bool callerCancels)
    {
        using var caller = new CancellationTokenSource();
        using var http = new HttpClient(new Handler(async (_, ct) =>
        {
            if (callerCancels) caller.Cancel();
            await Task.Delay(Timeout.Infinite, ct);
            return new HttpResponseMessage();
        })) { Timeout = TimeSpan.FromMilliseconds(callerCancels ? 5000 : 100) };
        var log = new SriTransportLog();
        var task = Client(http, log).SubmitAsync(Private, 1, caller.Token);
        if (callerCancels)
            Assert.Null((await Assert.ThrowsAnyAsync<OperationCanceledException>(() => task)).InnerException);
        else
            Assert.Equal("SRI_RECEPTION_COMMUNICATION_FAILED", (await Assert.ThrowsAsync<InvalidOperationException>(() => task)).Message);
        AssertSafe(log, "Reception", "Direct", "Exchange", callerCancels ? "Cancellation" : "Timeout");
    }

    private static SriWebServiceClient Client(HttpClient http, SriTransportLog log)
        => new(http, Options.Create(new SriOptions { ReceptionTestUrl = Endpoint, AuthorizationTestUrl = Endpoint }), log);

    private static SriTransportLog.Entry AssertSafe(SriTransportLog log, string operation, string mode, string phase, string failure)
    {
        var entry = Assert.Single(log.Entries);
        Assert.Null(entry.Exception);
        Assert.DoesNotContain(Private, entry.Message);
        Assert.DoesNotContain("synthetic.invalid", entry.Message);
        Assert.Equal(operation, entry.Fields["Operation"]?.ToString());
        Assert.Equal(mode, entry.Fields["Mode"]?.ToString());
        Assert.Equal(phase, entry.Fields["Phase"]?.ToString());
        Assert.Equal(failure, entry.Fields["Failure"]?.ToString());
        Assert.True(Assert.IsType<long>(entry.Fields["DurationMs"]) >= 0);
        Assert.DoesNotContain(entry.Fields.Values, value => value?.ToString()?.Contains(Private) == true);
        return entry;
    }

    private sealed class Handler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => send(request, cancellationToken);
    }
}
