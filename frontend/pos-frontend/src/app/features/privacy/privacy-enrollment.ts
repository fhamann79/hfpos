import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize, Observable } from 'rxjs';
import { EnrollmentReview, PrivacyApi } from './privacy-api';
import { privacyError } from './privacy-errors';

@Component({
  standalone: true, imports: [FormsModule, RouterLink, ButtonModule, InputTextModule],
  styleUrl: './privacy.scss',
  template: `
    <main class="privacy-standalone">
      <a routerLink="/login">Volver a iniciar sesión</a>
      <a routerLink="/politica-privacidad">Política de privacidad de HF One</a>
      <h1>Matriculación contractual</h1>
      <form (ngSubmit)="submit()">
        <fieldset [disabled]="busy()">
          <legend>{{ handoff ? 'Establecer contraseña propia' : 'Revisión del representante' }}</legend>
          <label>Usuario<input pInputText name="username" [(ngModel)]="username" required maxlength="100" autocomplete="username" /></label>
          <label>{{ handoff ? 'Contraseña inicial o vigente' : 'Contraseña bajo tu custodia' }}
            <input pInputText name="password" [(ngModel)]="password" required type="password" autocomplete="current-password" /></label>
          @if (handoff) {
            <label>Nueva contraseña<input pInputText name="newPassword" [(ngModel)]="newPassword" required
              type="password" minlength="12" maxlength="256" autocomplete="new-password" /></label>
          }
          <button pButton type="submit" [disabled]="busy() || !username || !password || (handoff && !newPassword)">
            {{ handoff ? 'Cambiar contraseña' : 'Revisar documentos' }}
          </button>
          <button pButton type="button" severity="secondary" (click)="switchMode()">
            {{ handoff ? 'Ya tengo mi contraseña' : 'Establecer contraseña propia' }}
          </button>
        </fieldset>
      </form>
      @if (error()) { <p role="alert" class="privacy-error">{{ error() }}</p> }
      @if (status()) { <p role="status">{{ status() }}</p> }
      @if (review(); as data) {
        <h2>Documentos · {{ data.document.version }}</h2>
        @if (data.firstActivationPending) { <p><strong>Requisito de primera activación</strong></p> }
        @if (!data.ownOperation) {
          <h3>Términos del servicio</h3><div class="privacy-document">{{ data.document.terms }}</div>
          <h3>Acuerdo de tratamiento de datos</h3><div class="privacy-document">{{ data.document.processingAgreement }}</div>
          @if (data.contractRecorded) { <p>Aceptación contractual registrada.</p> }
          @else { <label class="privacy-check"><input type="checkbox" [(ngModel)]="contract" [disabled]="busy()" /> Acepto los términos y el acuerdo de tratamiento.</label> }
        } @else { <p>Operación propia verificada: no se registra un contrato consigo mismo.</p> }
        <h3>Política de privacidad de HF One</h3><div class="privacy-document">{{ data.document.policy }}</div>
        @if (data.policyReceived) { <p>Recepción registrada.</p> }
        @else { <label class="privacy-check"><input type="checkbox" [(ngModel)]="policy" [disabled]="busy()" /> Recibí la política de privacidad. No es consentimiento.</label> }
        @if (!data.policyReceived || (!data.ownOperation && !data.contractRecorded)) {
          <label>Confirma con tu contraseña
            <input pInputText name="confirmationPassword" [(ngModel)]="confirmationPassword" type="password" autocomplete="current-password" />
          </label>
          <button pButton type="button" (click)="confirm(data)" [disabled]="busy() || !confirmationPassword || (!contract && !policy)">Registrar confirmaciones</button>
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
  handoff = false;
  username = '';
  password = '';
  newPassword = '';
  confirmationPassword = '';
  private reviewedUsername = '';
  contract = false;
  policy = false;

  switchMode() {
    this.handoff = !this.handoff;
    this.review.set(null);
    this.password = this.newPassword = this.confirmationPassword = '';
    this.status.set('');
    this.error.set('');
  }
  submit() {
    const username = this.username.trim();
    this.review.set(null);
    this.contract = this.policy = false;
    this.confirmationPassword = '';
    if (this.handoff) {
      this.run(this.api.handoff(username, this.password, this.newPassword), () => {
        this.handoff = false;
        this.status.set('Contraseña actualizada. Plataforma debe verificar la entrega antes de habilitar la revisión.');
      });
    } else {
      this.run(this.api.review(username, this.password), result => {
        this.reviewedUsername = username;
        this.review.set(result);
      });
    }
    this.password = this.newPassword = '';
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
