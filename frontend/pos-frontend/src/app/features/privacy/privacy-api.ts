import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import type { EnrollmentAccount } from '../../modules/platform/platform.model';

export interface PrivacyPurpose { audience: 'users' | 'buyers'; purpose: string; basis: string; retention: string }
export interface PrivacyAudience { collection: string; recipients: string; transfers: string; otherInformation: string }
export interface PrivacyFields {
  controllerName: string; rightsContact: string; users: PrivacyAudience; buyers: PrivacyAudience; purposes: PrivacyPurpose[];
}
export interface PrivacyDraft { revision: string | null; fields: PrivacyFields; pendingPublication?: boolean }
export interface PrivacyPreview { usersText: string; buyersText: string; hash: string }
export interface NoticeSummary { version: number; publishedAt: string }
export interface NoticeVersion extends NoticeSummary { usersText: string; buyersText: string | null }
export interface LegalDocument {
  id: number; version: string; terms: string; processingAgreement: string; policy: string; publishedAt: string;
}
export interface PrivacySelf {
  policy: LegalDocument | null; policyReceived: boolean; notice: NoticeSummary | null; noticeReceived: boolean;
  canManage: boolean; canReadEvidence: boolean;
}
export interface PrivacyEvidence { kind: string; documentId: number; version: string; username: string; recordedAt: string }
export interface EnrollmentReview {
  representationId: number; ownOperation: boolean; firstActivationPending: boolean; document: LegalDocument;
  contractRecorded: boolean; policyReceived: boolean;
  companyName: string; companyRuc: string; dpaRequired: boolean;
}
export interface NotificationItem {
  key: string; category: 'information' | 'pendingAction' | 'activationRequirement'; title: string;
  destination: string; dueAt: string | null; resolved: boolean; read: boolean;
}
export interface NotificationPage { items: NotificationItem[]; unread: number; hasMore: boolean }
export interface PublicPrivacyDocument { version: number | string; publishedAt: string; text: string }
export interface PrivacyRepresentation {
  id: number; userId: number; username: string; reference: string; ownOperation: boolean;
  handoffComplete: boolean; custodyVerified: boolean; contractualOnly: boolean; documentsComplete: boolean;
}
export interface PrivacyPlatformStatus {
  firstActivationPending: boolean; communicatedAt: string | null; readyForActivation: boolean;
  representation: PrivacyRepresentation | null; candidates: { id: number; username: string }[];
  initialAdminPasswordReady: boolean; separateInitialAdmin: boolean;
  companyName: string; initialAdminUsername: string | null;
}
export interface LegalPublication {
  version: string; approvalReference: string; terms: string; processingAgreement: string; policy: string; confirmed: boolean;
}

@Injectable({ providedIn: 'root' })
export class PrivacyApi {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/api`;
  private readonly base = `${this.api}/privacy`;
  self() { return this.http.get<PrivacySelf>(`${this.base}/me`); }
  draft() { return this.http.get<PrivacyDraft>(`${this.base}/draft`); }
  save(draft: PrivacyDraft) { return this.http.put<PrivacyDraft>(`${this.base}/draft`, draft); }
  preview(fields: PrivacyFields) { return this.http.post<PrivacyPreview>(`${this.base}/preview`, fields); }
  publish(revision: string, previewHash: string, confirmed: boolean) {
    return this.http.post<{ version: NoticeSummary; publicId: string }>(`${this.base}/publish`, { revision, previewHash, confirmed });
  }
  history(before: number) { return this.http.get<NoticeSummary[]>(`${this.base}/versions`, { params: { before } }); }
  notice(version: number) { return this.http.get<NoticeVersion>(`${this.base}/versions/${version}`); }
  link() { return this.http.get<{ publicId: string | null }>(`${this.base}/buyer-link`); }
  buyers(id: string) { return this.http.get<PublicPrivacyDocument>(`${this.base}/buyers/${encodeURIComponent(id)}`); }
  publicPolicy() { return this.http.get<PublicPrivacyDocument>(`${this.base}/public-policy`); }
  legal(id: number) { return this.http.get<LegalDocument>(`${this.base}/legal/${id}`); }
  receive(id: number, policy: boolean) {
    return this.http.post<void>(`${this.base}/${policy ? 'legal' : 'versions'}/${id}/receive`, { received: true });
  }
  evidence(page: number, own: boolean) {
    return this.http.get<PrivacyEvidence[]>(`${this.base}/evidence`, { params: { page, own } });
  }
  handoff(username: string, password: string, newPassword: string, confirmNewPassword: string) {
    return this.http.post<{ reviewDocuments: boolean; waitForCustody: boolean }>(
      `${this.base}/enrollment/handoff`, { username, password, newPassword, confirmNewPassword });
  }
  review(username: string, password: string) {
    return this.http.post<EnrollmentReview>(`${this.base}/enrollment/review`, { username, password });
  }
  confirm(username: string, password: string, review: EnrollmentReview, acceptContract: boolean, receivedPolicy: boolean) {
    return this.http.post<void>(`${this.base}/enrollment/confirm`, { username, password, representationId: review.representationId,
      releaseId: review.document.id, acceptContract, receivedPolicy });
  }
  notifications(page: number) {
    return this.http.get<NotificationPage>(`${this.api}/notifications`, { params: { page } });
  }
  read(key: string) { return this.http.put<void>(`${this.api}/notifications/read`, { key }); }
  platformStatus(companyId: number, search: string) {
    return this.http.get<PrivacyPlatformStatus>(this.tenantPrivacy(companyId), { params: { search } });
  }
  communicate(companyId: number) { return this.http.post<void>(`${this.tenantPrivacy(companyId)}/regularization`, {}); }
  designate(companyId: number, body: { userId: number; reference: string; verified: boolean; ownOperation: boolean;
    expectedRepresentationId: number | null; contractualAccount: EnrollmentAccount | null; dpaExemptionReference: string | null }) {
    return this.http.put<void>(`${this.tenantPrivacy(companyId)}/representation`, body);
  }
  revoke(companyId: number, id: number) { return this.http.delete<void>(`${this.tenantPrivacy(companyId)}/representation/${id}`); }
  custody(companyId: number, id: number, reference: string, verified: boolean) {
    return this.http.put<void>(`${this.tenantPrivacy(companyId)}/representation/${id}/custody`, { reference, verified });
  }
  reissue(companyId: number, id: number, newProvisionalPassword: string, reference: string, verified: boolean) {
    return this.http.post<void>(`${this.tenantPrivacy(companyId)}/representation/${id}/reissue`,
      { newProvisionalPassword, reference, verified });
  }
  reissueInitialAdmin(companyId: number, newProvisionalPassword: string, reference: string, verified: boolean) {
    return this.http.post<void>(`${this.tenantPrivacy(companyId)}/initial-admin/reissue`,
      { newProvisionalPassword, reference, verified });
  }
  publishLegal(input: LegalPublication) { return this.http.post<LegalDocument>(`${this.api}/platform/privacy/legal-releases`, input); }
  legalHistory(before: number) { return this.http.get<Pick<LegalDocument, 'id' | 'version' | 'publishedAt'>[]>(`${this.api}/platform/privacy/legal-releases`, { params: { before } }); }
  platformLegal(id: number) { return this.http.get<LegalDocument>(`${this.api}/platform/privacy/legal-releases/${id}`); }
  private tenantPrivacy(companyId: number) { return `${this.api}/platform/tenants/${companyId}/privacy`; }
}
