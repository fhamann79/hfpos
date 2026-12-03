using System.Diagnostics;
using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using System.Xml;
using System.Xml.Linq;
using Microsoft.Extensions.Options;
using Pos.Backend.Api.Configuration;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Services;

namespace Pos.Backend.Api.Infrastructure.Services;

internal enum SriTransportMode { Direct, Delegated, Extraordinary }

public class SriWebServiceClient : ISriWebServiceClient
{
    private enum Operation { Reception, Authorization, Validity }
    private enum Phase { Preparation, Exchange, Response }
    private enum Failure { Response, HttpStatus, Transport, Timeout, Cancellation, InvalidResponse, Local }
    private enum SoapFault { None, Client, Server, VersionMismatch, MustUnderstand, Other }

    private const string ReceptionNamespace = "http://ec.gob.sri.ws.recepcion";
    private const string AuthorizationNamespace = "http://ec.gob.sri.ws.autorizacion";
    private const string ValidityNamespace = "http://ec.gob.sri.ws.consultas";

    private readonly HttpClient _httpClient;
    private readonly SriOptions _options;
    private readonly ILogger<SriWebServiceClient> _logger;

    public SriWebServiceClient(
        HttpClient httpClient,
        IOptions<SriOptions> options,
        ILogger<SriWebServiceClient> logger)
    {
        _httpClient = httpClient;
        _options = options.Value;
        _logger = logger;
    }

    public Task<SriReceptionResponse> SubmitAsync(
        string signedXml,
        int environment,
        CancellationToken cancellationToken = default)
        => SubmitAsync(signedXml, environment, SriTransportMode.Direct, cancellationToken);

    internal Task<SriReceptionResponse> SubmitAsync(string signedXml, int environment, SriTransportMode mode, CancellationToken ct)
        => ExecuteAsync(Operation.Reception, mode, environment,
            () => (ResolveReceptionEndpoint(environment), BuildReceptionEnvelope(Convert.ToBase64String(Encoding.UTF8.GetBytes(signedXml)))),
            ParseReceptionResponse, "SRI_RECEPTION_COMMUNICATION_FAILED", ct);

    public Task<SriAuthorizationResponse> CheckAuthorizationAsync(
        string accessKey,
        int environment,
        CancellationToken cancellationToken = default)
        => CheckAuthorizationAsync(accessKey, environment, SriTransportMode.Direct, cancellationToken);

    internal Task<SriAuthorizationResponse> CheckAuthorizationAsync(string accessKey, int environment, SriTransportMode mode, CancellationToken ct)
        => ExecuteAsync(Operation.Authorization, mode, environment,
            () => (ResolveAuthorizationEndpoint(environment), BuildAuthorizationEnvelope(accessKey)),
            raw => ParseAuthorizationResponse(raw, mode == SriTransportMode.Delegated), "SRI_AUTHORIZATION_COMMUNICATION_FAILED", ct);

    public Task<SriValidityResponse> CheckValidityAsync(string accessKey, int environment, CancellationToken cancellationToken = default)
        => CheckValidityAsync(accessKey, environment, SriTransportMode.Direct, cancellationToken);

    internal Task<SriValidityResponse> CheckValidityAsync(string accessKey, int environment, SriTransportMode mode, CancellationToken ct)
        => ExecuteAsync(Operation.Validity, mode, environment,
            () => (ResolveValidityEndpoint(environment), BuildValidityEnvelope(accessKey)),
            raw => ParseValidityResponse(raw, accessKey), "SRI_VALIDITY_COMMUNICATION_FAILED", ct);

    private string ResolveValidityEndpoint(int environment)
    {
        ValidateEnvironment(environment);
        var endpoint = environment == 2 ? _options.ValidityProductionUrl : _options.ValidityTestUrl;
        if (string.IsNullOrWhiteSpace(endpoint))
            throw new InvalidOperationException("SRI_VALIDITY_ENDPOINT_NOT_CONFIGURED");
        return endpoint.Trim();
    }

    private static string BuildValidityEnvelope(string accessKey)
        => $"""
            <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="{ValidityNamespace}">
              <soapenv:Body><ec:consultarEstadoAutorizacionComprobante>
                <claveAcceso>{SecurityElementEscape(accessKey)}</claveAcceso>
              </ec:consultarEstadoAutorizacionComprobante></soapenv:Body>
            </soapenv:Envelope>
            """;

