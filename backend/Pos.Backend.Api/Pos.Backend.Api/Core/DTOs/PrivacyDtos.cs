namespace Pos.Backend.Api.Core.DTOs;

public sealed record PrivacyLegalInput(string Version, string Terms, string ProcessingAgreement,
    string Policy, string ApprovalReference, bool Confirmed);
public sealed record PrivacyLegalDocument(int Id, string Version, string Terms, string ProcessingAgreement,
    string Policy, DateTime PublishedAt);
public sealed record PrivacyReviewRequest(string Username, string Password);
public sealed record PrivacyHandoffRequest(string Username, string Password, string NewPassword);
public sealed record PrivacyCustodyInput(string Reference, bool Verified);
public sealed record PrivacyProvisionalReissue(string NewProvisionalPassword, string Reference, bool Verified);
public sealed record PrivacyEnrollmentReview(int RepresentationId, bool OwnOperation, bool FirstActivationPending,
    PrivacyLegalDocument Document, bool ContractRecorded, bool PolicyReceived);
public sealed record PrivacyEnrollmentConfirmation(string Username, string Password, int RepresentationId,
    int ReleaseId, bool AcceptContract, bool ReceivedPolicy);
public sealed record PrivacyRepresentationInput(int UserId, string Reference, bool OwnOperation, bool Verified,
    int? ExpectedRepresentationId = null);
public sealed record PrivacyRepresentationStatus(int Id, int UserId, string Username, string Reference, bool OwnOperation,
    DateTime VerifiedAt, bool HandoffComplete, bool CustodyVerified);
public sealed record PrivacyRepresentativeCandidate(int Id, string Username);
public sealed record PrivacyPlatformStatus(bool FirstActivationPending, DateTime? CommunicatedAt,
    PrivacyRepresentationStatus? Representation, bool ReadyForActivation,
    IReadOnlyList<PrivacyRepresentativeCandidate> Candidates);
