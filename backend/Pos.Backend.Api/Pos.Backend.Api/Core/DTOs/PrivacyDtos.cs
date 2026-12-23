namespace Pos.Backend.Api.Core.DTOs;

public sealed record PrivacyLegalInput(string Version, string Terms, string ProcessingAgreement,
    string Policy, string ApprovalReference, bool Confirmed);
public sealed record PrivacyLegalDocument(int Id, string Version, string Terms, string ProcessingAgreement,
    string Policy, DateTime PublishedAt);
public sealed record PrivacyLegalVersion(int Id, string Version, DateTime PublishedAt);
public sealed record PrivacyReviewRequest(string Username, string Password);
public sealed record PrivacyHandoffRequest(string Username, string Password, string NewPassword, string? ConfirmNewPassword = null);
public sealed record PrivacyHandoffResult(bool ReviewDocuments, bool WaitForCustody);
public sealed record PrivacyCustodyInput(string Reference, bool Verified);
public sealed record PrivacyProvisionalReissue(string NewProvisionalPassword, string Reference, bool Verified);
public sealed record PrivacyEnrollmentReview(int RepresentationId, bool OwnOperation, bool FirstActivationPending,
    PrivacyLegalDocument Document, bool ContractRecorded, bool PolicyReceived,
    string CompanyName, string CompanyRuc, bool DpaRequired);
public sealed record PrivacyEnrollmentConfirmation(string Username, string Password, int RepresentationId,
    int ReleaseId, bool AcceptContract, bool ReceivedPolicy);
public sealed record PrivacyRepresentationInput(int UserId, string Reference, bool OwnOperation, bool Verified,
    int? ExpectedRepresentationId = null, PlatformAdminInput? ContractualAccount = null, string? DpaExemptionReference = null);
public sealed record PrivacyRepresentationStatus(int Id, int UserId, string Username, string Reference, bool OwnOperation,
    DateTime VerifiedAt, bool HandoffComplete, bool CustodyVerified, bool ContractualOnly, bool DocumentsComplete);
public sealed record PrivacyRepresentativeCandidate(int Id, string Username);
public sealed record PrivacyPlatformStatus(bool FirstActivationPending, DateTime? CommunicatedAt,
    PrivacyRepresentationStatus? Representation, bool ReadyForActivation,
    IReadOnlyList<PrivacyRepresentativeCandidate> Candidates, bool InitialAdminPasswordReady, bool SeparateInitialAdmin,
    string CompanyName, string? InitialAdminUsername);
