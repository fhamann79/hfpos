using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Infrastructure.Services;

namespace Pos.Backend.Api.WebApi.Controllers;

[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[RequestSizeLimit(160_000)]
[Route("api/privacy")]
public sealed class PrivacyController(PrivacyNoticeService notices) : ControllerBase
{
    [HttpGet("me")]
    public Task<PrivacySelfStatus> Me() => notices.SelfAsync();

    [HttpGet("draft")]
    public Task<PrivacyDraftView> Draft() => notices.DraftAsync();

    [HttpPut("draft")]
    public Task<PrivacyDraftView> Save(PrivacyDraftInput request) => notices.SaveDraftAsync(request);

    [HttpPost("preview")]
    public Task<PrivacyNoticePreview> Preview(PrivacyNoticeFields fields) => notices.PreviewAsync(fields);

    [HttpPost("publish")]
    public Task<PrivacyPublishedNotice> Publish(PrivacyPublishInput request) => notices.PublishAsync(request);

    [HttpGet("buyer-link")]
    public async Task<object> BuyerLink() => new { PublicId = await notices.PublicIdAsync() };

    [HttpGet("versions")]
    public Task<IReadOnlyList<PrivacyNoticeSummary>> Versions(int before = 0) => notices.HistoryAsync(before);

    [HttpGet("versions/{version:int}")]
    public Task<PrivacyNoticeVersion> Version(int version) => notices.VersionAsync(version);

    [HttpGet("legal/{id:int}")]
    public Task<PrivacyLegalDocument> LegalVersion(int id) => notices.LegalVersionAsync(id);

    [HttpGet("evidence")]
    public Task<IReadOnlyList<PrivacyEvidenceEntry>> Evidence(int page = 1, bool own = true) => notices.EvidenceAsync(page, own);

    [HttpPost("legal/{id:int}/receive")]
    public async Task<IActionResult> ReceivePolicy(int id, PrivacyConfirmation request)
    {
        await notices.ReceiveAsync(id, true, request.Received);
        return NoContent();
    }

    [HttpPost("versions/{id:int}/receive")]
    public async Task<IActionResult> ReceiveNotice(int id, PrivacyConfirmation request)
    {
        await notices.ReceiveAsync(id, false, request.Received);
        return NoContent();
    }

    [AllowAnonymous]
    [HttpGet("buyers/{publicId:guid}")]
    public Task<PrivacyBuyerNotice> Buyers(Guid publicId) => notices.BuyersAsync(publicId);

    [AllowAnonymous]
    [HttpGet("public-policy")]
    public Task<PrivacyPublicPolicy> PublicPolicy() => notices.PublicPolicyAsync();
}

[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/notifications")]
public sealed class InternalNotificationsController(InternalNotificationService notifications) : ControllerBase
{
    [HttpGet]
    public Task<InternalNotificationPage> List(int page = 1, int size = 10) => notifications.ListAsync(page, size);

    [HttpPut("read")]
    [RequestSizeLimit(1024)]
    public async Task<IActionResult> MarkRead(NotificationReadInput request)
    {
        await notifications.MarkReadAsync(request.Key);
        return NoContent();
    }
}

public sealed record NotificationReadInput(string Key);
