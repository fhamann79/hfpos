import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { finalize, Observable } from 'rxjs';
import { EnrollmentReview, PrivacyApi } from './privacy-api';
import { privacyError, privacyErrorCode } from './privacy-errors';
import { downloadLegal, legalSections } from './legal-documents';

@Component({
  standalone: true, imports: [DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule, PasswordModule],
  styleUrl: './privacy.scss',
  template: `
    <main class="privacy-standalone">
      <nav class="privacy-actions" aria-label="Accesos">
        <a routerLink="/login">Volver a iniciar sesión</a>
        <a routerLink="/politica-privacidad">Política de privacidad de HF One</a>
      </nav>
      <h1>Matriculación contractual</h1>
      <p class="privacy-step">{{ handoff ? '2 de 3 · Crea tu contraseña' : '2 de 3 · Documentos del representante' }}</p>
      @if (nextAction(); as next) {
        <section class="privacy-result" data-testid="enrollment-next-action" aria-live="polite">
          <h2>Contraseña guardada</h2>
          @if (next === 'admin') {
            <p>Tu parte como administrador terminó. No te corresponde firmar. Podrás iniciar sesión cuando Plataforma active la empresa.</p>
            <a routerLink="/login">Volver al inicio de sesión</a>
          } @else {
            @if (next === 'custody') {
              <p>Plataforma debe confirmar contigo la entrega de la cuenta. Cuando se confirme la entrega, vuelve a Matriculación y elige «Soy representante y ya tengo contraseña propia».</p>
            } @else {
              <p>Ya puedes revisar los documentos como representante.</p>
              <button pButton type="button" (click)="switchMode()">Revisar documentos</button>
            }
          }
        </section>
      } @else if (staleReview()) {
        <button pButton type="button" data-testid="enrollment-review-current" (click)="reviewCurrent()">Revisar documentos vigentes</button>
      } @else if (!review()) {
      <form (ngSubmit)="submit()">
        <fieldset [disabled]="busy()">
          <legend>{{ handoff ? 'Establecer contraseña propia' : 'Revisar documentos como representante' }}</legend>
          <label>Usuario<input pInputText name="username" [(ngModel)]="username" required maxlength="100" autocomplete="username" /></label>
          <label for="enrollment-password">{{ handoff ? 'Contraseña provisional entregada para esta cuenta' : 'Tu contraseña personal' }}</label>
          <p-password inputId="enrollment-password" name="password" [(ngModel)]="password" required
            [feedback]="false" [toggleMask]="true" autocomplete="current-password" />
          @if (handoff) {
            <label for="enrollment-new">Nueva contraseña</label>
            <small id="enrollment-password-rules">Usa de 12 a 256 caracteres y una contraseña distinta de la provisional.</small>
            <p-password inputId="enrollment-new" name="newPassword" [(ngModel)]="newPassword" required
              [feedback]="false" [toggleMask]="true" [maxlength]="256" autocomplete="new-password" />
            <label for="enrollment-repeat">Repite la nueva contraseña</label>
            <p-password inputId="enrollment-repeat" name="newPasswordConfirmation" [(ngModel)]="newPasswordConfirmation"
              required [feedback]="false" [toggleMask]="true" [maxlength]="256" autocomplete="new-password" />
            @if (newPasswordConfirmation && newPassword !== newPasswordConfirmation) {
              <p class="privacy-error" role="status">Las contraseñas no coinciden.</p>
            }
          }
          <div class="privacy-actions">
            <button pButton type="submit" [disabled]="busy() || !username || !password || (handoff && !newPasswordValid)">
              {{ handoff ? 'Guardar mi contraseña' : 'Revisar documentos' }}
            </button>
            <button pButton outlined type="button" (click)="switchMode()">
              {{ handoff ? 'Soy representante y ya tengo contraseña propia' : 'Volver a crear mi contraseña' }}
            </button>
          </div>
        </fieldset>
      </form>
      }
      @if (error()) { <p role="alert" class="privacy-error">{{ error() }}</p> }
      @if (status()) { <p role="status">{{ status() }}</p> }
      @if (review(); as data) {
        <h2>{{ data.companyName }}</h2>
        <p>RUC {{ data.companyRuc }} · Versión {{ data.document.version }} · Vigente desde {{ data.document.publishedAt | date:'dd/MM/yyyy HH:mm' }}</p>
        @if (data.firstActivationPending) { <p><strong>Requisito de primera activación</strong></p> }
        @for (section of sections; track section.id) {
          @if (data.document[section.id]; as text) {
            <details class="privacy-legal-section">
              <summary>{{ section.title }}</summary>
              <div class="privacy-document">{{ text }}</div>
              <button pButton outlined type="button" (click)="download(data.document, section.id)">
                <i class="pi pi-download" aria-hidden="true"></i> Descargar {{ section.title }}
              </button>
            </details>
          }
        }
        @if (!data.ownOperation) {
          @if (!data.dpaRequired) { <p>El acuerdo de tratamiento no aplica a esta matrícula.</p> }
          @if (data.contractRecorded) { <p>Aceptación contractual registrada.</p> }
          @else { <label class="privacy-check"><input type="checkbox" [(ngModel)]="contract" [disabled]="busy()" />
            Acepto los términos{{ data.dpaRequired ? ' y el acuerdo de tratamiento' : '' }}.</label> }
        } @else { <p>Operación propia verificada: no se registra un contrato consigo mismo.</p> }
        @if (data.policyReceived) { <p>Recepción registrada.</p> }
        @else { <label class="privacy-check"><input type="checkbox" [(ngModel)]="policy" [disabled]="busy()" /> Recibí la política de privacidad. No es consentimiento.</label> }
        @if (!data.policyReceived || (!data.ownOperation && !data.contractRecorded)) {
          <label for="enrollment-confirm">Confirma con tu contraseña personal</label>
          <p-password inputId="enrollment-confirm" name="confirmationPassword" [(ngModel)]="confirmationPassword"
            [feedback]="false" [toggleMask]="true" autocomplete="current-password" />
          <button pButton type="button" (click)="confirm(data)" [disabled]="busy() || !confirmationPassword || (!contract && !policy)">Registrar confirmaciones</button>
        } @else if (data.firstActivationPending) {
          <p role="status">Documentos completados. Ahora Plataforma verifica la entrega y activa la empresa.</p>
        }
      }
    </main>
  `,
})
export class PrivacyEnrollment {
  private readonly api = inject(PrivacyApi);
  private readonly destroy = inject(DestroyRef);
  readonly review = signal<EnrollmentReview | null>(null);
  readonly status = signal('');
  readonly error = signal('');
  readonly busy = signal(false);
  readonly staleReview = signal(false);
  readonly nextAction = signal<'admin' | 'custody' | 'documents' | null>(null);
  handoff = true;
  readonly sections = legalSections;
  readonly download = downloadLegal;
  username = '';
  password = '';
  newPassword = '';
  newPasswordConfirmation = '';
  confirmationPassword = '';
  private reviewedUsername = '';
  contract = false;
  policy = false;
  get newPasswordValid() {
    return this.newPassword.length >= 12 && this.newPassword.length <= 256 && /\S/.test(this.newPassword)
      && this.newPassword !== this.password && this.newPassword === this.newPasswordConfirmation;
  }

