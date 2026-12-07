import { HttpErrorResponse } from '@angular/common/http';
import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PERMISSIONS } from '../../../../core/constants/permissions';
import { PermissionService } from '../../../../core/services/permission.service';
import { AuthStore } from '../../../../core/stores/auth.store';
import { SaleDocumentStatus } from '../../../pos-workstation/models/sale-document.model';
import {
  ElectronicDocumentDetail,
  ElectronicDocumentKind,
  ElectronicDocumentListItem,
  ElectronicDocumentSummary,
  ElectronicIssuingJobState,
  issuingStateLabel,
} from '../../models/electronic-document.model';
import { ElectronicDocumentService } from '../../services/electronic-document.service';
import { ElectronicDocumentsPage } from './electronic-documents-page';

const summary: ElectronicDocumentSummary = {
  totalDocuments: 42,
  invoiceCount: 30,
  creditNoteCount: 12,
  draftCount: 8,
  pendingAuthorizationCount: 6,
  authorizedCount: 24,
  rejectedCount: 3,
  cancelledCount: 1,
  withSriErrorCount: 4,
};

function row(overrides: Partial<ElectronicDocumentListItem> = {}): ElectronicDocumentListItem {
  return {
    key: 'invoice:7',
    kind: ElectronicDocumentKind.Invoice,
    id: 7,
    number: '001-001-000000007',
    businessDate: '2026-09-20',
    documentIssuedAt: '2026-09-20T15:00:00Z',
    createdAt: '2026-09-20T15:00:00Z',
    buyerName: 'Comprador',
    buyerIdentification: '0999999999001',
    buyerEmail: 'buyer@example.com',
    total: 115,
    documentStatus: SaleDocumentStatus.Authorized,
    accessKey: 'access-key',
    authorizationNumber: 'authorization-number',
    authorizedAt: '2026-09-20T16:00:00Z',
    sriEnvironment: 1,
    sriSignedAt: '2026-09-20T15:10:00Z',
    sriSubmittedAt: '2026-09-20T15:20:00Z',
    sriReceptionStatus: 'RECIBIDA',
    sriAuthorizationStatus: 'AUTORIZADO',
    sriLastSubmissionError: null,
    sriLastCheckedAt: '2026-09-20T16:00:00Z',
    hasSriXmlDraft: true,
    hasSriSignedXml: true,
    originalSaleId: null,
    originalSaleNumber: null,
    ...overrides,
  };
}

function detail(overrides: Partial<ElectronicDocumentDetail> = {}): ElectronicDocumentDetail {
  return {
    ...row(),
    buyerIdentificationType: '04',
    buyerAddress: 'Dirección',
    sriEmissionType: 1,
    sriNumericCode: '12345678',
    sriXmlGeneratedAt: '2026-09-20T15:00:00Z',
    sriSignatureHash: 'hash',
    sriSigningCertificateThumbprint: 'thumbprint',
    sriSigningCertificateSubject: 'CN=Test',
    sriSigningCertificateSerialNumber: 'serial',
    grossSubtotal: 100,
    discountAmount: 0,
    subtotal: 100,
    taxAmount: 15,
    reason: null,
    notes: null,
    ...overrides,
  };
}

