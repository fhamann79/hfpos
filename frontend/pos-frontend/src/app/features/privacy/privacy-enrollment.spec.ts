import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { vi } from 'vitest';
import { EnrollmentReview, PrivacyApi } from './privacy-api';
import { PrivacyEnrollment } from './privacy-enrollment';

describe('limited privacy enrollment', () => {
  const review: EnrollmentReview = {
    representationId: 7, ownOperation: false, firstActivationPending: true,
    contractRecorded: false, policyReceived: false,
    companyName: 'Synthetic shop', companyRuc: '9000000193001', dpaRequired: true,
    document: { id: 10, version: 'synthetic-v1', terms: 'Terms', processingAgreement: 'Agreement',
      policy: 'Policy', publishedAt: '2026-12-18T00:00:00Z' },
  };

  let component: PrivacyEnrollment;
  let api: { handoff: ReturnType<typeof vi.fn>; review: ReturnType<typeof vi.fn>; confirm: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    api = { handoff: vi.fn(() => of({ reviewDocuments: false, waitForCustody: false })), review: vi.fn(() => of(review)), confirm: vi.fn(() => of(undefined)) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PrivacyApi, useValue: api }] });
    component = TestBed.runInInjectionContext(() => new PrivacyEnrollment());
  });

  it('clears both initial and new passwords after the restricted custody call', () => {
    expect(component.handoff).toBe(true);
    component.username = 'synthetic-193';
    component.password = 'synthetic-provisional';
    component.newPassword = 'synthetic-secret-chosen-by-representative';
    component.newPasswordConfirmation = 'does-not-match';
    component.submit();
    expect(api.handoff).not.toHaveBeenCalled();
    component.newPasswordConfirmation = component.newPassword;
    component.submit();
    expect(api.handoff).toHaveBeenCalledWith('synthetic-193', 'synthetic-provisional',
      'synthetic-secret-chosen-by-representative', 'synthetic-secret-chosen-by-representative');
    expect(component.password).toBe('');
    expect(component.newPassword).toBe('');
    expect(component.review()).toBeNull();
    expect(component.nextAction()).toBe('admin');
    expect(api.review).not.toHaveBeenCalled();
    expect(api.confirm).not.toHaveBeenCalled();
  });

  it('routes the representative to custody and then to review without retaining passwords', () => {
    api.handoff.mockReturnValue(of({ reviewDocuments: true, waitForCustody: true }));
    component.username = 'synthetic-representative';
    component.password = 'synthetic-provisional';
    component.newPassword = component.newPasswordConfirmation = 'synthetic-personal';
    component.submit();
    expect(component.nextAction()).toBe('custody');
    expect(component.password).toBe('');
    component.switchMode();
    expect(component.handoff).toBe(false);
    expect(api.review).not.toHaveBeenCalled();
  });

  it('binds confirmation to the reviewed actor and never treats policy receipt as contract acceptance', () => {
    component.switchMode();
    component.username = 'synthetic-193';
    component.password = 'synthetic-owned-password';
    component.submit();
    expect(component.password).toBe('');
    expect(component.contract).toBe(false);
    expect(component.policy).toBe(false);
    component.username = 'another-user';
    component.policy = true;
    component.confirmationPassword = 'synthetic-owned-password';
    component.confirm(review);
    expect(api.confirm).toHaveBeenCalledWith('synthetic-193', 'synthetic-owned-password', review, false, true);
    expect(component.confirmationPassword).toBe('');
    expect(component.review()?.policyReceived).toBe(true);
    expect(component.review()?.contractRecorded).toBe(false);
  });

  it('does not show a confirmation or retain a password when custody is required', () => {
    component.switchMode();
    api.review.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: {
      error: 'PRIVACY_CUSTODY_VERIFICATION_REQUIRED',
    } })));
    component.username = 'synthetic-193';
    component.password = 'synthetic-provisional';
    component.submit();
    expect(component.password).toBe('');
    expect(component.review()).toBeNull();
    expect(component.error()).toContain('confirmar la entrega');
  });

  it('ends the representative task only when the required confirmations are registered', () => {
    const fixture = TestBed.createComponent(PrivacyEnrollment);
    const actor = fixture.componentInstance;
    actor.switchMode();
    actor.username = 'synthetic-representative';
    actor.password = 'synthetic-personal';
    actor.submit();
    actor.policy = true;
    actor.confirmationPassword = 'synthetic-personal';
    actor.confirm(review);
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('Falta la aceptación contractual.');
    expect(view.textContent).not.toContain('Finalizar y salir de Matriculación');

    actor.contract = true;
    actor.confirmationPassword = 'synthetic-personal';
    actor.confirm(actor.review()!);
    fixture.detectChanges();
    expect(view.textContent).toContain('Documentos registrados correctamente');
    expect(view.textContent).toContain('Finalizar y salir de Matriculación');
    expect(view.querySelector('#enrollment-confirm')).toBeNull();
    expect(view.textContent).toContain('Descargar');
  });

  it('drops stale checks and returns the same actor directly to document review', () => {
    component.switchMode();
    component.username = 'synthetic-representative';
    component.password = 'synthetic-owned-password';
    component.submit();
    component.contract = component.policy = true;
    component.confirmationPassword = 'synthetic-owned-password';
    api.confirm.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: {
      error: 'PRIVACY_REVIEW_STALE',
    } })));
    component.confirm(review);
    expect(component.staleReview()).toBe(true);
    expect(component.review()).toBeNull();
    expect([component.contract, component.policy, component.confirmationPassword]).toEqual([false, false, '']);
    component.confirm(review);
    expect(api.confirm).toHaveBeenCalledTimes(1);
    component.reviewCurrent();
    expect(component.handoff).toBe(false);
    expect(component.username).toBe('synthetic-representative');
    expect(component.password).toBe('');
    component.password = 'synthetic-owned-password';
    component.submit();
    expect(api.review).toHaveBeenCalledTimes(2);
    expect(api.handoff).not.toHaveBeenCalled();
  });
});
