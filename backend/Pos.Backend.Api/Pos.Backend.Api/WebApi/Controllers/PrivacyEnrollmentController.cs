using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Pos.Backend.Api.Configuration;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Security;
using Pos.Backend.Api.Infrastructure.Services;
using Pos.Backend.Api.WebApi.Filters;

namespace Pos.Backend.Api.WebApi.Controllers;

[ApiController]
[AllowAnonymous]
[EnableRateLimiting(SecurityConfiguration.LoginPolicy)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[RequestSizeLimit(8192)]
[Route("api/privacy/enrollment")]
public sealed class PrivacyEnrollmentController(PrivacyLegalService legal) : ControllerBase
{
    [HttpPost("review")]
    public Task<PrivacyEnrollmentReview> Review(PrivacyReviewRequest request) => legal.ReviewAsync(request);

    [HttpPost("handoff")]
    public async Task<IActionResult> Handoff(PrivacyHandoffRequest request)
    {
        await legal.HandoffAsync(request);
        return NoContent();
    }

    [HttpPost("confirm")]
    public async Task<IActionResult> Confirm(PrivacyEnrollmentConfirmation request)
    {
        await legal.ConfirmAsync(request);
        return NoContent();
    }
}

[ApiController]
[Authorize(Policy = AppPolicies.PlatformAdmin)]
[RequirePlatformContext]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/platform")]
public sealed class PlatformPrivacyController(PrivacyLegalService legal) : ControllerBase
{
    [HttpGet("privacy/legal-releases")]
    public Task<IReadOnlyList<PrivacyLegalVersion>> History(int before = 0) => legal.LegalHistoryAsync(before);

    [HttpGet("privacy/legal-releases/{id:int}")]
    public Task<PrivacyLegalDocument> GetPublished(int id) => legal.GetPublishedAsync(id);

    [HttpPost("privacy/legal-releases")]
    [RequestSizeLimit(768_000)]
    public Task<PrivacyLegalDocument> Publish(PrivacyLegalInput request) => legal.PublishAsync(request);

    [HttpGet("tenants/{companyId:int}/privacy")]
    public Task<PrivacyPlatformStatus> Status(int companyId, string? search) => legal.StatusAsync(companyId, search);

    [HttpPut("tenants/{companyId:int}/privacy/representation")]
    public async Task<IActionResult> Designate(int companyId, PrivacyRepresentationInput request)
    {
        await legal.DesignateAsync(companyId, request);
        return NoContent();
    }

    [HttpDelete("tenants/{companyId:int}/privacy/representation/{representationId:int}")]
    public async Task<IActionResult> Revoke(int companyId, int representationId)
    {
        await legal.RevokeAsync(companyId, representationId);
        return NoContent();
    }

    [HttpPut("tenants/{companyId:int}/privacy/representation/{representationId:int}/custody")]
    public async Task<IActionResult> VerifyCustody(int companyId, int representationId, PrivacyCustodyInput request)
    {
        await legal.VerifyCustodyAsync(companyId, representationId, request);
        return NoContent();
    }

    [HttpPost("tenants/{companyId:int}/privacy/representation/{representationId:int}/reissue")]
    [RequestSizeLimit(8192)]
    public async Task<IActionResult> Reissue(int companyId, int representationId, PrivacyProvisionalReissue request)
    {
        await legal.ReissueProvisionalAsync(companyId, representationId, request);
        return NoContent();
    }

    [HttpPost("tenants/{companyId:int}/privacy/regularization")]
    public async Task<IActionResult> Communicate(int companyId)
    {
        await legal.CommunicateRegularizationAsync(companyId);
        return NoContent();
    }

    [HttpPost("tenants/{companyId:int}/privacy/initial-admin/reissue")]
    [RequestSizeLimit(8192)]
    public async Task<IActionResult> ReissueInitialAdmin(int companyId, PrivacyProvisionalReissue request)
    {
        await legal.ReissueInitialAdminAsync(companyId, request);
        return NoContent();
    }
}