    private string ResolveReceptionEndpoint(int environment)
    {
        ValidateEnvironment(environment);
        var endpoint = environment == 2
            ? _options.ReceptionProductionUrl
            : _options.ReceptionTestUrl;

        if (string.IsNullOrWhiteSpace(endpoint))
        {
            throw new InvalidOperationException("SRI_RECEPTION_ENDPOINT_NOT_CONFIGURED");
        }

        return endpoint.Trim();
    }

    private string ResolveAuthorizationEndpoint(int environment)
    {
        ValidateEnvironment(environment);
        var endpoint = environment == 2
            ? _options.AuthorizationProductionUrl
            : _options.AuthorizationTestUrl;

        if (string.IsNullOrWhiteSpace(endpoint))
        {
            throw new InvalidOperationException("SRI_AUTHORIZATION_ENDPOINT_NOT_CONFIGURED");
        }

        return endpoint.Trim();
    }

    private void ValidateEnvironment(int environment)
    {
        if (environment is not (1 or 2)) throw new InvalidOperationException("INVALID_SRI_ENVIRONMENT");
        if (environment == 2 && !_options.AllowProductionSubmission)
            throw new InvalidOperationException("SRI_PRODUCTION_SUBMISSION_DISABLED");
    }

    private async Task<T> ExecuteAsync<T>(Operation operation, SriTransportMode mode, int environment,
        Func<(string Endpoint, string Envelope)> prepare, Func<string, T> parse, string communicationError, CancellationToken ct)
    {
        var started = Stopwatch.GetTimestamp();
        var phase = Phase.Preparation;
        var fault = SoapFault.None;
        int? status = null;
        Failure? failure = null;
        HttpRequestError? transportError = null;
        try
        {
            var (endpoint, envelope) = prepare();
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
            request.Content = new StringContent(envelope, Encoding.UTF8, "text/xml");
            request.Content.Headers.ContentType = new MediaTypeHeaderValue("text/xml") { CharSet = "utf-8" };
            request.Headers.TryAddWithoutValidation("SOAPAction", "\"\"");
            ct.ThrowIfCancellationRequested();
            phase = Phase.Exchange;
            using var response = await _httpClient.SendAsync(request, ct);
            status = (int)response.StatusCode;
            phase = Phase.Response;
            var raw = await response.Content.ReadAsStringAsync(ct);
            fault = ClassifySoapFault(raw);
            if (!response.IsSuccessStatusCode || fault != SoapFault.None)
            {
                failure = response.IsSuccessStatusCode ? Failure.Response : Failure.HttpStatus;
                throw new InvalidOperationException(communicationError);
            }
            return parse(raw);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            failure = Failure.Cancellation;
            throw new OperationCanceledException(ct);
        }
        catch (InvalidOperationException ex) when (phase == Phase.Preparation
            && ex.Message is "SRI_RECEPTION_ENDPOINT_NOT_CONFIGURED" or "SRI_AUTHORIZATION_ENDPOINT_NOT_CONFIGURED"
                or "SRI_VALIDITY_ENDPOINT_NOT_CONFIGURED" or "INVALID_SRI_ENVIRONMENT" or "SRI_PRODUCTION_SUBMISSION_DISABLED")
        {
            failure = Failure.Local;
            throw;
        }
        catch (Exception ex)
        {
            failure ??= ex switch
            {
                OperationCanceledException { InnerException: TimeoutException } => Failure.Timeout,
                OperationCanceledException => Failure.Cancellation,
                HttpRequestException => Failure.Transport,
                XmlException => Failure.InvalidResponse,
                _ => phase == Phase.Preparation ? Failure.Local : Failure.Response
            };
            if (ex is HttpRequestException http)
            {
                transportError = http.HttpRequestError;
                status ??= (int?)http.StatusCode;
            }
            // Callers and diagnostics get no exception payload, endpoint, SOAP, or document identity.
            throw new InvalidOperationException(communicationError);
        }
        finally
        {
            _logger.Log(failure.HasValue ? LogLevel.Warning : LogLevel.Information,
                "SRI SOAP {Operation} {Mode} {Phase} environment {Environment} in {DurationMs}ms HTTP {HttpStatus} failure {Failure} fault {SoapFault} transport {TransportError}",
                operation, mode, phase, environment is 1 or 2 ? environment : (int?)null,
                (long)Stopwatch.GetElapsedTime(started).TotalMilliseconds, status, failure, fault, transportError);
        }
    }

