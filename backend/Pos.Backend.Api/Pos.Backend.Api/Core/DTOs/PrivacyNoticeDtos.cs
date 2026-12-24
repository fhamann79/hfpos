using System.Text.Json.Serialization;

namespace Pos.Backend.Api.Core.DTOs;

public sealed record PrivacyPurpose(string Audience, string Purpose, string Basis, string Retention);
public sealed record PrivacyAudience(string Collection, string Recipients, string Transfers, string OtherInformation);
public sealed record PrivacyNoticeFields(string ControllerName, string RightsContact, PrivacyAudience Users,
    PrivacyAudience Buyers, IReadOnlyList<PrivacyPurpose> Purposes);
public sealed record PrivacyDraftInput(Guid? Revision, PrivacyNoticeFields Fields);
public sealed record PrivacyDraftView(Guid? Revision, PrivacyNoticeFields Fields,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? PendingPublication = null);
public sealed record PrivacyPublishInput(Guid Revision, string PreviewHash, bool Confirmed);
public sealed record PrivacyNoticePreview(string UsersText, string BuyersText, string Hash);
public sealed record PrivacyNoticeVersion(int Version, DateTime PublishedAt, string UsersText, string? BuyersText);
public sealed record PrivacyNoticeSummary(int Version, DateTime PublishedAt);
public sealed record PrivacyPublishedNotice(PrivacyNoticeSummary Version, Guid PublicId);
public sealed record PrivacySelfStatus(PrivacyLegalDocument? Policy, bool PolicyReceived, PrivacyNoticeSummary? Notice,
    bool NoticeReceived, bool CanManage, bool CanReadEvidence);
public sealed record PrivacyEvidenceEntry(string Kind, int DocumentId, string Version, string Username, DateTime RecordedAt);
public sealed record PrivacyBuyerNotice(int Version, DateTime PublishedAt, string Text);
public sealed record PrivacyPublicPolicy(string Version, DateTime PublishedAt, string Text);
public sealed record PrivacyConfirmation(bool Received);