  switchMode() {
    this.handoff = this.nextAction() ? false : !this.handoff;
    this.nextAction.set(null);
    this.review.set(null);
    this.password = this.newPassword = this.newPasswordConfirmation = this.confirmationPassword = '';
    this.status.set('');
    this.error.set('');
  }
  reviewCurrent() {
    this.staleReview.set(false);
    this.handoff = false;
    this.username = this.reviewedUsername;
    this.error.set('');
  }
  submit() {
    if (this.busy() || this.staleReview() || !this.username.trim() || !this.password || (this.handoff && !this.newPasswordValid)) return;
    const username = this.username.trim();
    this.review.set(null);
    this.contract = this.policy = false;
    this.confirmationPassword = '';
    if (this.handoff) {
      this.run(this.api.handoff(username, this.password, this.newPassword, this.newPasswordConfirmation), result => {
        this.nextAction.set(!result.reviewDocuments ? 'admin' : result.waitForCustody ? 'custody' : 'documents');
      });
    } else {
      this.run(this.api.review(username, this.password), result => {
        this.reviewedUsername = username;
        this.review.set(result);
      });
    }
    this.password = this.newPassword = this.newPasswordConfirmation = '';
  }
  confirm(review: EnrollmentReview) {
    if (this.busy() || this.staleReview() || this.review() !== review || !this.confirmationPassword) return;
    const { contract, policy } = this;
    this.run(this.api.confirm(this.reviewedUsername, this.confirmationPassword, review, contract, policy), () => {
      this.review.set({ ...review, contractRecorded: review.contractRecorded || contract,
        policyReceived: review.policyReceived || policy });
      this.contract = this.policy = false;
      this.status.set('Confirmaciones registradas.');
    }, error => {
      if (privacyErrorCode(error) !== 'PRIVACY_REVIEW_STALE') return;
      this.review.set(null);
      this.contract = this.policy = false;
      this.staleReview.set(true);
    });
    this.confirmationPassword = '';
  }
  private run<T>(request: Observable<T>, success: (data: T) => void, fail?: (error: unknown) => void) {
    this.busy.set(true); this.error.set(''); this.status.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next: success, error: (error: unknown) => { fail?.(error); this.error.set(privacyError(error)); } });
  }
}