    private static SoapFault ClassifySoapFault(string raw)
    {
        const string soap11 = "http://schemas.xmlsoap.org/soap/envelope/";
        const string soap12 = "http://www.w3.org/2003/05/soap-envelope";
        XElement? root;
        try { root = XDocument.Parse(raw).Root; }
        catch (XmlException) { return SoapFault.None; }
        var ns = root?.Name.Namespace;
        if (ns is null || ns.NamespaceName is not (soap11 or soap12) || root!.Name != ns + "Envelope")
            return SoapFault.None;
        var fault = root.Elements(ns + "Body").SelectMany(body => body.Elements(ns + "Fault")).FirstOrDefault();
        if (fault is null) return SoapFault.None;
        var node = ns.NamespaceName == soap11 ? fault.Element("faultcode") : fault.Element(ns + "Code")?.Element(ns + "Value");
        var qname = node?.Value.Trim().Split(':');
        if (qname is not [var prefix, var code] || prefix.Length == 0 || node!.GetNamespaceOfPrefix(prefix) != ns)
            return SoapFault.Other;
        return (ns.NamespaceName, code) switch
        {
            (soap11, "Client") or (soap12, "Sender") => SoapFault.Client,
            (soap11, "Server") or (soap12, "Receiver") => SoapFault.Server,
            (_, "VersionMismatch") => SoapFault.VersionMismatch,
            (_, "MustUnderstand") => SoapFault.MustUnderstand,
            _ => SoapFault.Other
        };
    }

    private static string BuildReceptionEnvelope(string xmlBase64)
        => $"""
           <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:rec="{ReceptionNamespace}">
             <soapenv:Header/>
             <soapenv:Body>
               <rec:validarComprobante>
                 <xml>{SecurityElementEscape(xmlBase64)}</xml>
               </rec:validarComprobante>
             </soapenv:Body>
           </soapenv:Envelope>
           """;

    private static string BuildAuthorizationEnvelope(string accessKey)
        => $"""
           <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:aut="{AuthorizationNamespace}">
             <soapenv:Header/>
             <soapenv:Body>
               <aut:autorizacionComprobante>
                 <claveAccesoComprobante>{SecurityElementEscape(accessKey)}</claveAccesoComprobante>
               </aut:autorizacionComprobante>
             </soapenv:Body>
           </soapenv:Envelope>
           """;

    private static SriReceptionResponse ParseReceptionResponse(string rawResponseXml)
    {
        var document = XDocument.Parse(rawResponseXml, LoadOptions.PreserveWhitespace);
        var estado = FirstValue(document, "estado")?.Trim().ToUpperInvariant();
        var messages = ParseMessages(document);

        return new SriReceptionResponse
        {
            RawResponseXml = rawResponseXml,
            Estado = estado,
            Messages = messages
        };
    }

