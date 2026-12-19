import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize, Observable } from 'rxjs';
import { EnrollmentReview, PrivacyApi } from './privacy-api';
import { privacyError } from './privacy-errors';
import { downloadLegal, legalSections } from './legal-documents';

@Component({
  standalone: true, imports: [DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule],
  styleUrl: './privacy.scss',
  template: `
    <main class="privacy-standalone">
      <nav class="privacy-actions" aria-label="Accesos">
        <a routerLink="/login">Volver a iniciar sesión</a>
        <a routerLink="/politica-privacidad">Política de privacidad de HF One</a>
      </nav>
      <h1>Matriculación contractual</h1>
      <p class="privacy-step">2 de 3 · Contraseña y documentos</p>
      <form (ngSubmit)="submit()">
        <fieldset [disabled]="busy()">
          <legend>{{ handoff ? 'Establecer contraseña propia' : 'Revisar documentos como representante' }}</legend>
          <label>Usuario<input pInputText name="username" [(ngModel)]="username" required maxlength="100" autocomplete="username" /></label>
          <label>{{ handoff ? 'Contraseña provisional o vigente' : 'Tu contraseña' }}
            <input pInputText name="password" [(ngModel)]="password" required type="password" autocomplete="current-password" /></label>
          @if (handoff) {
            <label>Nueva contraseña<input pInputText name="newPassword" [(ngModel)]="newPassword" required
              type="password" minlength="12" maxlength="256" autocomplete="new-password" aria-describedby="enrollment-password-rules" /></label>
            <small id="enrollment-password-rules">Usa de 12 a 256 caracteres y una contraseña distinta de la provisional.</small>
            <label>Repite la nueva contraseña<input pInputText name="newPasswordConfirmation" [(ngModel)]="newPasswordConfirmation"
              required type="password" maxlength="256" autocomplete="new-password" /></label>
            @if (newPasswordConfirmation && newPassword !== newPasswordConfirmation) {
              <p class="privacy-error" role="status">Las contraseñas no coinciden.</p>
            }
          }
          <div class="privacy-actions">
            <button pButton type="submit" [disabled]="busy() || !username || !password || (handoff && !newPasswordValid)">
              {{ handoff ? 'Guardar mi contraseña' : 'Revisar documentos' }}
            </button>
            <button pButton outlined type="button" (click)="switchMode()">
              {{ handoff ? 'Ya tengo mi contraseña' : 'Establecer contraseña propia' }}
            </button>
          </div>
        </fieldset>
      </form>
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
          <label>Confirma con tu contraseña
            <input pInputText name="confirmationPassword" [(ngModel)]="confirmationPassword" type="password" autocomplete="current-password" />
          </label>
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
    this.handoff = !this.handoff;
    this.review.set(null);
    this.password = this.newPassword = this.newPasswordConfirmation = this.confirmationPassword = '';
    this.status.set('');
    this.error.set('');
  }
  submit() {
    if (this.busy() || !this.username.trim() || !this.password || (this.handoff && !this.newPasswordValid)) return;
    const username = this.username.trim();
    this.review.set(null);
    this.contract = this.policy = false;
    this.confirmationPassword = '';
    if (this.handoff) {
      this.run(this.api.handoff(username, this.password, this.newPassword, this.newPasswordConfirmation), () => {
        this.handoff = false;
        this.status.set('Contraseña guardada. Si eres el representante, revisa los documentos con tu nueva contraseña. Si solo administras el comercio, espera la activación.');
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
    const { contract, policy } = this;
    this.run(this.api.confirm(this.reviewedUsername, this.confirmationPassword, review, contract, policy), () => {
      this.review.set({ ...review, contractRecorded: review.contractRecorded || contract,
        policyReceived: review.policyReceived || policy });
      this.contract = this.policy = false;
      this.status.set('Confirmaciones registradas.');
    });
    this.confirmationPassword = '';
  }
  private run<T>(request: Observable<T>, success: (data: T) => void) {
    this.busy.set(true); this.error.set(''); this.status.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next: success, error: (error: unknown) => this.error.set(privacyError(error)) });
  }
}
