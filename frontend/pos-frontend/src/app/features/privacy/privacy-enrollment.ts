import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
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
  styleUrls: ['./privacy.scss', './privacy-enrollment-layout.scss'],
  template: `
    <main class="privacy-standalone">
      <header class="enrollment-header">
        <nav class="privacy-actions" aria-label="Accesos">
          <a routerLink="/login">Volver a iniciar sesión</a>
          <a routerLink="/politica-privacidad">Política de privacidad de HF One</a>
        </nav>
        <h1>Matriculación contractual</h1>
      </header>

      @if (nextAction(); as next) {
        <section class="enrollment-card enrollment-next" data-testid="enrollment-next-action" aria-live="polite">
          <p class="privacy-step">{{ next === 'admin' ? 'Administrador inicial · Tarea completada' : 'Representante autorizado · Contraseña personal' }}</p>
          <h2 #flowHeading tabindex="-1">Contraseña guardada correctamente</h2>
          @if (next === 'admin') {
            <p>Tu parte como administrador terminó. Podrás iniciar sesión cuando Plataforma active la empresa.</p>
            <a pButton routerLink="/login">Finalizar y volver al inicio de sesión</a>
          } @else if (next === 'custody') {
            <p>Plataforma debe confirmar contigo la identidad y la entrega de la cuenta. Cuando se confirme, vuelve a Matriculación y elige «Ya tengo contraseña personal y soy representante».</p>
            <a pButton routerLink="/login">Salir de Matriculación</a>
          } @else {
            <p>Como representante autorizado, ahora puedes revisar los documentos del comercio y registrar tus confirmaciones.</p>
            <button pButton type="button" (click)="switchMode()">Revisar documentos</button>
          }
        </section>
      } @else if (staleReview()) {
        <section class="enrollment-card enrollment-next">
          <p class="privacy-step">Representante autorizado · Documentos vigentes</p>
          <h2 #flowHeading tabindex="-1">Vuelve a revisar los documentos</h2>
          <p role="alert">{{ error() }} Las confirmaciones de esta pantalla se desmarcaron.</p>
          <button pButton type="button" data-testid="enrollment-review-current" (click)="reviewCurrent()">Revisar documentos vigentes</button>
        </section>
      } @else if (review(); as data) {
        <section class="enrollment-card" aria-labelledby="enrollment-documents">
          <p class="privacy-step">Representante autorizado · {{ reviewComplete(data) ? 'Tarea completada' : 'Documentos y confirmaciones' }}</p>
          <h2 id="enrollment-documents" #flowHeading tabindex="-1">{{ reviewComplete(data) ? 'Documentos registrados correctamente' : 'Revisa los documentos de tu empresa' }}</h2>
          @if (reviewComplete(data)) {
            <div class="enrollment-feedback" role="status">
              @if (data.firstActivationPending) {
                <p>Tu parte como representante terminó. Plataforma completará la verificación y la activación de la empresa.</p>
              } @else {
                <p>Tu parte como representante terminó. Puedes volver a consultar y descargar estos documentos.</p>
              }
              <a pButton routerLink="/login">Finalizar y salir de Matriculación</a>
            </div>
          } @else {
            <p>Abre cada documento para leerlo. Las confirmaciones que corresponden a tu cuenta están debajo.</p>
          }

          <div class="enrollment-documents">
            <h3>{{ data.companyName }}</h3>
            <p>RUC {{ data.companyRuc }} · Versión {{ data.document.version }} · Vigente desde {{ data.document.publishedAt | date:'dd/MM/yyyy HH:mm' }}</p>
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
          </div>

          @if (!reviewComplete(data)) {
            <form (ngSubmit)="confirm(data)">
              <fieldset [disabled]="busy()">
                <legend>Registra tus confirmaciones</legend>
                @if (!data.ownOperation) {
                  @if (!data.dpaRequired) { <p>El acuerdo de tratamiento no aplica a esta matrícula.</p> }
                  @if (data.contractRecorded) { <p>Aceptación contractual registrada.</p> }
                  @else { <label class="privacy-check"><input type="checkbox" name="contract" [(ngModel)]="contract" />
                    Acepto los términos{{ data.dpaRequired ? ' y el acuerdo de tratamiento' : '' }}.</label> }
                } @else { <p>Operación propia verificada: no se registra un contrato consigo mismo.</p> }
                @if (data.policyReceived) { <p>Recepción de la política registrada.</p> }
                @else { <label class="privacy-check"><input type="checkbox" name="policy" [(ngModel)]="policy" />
                  Recibí la política de privacidad. Esto deja constancia de que la recibí y no constituye consentimiento.</label> }
                @if (status()) { <p role="status" class="enrollment-feedback">{{ status() }}</p> }
                <div class="enrollment-secret">
                  <label for="enrollment-confirm">Confirma con tu contraseña personal</label>
                  <p-password inputId="enrollment-confirm" name="confirmationPassword" [(ngModel)]="confirmationPassword"
                    [feedback]="false" [toggleMask]="true" autocomplete="current-password" />
                </div>
                @if (error()) { <p role="alert" class="enrollment-feedback privacy-error">{{ error() }}</p> }
                <button pButton type="submit" [disabled]="busy() || !confirmationPassword || (!contract && !policy)">Registrar confirmaciones</button>
              </fieldset>
            </form>
          }
        </section>
      } @else {
        <section class="enrollment-card enrollment-next">
          <p class="privacy-step">{{ handoff ? 'Administrador inicial o representante · Acceso personal' : 'Representante autorizado · Acceso a documentos' }}</p>
          <h2 #flowHeading tabindex="-1">{{ handoff ? 'Crea tu contraseña personal' : 'Revisa los documentos como representante' }}</h2>
          <p>{{ handoff ? 'Usa el usuario y la contraseña provisional que Plataforma te entregó para tu cuenta.' : 'Ingresa con tu cuenta de representante y la contraseña personal que ya creaste.' }}</p>
          <form (ngSubmit)="submit()">
            <fieldset [disabled]="busy()" class="enrollment-fields">
              <label>Usuario<input pInputText name="username" [(ngModel)]="username" required maxlength="100" autocomplete="username" /></label>
              <div class="enrollment-secret">
                <label for="enrollment-password">{{ handoff ? 'Contraseña provisional entregada para esta cuenta' : 'Tu contraseña personal' }}</label>
                <p-password inputId="enrollment-password" name="password" [(ngModel)]="password" required
                  [feedback]="false" [toggleMask]="true" autocomplete="current-password" />
              </div>
              @if (handoff) {
                <div class="enrollment-secret">
                  <label for="enrollment-new">Nueva contraseña</label>
                  <small>Usa de 12 a 256 caracteres y una contraseña distinta de la provisional.</small>
                  <p-password inputId="enrollment-new" name="newPassword" [(ngModel)]="newPassword" required
                    [feedback]="false" [toggleMask]="true" [maxlength]="256" autocomplete="new-password" />
                </div>
                <div class="enrollment-secret">
                  <label for="enrollment-repeat">Repite la nueva contraseña</label>
                  <p-password inputId="enrollment-repeat" name="newPasswordConfirmation" [(ngModel)]="newPasswordConfirmation"
                    required [feedback]="false" [toggleMask]="true" [maxlength]="256" autocomplete="new-password" />
                </div>
                @if (newPasswordConfirmation && newPassword !== newPasswordConfirmation) {
                  <p class="privacy-error" role="status">Las contraseñas no coinciden.</p>
                }
              }
              @if (error()) { <p role="alert" class="enrollment-feedback privacy-error">{{ error() }}</p> }
              <button pButton type="submit" [disabled]="busy() || !username || !password || (handoff && !newPasswordValid)">
                {{ handoff ? 'Guardar mi contraseña' : 'Revisar documentos' }}
              </button>
            </fieldset>
          </form>
        </section>
        <section class="enrollment-card enrollment-alternate" aria-labelledby="enrollment-alternate">
          <h2 id="enrollment-alternate">{{ handoff ? '¿Ya tienes contraseña personal?' : '¿Aún tienes contraseña provisional?' }}</h2>
          <p>{{ handoff ? 'Si eres representante autorizado, puedes ir directamente a los documentos. Si solo administras, espera a que Plataforma active la empresa para iniciar sesión.' : 'Usa primero tu acceso provisional para crear una contraseña personal.' }}</p>
          <button pButton outlined type="button" (click)="switchMode()" [disabled]="busy()">
            {{ handoff ? 'Ya tengo contraseña personal y soy representante' : 'Volver a crear mi contraseña' }}
          </button>
        </section>
      }
    </main>
  `,
})
export class PrivacyEnrollment {
  private readonly api = inject(PrivacyApi);
  private readonly destroy = inject(DestroyRef);
  readonly review = signal<EnrollmentReview | null>(null);
  private readonly flowHeading = viewChild<ElementRef<HTMLHeadingElement>>('flowHeading');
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