    private static SriAuthorizationResponse ParseAuthorizationResponse(string rawResponseXml, bool delegated)
    {
        var document = XDocument.Parse(rawResponseXml, LoadOptions.PreserveWhitespace);
        var authorizationNodes = Descendants(document, "autorizacion").Take(2).ToArray();
        var authorizationNode = authorizationNodes.FirstOrDefault();
        var (consultedKey, emptyResult, record, declaredMultiple) = ReadAuthorizationEvidence(document);
        var multiple = delegated && (authorizationNodes.Length > 1 || declaredMultiple);
        var responseContainer = multiple ? document : authorizationNode ?? (XContainer)document;
        var estado = multiple ? null : FirstValue(responseContainer, "estado")?.ToUpperInvariant();
        var officialRejection = delegated && estado == "RECHAZADO";
        bool IsDirectField(string field)
        {
            var nodes = record?.Elements(field).Take(2).ToArray();
            return nodes is [var node] && !node.HasElements
                && Descendants(record!, field).Take(2).ToArray() is [var unique] && ReferenceEquals(node, unique);
        }

        return new SriAuthorizationResponse
        {
            RawResponseXml = rawResponseXml,
            Estado = string.IsNullOrWhiteSpace(estado) ? "PENDIENTE" : estado,
            ConsultedAccessKey = delegated ? consultedKey?.Trim() : consultedKey,
            HasExplicitEmptyResult = emptyResult,
            HasMultipleAuthorizationRecords = multiple,
            HasTerminalAuthorizationClaim = multiple && Descendants(document, "estado").Any(e =>
                e.Value.Trim().ToUpperInvariant() is "AUTORIZADO" or "NO AUTORIZADO" or "RECHAZADO"),
            HasSingleAuthorizationRecord = !multiple && record is not null && ReferenceEquals(record, authorizationNode)
                && IsDirectField("estado") && (!officialRejection && estado is not ("AUTORIZADO" or "NO AUTORIZADO")
                    || (IsDirectField("ambiente") && IsDirectField("comprobante")
                        && (IsDirectField("numeroAutorizacion")
                            || (officialRejection || estado == "NO AUTORIZADO") && !Descendants(record, "numeroAutorizacion").Any()))),
            AuthorizationEnvironment = record?.Element("ambiente")?.Value.Trim(),
            AuthorizationNumber = multiple ? null : officialRejection
                ? record?.Element("numeroAutorizacion")?.Value.Trim() : FirstValue(responseContainer, "numeroAutorizacion"),
            AuthorizationDate = multiple ? null : ParseSriDate(FirstValue(responseContainer, "fechaAutorizacion")),
            AuthorizedXml = multiple ? null : FirstValue(responseContainer, "comprobante"),
            Messages = ParseMessages(responseContainer)
        };
    }

    private static (string? Key, bool Empty, XElement? Record, bool DeclaredMultiple) ReadAuthorizationEvidence(XDocument document)
    {
        XNamespace sri = AuthorizationNamespace;
        var result = ReadSoapResult(document, sri + "autorizacionComprobanteResponse", "RespuestaAutorizacionComprobante");
        if (result is null) return default;
        var keys = result.Elements("claveAccesoConsultada").Take(2).ToArray();
        var counts = result.Elements("numeroComprobantes").Take(2).ToArray();
        var lists = result.Elements("autorizaciones").Take(2).ToArray();
        var multiple = counts.Any(count => int.TryParse(count.Value.Trim(), NumberStyles.None,
            CultureInfo.InvariantCulture, out var value) && value > 1);
        if (keys is not [var key] || key.HasElements || counts is not [var count] || count.HasElements
            || lists.Length > 1 || result.Elements().Any(e =>
                e.Name != "claveAccesoConsultada" && e.Name != "numeroComprobantes" && e.Name != "autorizaciones"))
            return (null, false, null, multiple);

        var list = lists.SingleOrDefault();
        var records = list?.Elements().Take(2).ToArray() ?? [];
        if (list?.Nodes().OfType<XText>().Any(t => !string.IsNullOrWhiteSpace(t.Value)) == true)
            return (null, false, null, multiple);
        return (key.Value, count.Value.Trim() == "0" && records.Length == 0
            && !document.Descendants().Any(e => e.Name.LocalName is "estado" or "Fault" or "faultstring"),
            count.Value.Trim() == "1" && records is [var record] && record.Name == "autorizacion" ? record : null, multiple);
    }

    internal static SriValidityResponse ParseValidityResponse(string rawXml, string expectedKey)
    {
        var inconclusive = new SriValidityResponse(SriValidityEvidence.Inconclusive, RawResponseXml: rawXml);
        XDocument document;
        try { document = XDocument.Parse(rawXml); }
        catch (XmlException) { return inconclusive; }
        XNamespace sri = ValidityNamespace;
        var result = ReadSoapResult(document, sri + "consultarEstadoAutorizacionComprobanteResponse", "EstadoAutorizacionComprobante");
        if (result is null || SingleField(result, "claveAcceso", trim: false) != expectedKey)
            return inconclusive;

        var query = SingleField(result, "estadoConsulta")?.ToUpperInvariant();
        var status = SingleField(result, "estadoAutorizacion")?.ToUpperInvariant();
        var messages = result.Elements("mensajes").Take(2).ToArray();
        var entries = messages.Length == 1 ? messages[0].Elements().Take(2).ToArray() : [];
        // A positive indication for this key blocks replay, even with warnings.
        // This service is never used to finalize a fiscal state by itself.
        if (status is "AUTORIZADO" or "NO AUTORIZADO" or "PENDIENTE DE ANULAR" or "ANULADO")
            return new(SriValidityEvidence.RecordExists, expectedKey, status, rawXml);

        if (query == "RECHAZADA" && result.Elements().All(e => e.Name == "claveAcceso" || e.Name == "estadoConsulta" || e.Name == "mensajes")
            && entries is [var entry] && entry.Name == "mensaje" && SingleField(entry, "identificador") == "99"
            && NormalizeValidityDetail(SingleField(entry, "informacionAdicional")) == "NO EXISTEN DATOS PARA LOS PARAMETROS INGRESADOS")
            return new(SriValidityEvidence.NoRecord, expectedKey, "RECHAZADA", rawXml, "99");

        return inconclusive with { ConsultedAccessKey = expectedKey };
    }