describe('ElectronicDocumentsPage', () => {
  let component: ElectronicDocumentsPage;
  let permissions: WritableSignal<Set<string>>;
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let company: WritableSignal<number>;

  beforeEach(() => {
    permissions = signal(new Set([PERMISSIONS.reportsSalesRead]));
    company = signal(1);
    service = {
      getDocuments: vi.fn(() => of({
        items: [row(), row({ key: 'credit-note:7', kind: ElectronicDocumentKind.CreditNote })],
        page: 1,
        pageSize: 15,
        totalItems: 42,
        totalPages: 3,
        summary,
      })),
      getDetail: vi.fn(() => of(detail())),
      prepareSriDraft: vi.fn(() => of({})),
      signSri: vi.fn(() => of({})),
      submitSri: vi.fn(() => of({})),
      checkSriAuthorization: vi.fn(() => of({})),
      getReceptionRecovery: vi.fn(() => of({ code: 'FISCAL_RECOVERY_UNCERTAIN' })),
      recoverReception: vi.fn(() => of({ code: 'FISCAL_RECOVERY_RECEIVED' })),
      resumeIssuing: vi.fn(() => of({})),
      getSriXmlDraft: vi.fn(() => of(new Blob(['xml']))),
      getSriSignedXml: vi.fn(() => of(new Blob(['xml']))),
      getSriAuthorizedXml: vi.fn(() => of(new Blob(['xml']))),
      getSriRide: vi.fn(() => of({})),
      getSriRidePdf: vi.fn(() => of(new Blob(['pdf']))),
      getSriSubmissionAttempts: vi.fn(() => of([])),
      getSriEmailDeliveries: vi.fn(() => of([])),
      sendSriEmail: vi.fn(() => of({})),
    };

    TestBed.configureTestingModule({
      providers: [
        providePrimeNG({ unstyled: true, ripple: false }),
        { provide: ElectronicDocumentService, useValue: service },
        { provide: PermissionService, useValue: { hasPermission: (permission: string) => permissions().has(permission) } },
        { provide: AuthStore, useValue: { companyTimeZoneId: () => 'America/Guayaquil', companyId: company, establishmentId: () => 1, emissionPointId: () => 1, token: () => 'synthetic' } },
      ],
    });
    component = TestBed.runInInjectionContext(() => new ElectronicDocumentsPage());
  });

  afterEach(() => vi.restoreAllMocks());

  it('renders persisted authorization in Recuperación fiscal after reopening, without a recovery code', async () => {
    permissions.set(new Set([PERMISSIONS.reportsSalesRead, PERMISSIONS.sriDocumentsSubmit]));
    const fixture = TestBed.createComponent(ElectronicDocumentsPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.openDetail(row());
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const recovery = () => host.querySelector('[aria-labelledby="fiscal-recovery-heading"]');
    expect(page.recoveryCode()).toBe('');
    expect(recovery()?.textContent).toContain('Comprobante autorizado');
    expect(service['getReceptionRecovery']).not.toHaveBeenCalled();

    page.recoveryCode.set('FISCAL_RECOVERY_SEQUENCE_CONFLICT');
    fixture.detectChanges();
    expect(recovery()?.textContent).toContain('Comprobante autorizado');
    expect(recovery()?.textContent).toContain('conflicto de secuencial');

    permissions.set(new Set([PERMISSIONS.reportsSalesRead]));
    fixture.detectChanges();
    expect(recovery()).toBeNull();
  });

  it('keeps recovery warnings visible without treating an unpersisted result as authorized', async () => {
    permissions.set(new Set([PERMISSIONS.reportsSalesRead, PERMISSIONS.sriDocumentsSubmit]));
    service['getDetail'].mockReturnValue(of(detail({
      documentStatus: SaleDocumentStatus.PendingAuthorization,
      sriLastSubmissionError: 'Autorización pendiente en SRI.',
    })));
    const fixture = TestBed.createComponent(ElectronicDocumentsPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.openDetail(row());
    page.recoveryCode.set('FISCAL_RECOVERY_AUTHORIZED');
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const recovery = host.querySelector('[aria-labelledby="fiscal-recovery-heading"]');
    expect(recovery?.textContent).toContain('Actualice el detalle');
    expect(recovery?.textContent).not.toContain('Comprobante autorizado');
    expect(host.textContent).toContain('Autorización pendiente en SRI.');
  });

  it.each([
    { sriAuthorizationStatus: 'NO AUTORIZADO' },
    { authorizationNumber: null },
    { authorizedAt: null },
    { kind: ElectronicDocumentKind.CreditNote },
    { documentStatus: SaleDocumentStatus.Rejected },
  ])('does not infer reconciliation from partial or contradictory evidence: %j', overrides => {
    expect(component.hasPersistedInvoiceAuthorization(detail(overrides))).toBe(false);
  });

  it('renders seven processing states without inventing a queue for legacy or unknown values', () => {
    expect(Array.from({ length: 7 }, (_, state) => issuingStateLabel(state))).toEqual([
      'En cola', 'Procesando', 'Esperando autorizacion', 'Reintento programado',
      'Autorizado', 'Rechazado', 'Requiere atencion',
    ]);
    expect(issuingStateLabel(null)).toBeNull();
    expect(issuingStateLabel(undefined)).toBeNull();
    expect(issuingStateLabel(99 as ElectronicIssuingJobState)).toBeNull();
    expect(component.issuingLabel(row())).toBeNull();
  });

  it('discards late document A after B, and B after company context changes', () => {
    const a = new Subject<ElectronicDocumentDetail>();
    const b = new Subject<ElectronicDocumentDetail>();
    service['getDetail'].mockReturnValueOnce(a).mockReturnValueOnce(b);
    component.openDetail(row());
    component.openDetail(row({ id: 8, key: 'invoice:8' }));
    a.next(detail());
    expect(component.selectedDocument()).toBeNull();
    company.set(2);
    b.next(detail({ id: 8, key: 'invoice:8' }));
    expect(component.selectedDocument()).toBeNull();
    component.ngOnDestroy();
    b.next(detail({ id: 8, key: 'invoice:8' }));
    expect(component.selectedDocument()).toBeNull();
  });

  it('retains detail and history controls after a failed fiscal action', () => {
    permissions.update(p => new Set([...p, PERMISSIONS.sriDocumentsSign]));
    const draft = detail({ documentStatus: SaleDocumentStatus.Draft, hasSriSignedXml: false, sriSubmittedAt: null });
    service['getDetail'].mockReturnValue(of(draft));
    service['signSri'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'ELECTRONIC_ISSUING_BUSY' } })));
    component.openDetail(row());
    component.signSri(draft);
    expect(component.selectedDocument()).toEqual(draft);
    expect(component.detailError()).toBe('');
    expect(component.actionError()).toContain('ELECTRONIC_ISSUING_BUSY');
    component.openAttempts(draft);
    expect(service['getSriSubmissionAttempts']).toHaveBeenCalledOnce();
  });

  it('never calls manual SRI or recovery from a cashier with only POS create permission', () => {
    permissions.set(new Set([PERMISSIONS.posSalesCreate]));
    const invoice = detail({ documentStatus: SaleDocumentStatus.Draft, sriSubmittedAt: null });
    component.signSri(invoice); component.submitSri(invoice); component.checkAuthorization(invoice); component.resumeIssuing(invoice);
    expect(service['signSri']).not.toHaveBeenCalled();
    expect(service['submitSri']).not.toHaveBeenCalled();
    expect(service['checkSriAuthorization']).not.toHaveBeenCalled();
    expect(service['resumeIssuing']).not.toHaveBeenCalled();
    expect(permissions().has(PERMISSIONS.sriDocumentsSign)).toBe(false);
    expect(permissions().has(PERMISSIONS.sriDocumentsSubmit)).toBe(false);
  });

  it('loads once on init, uses backend summary and never triggers SRI actions automatically', () => {
    component.ngOnInit();

    expect(service['getDocuments']).toHaveBeenCalledOnce();
    expect(service['getDocuments']).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 15 }));
    expect(component.summary()).toEqual(summary);
    expect(component.totalItems()).toBe(42);
    expect(service['signSri']).not.toHaveBeenCalled();
    expect(service['submitSri']).not.toHaveBeenCalled();
    expect(service['checkSriAuthorization']).not.toHaveBeenCalled();
    expect(service['sendSriEmail']).not.toHaveBeenCalled();
  });

  it('uses one request id for a retry and requires an explicit action to confirm resend', () => {
    const invoice = detail({ buyerEmail: 'buyer@example.test' });
    service['sendSriEmail']
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({
        status: 409, error: { error: 'SALE_INVOICE_EMAIL_CONFIRM_RESEND' },
      })));
    component.openEmail(invoice);
    component.sendEmail(invoice);
    expect(component.emailAction()).toBe('retry');
    component.emailTo = 'edited@example.test';
    component.emailMessage = 'Edited text';
    component.sendEmail(invoice);
    expect(component.emailAction()).toBe('confirm');
    expect(service['sendSriEmail']).toHaveBeenCalledTimes(2);
    component.sendEmail(invoice);
    const firstPayload = service['sendSriEmail'].mock.calls[0][2];
    expect(firstPayload).toEqual(expect.objectContaining({ requestId: expect.any(String), confirmResend: false }));
    expect(service['sendSriEmail'].mock.calls[1][2]).toEqual(firstPayload);
    expect(service['sendSriEmail'].mock.calls[2][2]).toEqual({ ...firstPayload, confirmResend: true });
  });

  it('does not send again after an uncertain outcome and opens a new intent only after a definite failure', () => {
    const invoice = detail({ buyerEmail: 'buyer@example.test' });
    service['sendSriEmail']
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 502, error: { error: 'SALE_INVOICE_EMAIL_SEND_FAILED' } })))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'SALE_INVOICE_EMAIL_UNCERTAIN' } })));
    component.openEmail(invoice);
    component.sendEmail(invoice);
    expect(component.emailAction()).toBe('new');
    component.sendEmail(invoice);
    expect(service['sendSriEmail']).toHaveBeenCalledTimes(1);
    component.newEmail();
    expect(service['sendSriEmail']).toHaveBeenCalledTimes(1);
    component.emailTo = 'corrected@example.test';
    component.sendEmail(invoice);
    expect(component.emailAction()).toBe('blocked');
    component.newEmail();
    component.sendEmail(invoice);
    expect(service['sendSriEmail']).toHaveBeenCalledTimes(2);
    expect(service['sendSriEmail'].mock.calls[1][2].requestId).not.toBe(service['sendSriEmail'].mock.calls[0][2].requestId);
    expect(service['sendSriEmail'].mock.calls[1][2].toEmail).toBe('corrected@example.test');
  });

  it('preserves the composite key when invoice and credit note share the same id', () => {
    component.ngOnInit();
    expect(component.documents().map((document) => document.key)).toEqual(['invoice:7', 'credit-note:7']);
  });

  it('translates lazy pagination, page size and server sorting', () => {
    component.onLazyLoad({ first: 30, rows: 30, sortField: 'total', sortOrder: 1 });
    expect(service['getDocuments']).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, pageSize: 30, sortField: 'total', sortOrder: 'asc' })
    );

    component.onLazyLoad({ first: 30, rows: 30, sortField: 'total', sortOrder: 1 });
    expect(service['getDocuments']).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, pageSize: 30 })
    );
  });

  it('applies filters globally from page one and clear restores defaults', () => {
    component.first = 45;
    component.currentPage.set(4);
    component.search = 'clave';
    component.kind = ElectronicDocumentKind.CreditNote;
    component.documentStatus = SaleDocumentStatus.Rejected;
    component.onlyWithSriError = true;
    component.applyFilters();

    expect(service['getDocuments']).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 1,
      search: 'clave',
      kind: ElectronicDocumentKind.CreditNote,
      documentStatus: SaleDocumentStatus.Rejected,
      onlyWithSriError: true,
    }));

    component.clearFilters();
    expect(service['getDocuments']).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 1,
      search: null,
      kind: null,
      documentStatus: null,
      onlyWithSriError: false,
      sortField: 'documentDate',
      sortOrder: 'desc',
    }));
  });

  it('gates fiscal actions by both permission and document state', () => {
    const draft = detail({
      documentStatus: SaleDocumentStatus.Draft,
      hasSriXmlDraft: true,
      hasSriSignedXml: false,
      sriSubmittedAt: null,
      sriReceptionStatus: null,
      sriAuthorizationStatus: null,
    });
    expect(component.canSign(draft)).toBe(false);

    permissions.update((current) => new Set([...current, PERMISSIONS.sriDocumentsSign]));
    expect(component.canSign(draft)).toBe(true);

    const signed = { ...draft, hasSriSignedXml: true };
    expect(component.canSubmit(signed)).toBe(false);
    permissions.update((current) => new Set([...current, PERMISSIONS.sriDocumentsSubmit]));
    expect(component.canSubmit(signed)).toBe(true);
    expect(component.canSubmit(detail())).toBe(false);
  });

  it('keeps the inherited credit-note read policy visible without widening privileges', () => {
    const creditNote = detail({ kind: ElectronicDocumentKind.CreditNote, key: 'credit-note:7' });
    expect(component.canReadArtifacts(creditNote)).toBe(false);
    permissions.update((current) => new Set([...current, PERMISSIONS.posSalesVoid]));
    expect(component.canReadArtifacts(creditNote)).toBe(true);
    expect(component.canReadArtifacts(detail())).toBe(true);
  });

  it('allows a single explicit invoice recovery with a reason and no external reference', () => {
    const uncertain = detail({
      documentStatus: SaleDocumentStatus.Draft, sriSubmittedAt: null, sriReceptionStatus: 'IN_FLIGHT',
      sriAuthorizationStatus: 'PENDIENTE',
    });
    service['getDetail'].mockReturnValue(of(uncertain));
    component.openDetail(uncertain);
    component.openRecovery(uncertain);
    expect(service['getReceptionRecovery']).not.toHaveBeenCalled();
    permissions.update((current) => new Set([...current, PERMISSIONS.sriDocumentsSubmit]));
    component.openRecovery(uncertain);
    expect(component.canSubmit(uncertain)).toBe(false);
    expect(component.recoveryMessage(component.recoveryCode())).toContain('no demuestra');
    component.recoveryReason = '  Recuperar factura ';
    component.confirmRecovery(uncertain);
    expect(service['recoverReception']).not.toHaveBeenCalled();
    component.recoveryAttested = true;
    component.confirmRecovery(uncertain);
    component.confirmRecovery(uncertain);
    expect(service['recoverReception']).toHaveBeenCalledExactlyOnceWith(uncertain.id, {
      reference: null, reason: 'Recuperar factura', confirmsResendDespiteUncertainReception: true,
    });
    expect(component.recoveryCode()).toBe('FISCAL_RECOVERY_RECEIVED');
  });

  it('offers consultation for a legacy 43, but neither consultation nor re-send for a sequence conflict', () => {
    permissions.update((current) => new Set([...current, PERMISSIONS.sriDocumentsSubmit]));
    const returned = detail({ documentStatus: SaleDocumentStatus.Rejected, sriSubmittedAt: null,
      sriReceptionStatus: 'DEVUELTA', sriAuthorizationStatus: null });
    service['getDetail'].mockReturnValue(of(returned));
    component.openDetail(returned);
    service['getReceptionRecovery'].mockReturnValue(of({ code: 'FISCAL_RECOVERY_RECONCILE_KEY' }));
    component.openRecovery(returned);
    expect(component.canCheck(returned)).toBe(true);
    expect(component.canConfirmRecovery(returned)).toBe(false);
    service['getReceptionRecovery'].mockReturnValue(of({ code: 'FISCAL_RECOVERY_SEQUENCE_CONFLICT' }));
    component.openRecovery(returned);
    expect(component.canCheck(returned)).toBe(false);
    expect(component.canConfirmRecovery(returned)).toBe(false);
    expect(component.recoveryMessage(component.recoveryCode())).toContain('Investigue');
  });

  it('dispatches invoice and credit-note detail and actions through the service', () => {
    const invoiceRow = row();
    component.openDetail(invoiceRow);
    expect(service['getDetail']).toHaveBeenCalledWith(ElectronicDocumentKind.Invoice, 7);

    const creditNote = detail({ kind: ElectronicDocumentKind.CreditNote, key: 'credit-note:7' });
    component.prepareSriDraft(creditNote);
    expect(service['prepareSriDraft']).toHaveBeenCalledWith(ElectronicDocumentKind.CreditNote, 7);

    component.openAttempts(creditNote);
    expect(service['getSriSubmissionAttempts']).toHaveBeenCalledWith(ElectronicDocumentKind.CreditNote, 7);
    component.openDeliveries(creditNote);
    expect(service['getSriEmailDeliveries']).toHaveBeenCalledWith(ElectronicDocumentKind.CreditNote, 7);
  });

  it('shows readable backend error codes in fiscal detail', () => {
    service['getDetail'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({
      status: 404,
      error: { error: 'ELECTRONIC_DOCUMENT_NOT_FOUND' },
    })));

    component.openDetail(row());
    expect(component.detailError()).toContain('ELECTRONIC_DOCUMENT_NOT_FOUND');
  });
});