  reviewComplete(data: EnrollmentReview): boolean {
    return data.policyReceived && (data.ownOperation || data.contractRecorded);
  }

  switchMode() {
    this.handoff = this.nextAction() ? false : !this.handoff;
    this.nextAction.set(null);
    this.review.set(null);
    this.password = this.newPassword = this.newPasswordConfirmation = this.confirmationPassword = '';
    this.status.set('');
    this.error.set('');
    this.focusFlow();
  }
  reviewCurrent() {
    this.staleReview.set(false);
    this.handoff = false;
    this.username = this.reviewedUsername;
    this.error.set('');
    this.focusFlow();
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
        this.focusFlow();
      });
    } else {
      this.run(this.api.review(username, this.password), result => {
        this.reviewedUsername = username;
        this.review.set(result);
        this.focusFlow();
      });
    }
    this.password = this.newPassword = this.newPasswordConfirmation = '';
  }
  confirm(review: EnrollmentReview) {
    if (this.busy() || this.staleReview() || this.review() !== review || !this.confirmationPassword || (!this.contract && !this.policy)) return;
    const { contract, policy } = this;
    this.run(this.api.confirm(this.reviewedUsername, this.confirmationPassword, review, contract, policy), () => {
      const updated = { ...review, contractRecorded: review.contractRecorded || contract,
        policyReceived: review.policyReceived || policy };
      this.review.set(updated);
      this.contract = this.policy = false;
      if (this.reviewComplete(updated)) this.focusFlow();
      else this.status.set(contract ? 'Aceptación contractual registrada. Falta confirmar la recepción de la política.'
        : 'Recepción de la política registrada. Falta la aceptación contractual.');
    }, error => {
      if (privacyErrorCode(error) !== 'PRIVACY_REVIEW_STALE') return;
      this.review.set(null);
      this.contract = this.policy = false;
      this.staleReview.set(true);
      this.focusFlow();
    });
    this.confirmationPassword = '';
  }
  private focusFlow() {
    globalThis.requestAnimationFrame?.(() => this.flowHeading()?.nativeElement.focus());
  }
  private run<T>(request: Observable<T>, success: (data: T) => void, fail?: (error: unknown) => void) {
    this.busy.set(true); this.error.set(''); this.status.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next: success, error: (error: unknown) => { fail?.(error); this.error.set(privacyError(error)); } });
  }
}
