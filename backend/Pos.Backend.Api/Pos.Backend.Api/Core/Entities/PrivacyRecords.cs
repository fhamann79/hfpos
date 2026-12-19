namespace Pos.Backend.Api.Core.Entities;

public sealed class PrivacyContractualIdentity
{
    public int UserId { get; set; }
}

public sealed class PrivacyLegalRelease
{
    public int Id { get; set; }
    public string Version { get; set; } = "";
    public string Terms { get; set; } = "";
    public string ProcessingAgreement { get; set; } = "";
    public string Policy { get; set; } = "";
    public string ApprovalReference { get; set; } = "";
    public int PlatformUserId { get; set; }
    public DateTime PublishedAt { get; set; }
}

public sealed class PrivacyTenant
{
    public int CompanyId { get; set; }
    public bool FirstActivationPending { get; set; }
    public Guid PublicNoticeId { get; set; } = Guid.NewGuid();
    public DateTime? RegularizationCommunicatedAt { get; set; }
    public int? InitialAdminId { get; set; }
    public long? InitialAdminPasswordVersion { get; set; }
}

public sealed class PrivacyRepresentation
{
    public int Id { get; set; }
    public int CompanyId { get; set; }
    public int UserId { get; set; }
    public int VerifiedByPlatformUserId { get; set; }
    public string Reference { get; set; } = "";
    public bool OwnOperation { get; set; }
    public string? DpaExemptionReference { get; set; }
    public bool VerifyDeliveryAtActivation { get; set; }
    public DateTime VerifiedAt { get; set; }
    public long? HandoffSessionVersion { get; set; }
    public DateTime? HandoffAt { get; set; }
    public string? CustodyReference { get; set; }
    public DateTime? CustodyVerifiedAt { get; set; }
    public int? CustodyVerifiedByPlatformUserId { get; set; }
    public DateTime? RevokedAt { get; set; }
    public int? RevokedByPlatformUserId { get; set; }
    public int? ReissuedFromId { get; set; }
}

public sealed class PrivacyLegalEvidence
{
    public int Id { get; set; }
    public int CompanyId { get; set; }
    public int UserId { get; set; }
    public int ReleaseId { get; set; }
    public string Kind { get; set; } = "";
    public int? RepresentationId { get; set; }
    public DateTime RecordedAt { get; set; }
}

public sealed class PrivacyNoticeDraft
{
    public int CompanyId { get; set; }
    public Guid Revision { get; set; }
    public string Fields { get; set; } = "";
}

public sealed class PrivacyNotice
{
    public int CompanyId { get; set; }
    public int Version { get; set; }
    public int PublishedByUserId { get; set; }
    public Guid DraftRevision { get; set; }
    public string UsersText { get; set; } = "";
    public string BuyersText { get; set; } = "";
    public DateTime PublishedAt { get; set; }
}

public sealed class PrivacyNoticeReceipt
{
    public int CompanyId { get; set; }
    public int UserId { get; set; }
    public int Version { get; set; }
    public DateTime ReceivedAt { get; set; }
}

public sealed class InternalNotificationRead
{
    public int CompanyId { get; set; }
    public int UserId { get; set; }
    public string Key { get; set; } = "";
    public DateTime ReadAt { get; set; }
}