    private static XElement? ReadSoapResult(XDocument document, XName operationName, XName resultName)
    {
        XNamespace soap = "http://schemas.xmlsoap.org/soap/envelope/";
        if (document.Root?.Name != soap + "Envelope"
            || document.Descendants().Any(e => e.Name.LocalName is "Fault" or "faultstring"))
            return null;
        var bodies = document.Root.Elements(soap + "Body").Take(2).ToArray();
        if (bodies is not [var body] || body.Elements().Take(2).ToArray() is not [var operation]
            || operation.Name != operationName || operation.Elements().Take(2).ToArray() is not [var result]
            || result.Name != resultName)
            return null;
        return result;
    }

    private static string? SingleField(XElement element, XName field, bool trim = true)
        => element.Elements(field).Take(2).ToArray() is [var node] && !node.HasElements
            ? trim ? node.Value.Trim() : node.Value : null;

    private static string? NormalizeValidityDetail(string? value)
    {
        if (value is null) return null;
        var withoutAccents = new string(value.Normalize(NormalizationForm.FormD)
            .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray());
        return string.Join(' ', withoutAccents.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)).ToUpperInvariant();
    }

    private static IReadOnlyList<SriResponseMessage> ParseMessages(XContainer container)
    {
        var messages = Descendants(container, "mensaje")
            .Where(element => element.Elements().Any())
            .Select(element => new SriResponseMessage
            {
                Identifier = FirstValue(element, "identificador"),
                Type = FirstValue(element, "tipo"),
                Message = FirstValue(element, "mensaje"),
                AdditionalInfo = FirstValue(element, "informacionAdicional")
            })
            .Where(message =>
                !string.IsNullOrWhiteSpace(message.Identifier)
                || !string.IsNullOrWhiteSpace(message.Type)
                || !string.IsNullOrWhiteSpace(message.Message)
                || !string.IsNullOrWhiteSpace(message.AdditionalInfo))
            .ToList();

        if (messages.Count > 0)
        {
            return messages;
        }

        var fault = FirstValue(container, "faultstring");
        return string.IsNullOrWhiteSpace(fault)
            ? Array.Empty<SriResponseMessage>()
            : new[]
            {
                new SriResponseMessage
                {
                    Type = "SOAP_FAULT",
                    Message = fault
                }
            };
    }

    private static IEnumerable<XElement> Descendants(XContainer container, string localName)
        => container.Descendants()
            .Where(element => string.Equals(element.Name.LocalName, localName, StringComparison.OrdinalIgnoreCase));

    private static string? FirstValue(XContainer container, string localName)
        => Descendants(container, localName)
            .Select(element => element.Value?.Trim())
            .FirstOrDefault(value => !string.IsNullOrWhiteSpace(value));

    private static DateTime? ParseSriDate(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var formats = new[]
        {
            "dd/MM/yyyy HH:mm:ss",
            "dd/MM/yyyy H:mm:ss",
            "yyyy-MM-ddTHH:mm:ss",
            "yyyy-MM-ddTHH:mm:ssK",
            "yyyy-MM-dd HH:mm:ss"
        };

        if (DateTime.TryParseExact(
            value,
            formats,
            CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
            out var parsedExact))
        {
            return parsedExact;
        }

        return DateTime.TryParse(
            value,
            CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
            out var parsed)
            ? parsed
            : null;
    }

    private static string SecurityElementEscape(string value)
        => System.Security.SecurityElement.Escape(value) ?? string.Empty;
}
