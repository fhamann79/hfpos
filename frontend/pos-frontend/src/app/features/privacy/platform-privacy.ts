import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize, Observable, switchMap } from 'rxjs';
import { LegalPublication, PrivacyApi, PrivacyPlatformStatus } from './privacy-api';
import { privacyError } from './privacy-errors';

@Component({
  standalone: true, imports: [DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule],
  styleUrl: './privacy.scss',
  template: `
    <main class="privacy-standalone">
      <a routerLink="/platform/tenants">Volver a empresas</a>
      @if (companyId) {
        <h1>Representación y regularización</h1>
        @if (data(); as state) {
          @if (state.firstActivationPending) {
            <p>{{ state.readyForActivation ? 'Requisitos para primera activación registrados.' : 'Primera activación pendiente de requisitos.' }}</p>
          } @else {
            @if (state.communicatedAt; as communicated) { <p>Regularización comunicada: {{ communicated | date:'dd/MM/yyyy' }}</p> }
            @else { <button pButton type="button" (click)="communicate()" [disabled]="busy()">Registrar comunicación de regularización</button> }
          }
          @if (state.representation; as representative) {
            <fieldset [disabled]="busy()">
              <legend>Representante vigente · {{ representative.username }}</legend>
              <p>Referencia de facultad: {{ representative.reference }}</p>
              <p>{{ representative.ownOperation ? 'Operación propia verificada' : 'Comercio tercero' }} ·
                {{ representative.custodyVerified ? 'Custodia verificada' : representative.handoffComplete ? 'Entrega pendiente de verificar' : 'Pendiente de establecer contraseña propia' }}</p>
              @if (representative.handoffComplete && !representative.custodyVerified) {
                <label>Referencia de control de entrega<input pInputText [(ngModel)]="custodyRef" maxlength="240" /></label>
                <label class="privacy-check"><input type="checkbox" [(ngModel)]="custodyVerified" />
                  Verifiqué fuera de banda la identidad y que la contraseña pertenece solo al representante.
                </label>
                <button pButton type="button" (click)="custody(representative.id)" [disabled]="!custodyVerified || !custodyRef.trim()">Registrar custodia</button>
              }
              <label class="privacy-check"><input type="checkbox" [(ngModel)]="revokeConfirmed" /> Confirmo la revocación de esta facultad.</label>
              <button pButton severity="danger" type="button" (click)="revoke(representative.id)" [disabled]="!revokeConfirmed">Revocar facultad</button>
            </fieldset>
            @if (state.firstActivationPending) {
              <details>
                <summary>Reemitir contraseña provisional</summary>
                <fieldset [disabled]="busy()">
                  <legend>Recuperación de primera matrícula</legend>
                  <label>Referencia de verificación de identidad y facultad
                    <input pInputText [(ngModel)]="reissueRef" maxlength="240" />
                  </label>
                  <label>Nueva contraseña provisional
                    <input pInputText [(ngModel)]="provisionalPassword" type="password" autocomplete="new-password" minlength="12" maxlength="256" />
                  </label>
                  <label class="privacy-check"><input type="checkbox" [(ngModel)]="reissueVerified" />
                    Verifiqué la identidad y facultad del representante por un canal seguro.
                  </label>
                  <button pButton type="button" (click)="reissue(representative.id)" [disabled]="!reissueVerified
                    || !reissueRef.trim() || provisionalPassword.length < 12">Reemitir contraseña</button>
                </fieldset>
              </details>
            }
          }
          <fieldset [disabled]="busy()">
            <legend>Designación del representante</legend>
            <form class="privacy-actions" (ngSubmit)="reload()">
              <label>Buscar usuario<input pInputText name="search" [(ngModel)]="search" maxlength="100" /></label>
              <button pButton type="submit" severity="secondary">Buscar</button>
            </form>
            <label>Usuario<select [(ngModel)]="userId">
              <option [ngValue]="null">Seleccionar</option>
              @for (candidate of state.candidates; track candidate.id) { <option [ngValue]="candidate.id">{{ candidate.username }}</option> }
            </select></label>
            <label>Referencia del respaldo de la facultad<input pInputText [(ngModel)]="reference" maxlength="240" /></label>
            <label>Régimen contractual<select [(ngModel)]="ownOperation">
              <option [ngValue]="false">Comercio tercero</option>
              <option [ngValue]="true">Operación propia con identidad verificada</option>
            </select></label>
            <label class="privacy-check"><input type="checkbox" [(ngModel)]="verified" /> Verifiqué la facultad y la identidad aplicable.</label>
            <button pButton type="button" (click)="designate(state.representation?.id ?? null)"
              [disabled]="!verified || !userId || !reference.trim()">Guardar designación</button>
          </fieldset>
        } @else if (!error()) { <p>Cargando empresa…</p> }
      } @else {
        <h1>Documentos de HF One</h1>
        <form (ngSubmit)="publish()">
          <fieldset [disabled]="busy()">
            <legend>Publicar versión aprobada</legend>
            <label>Versión<input pInputText name="version" [(ngModel)]="legal.version" required maxlength="40" /></label>
            <label>Referencia de aprobación jurídica<input pInputText name="approval" [(ngModel)]="legal.approvalReference" required maxlength="240" /></label>
            <label>Términos SaaS<textarea name="terms" [(ngModel)]="legal.terms" required maxlength="40000"></textarea></label>
            <label>Acuerdo de tratamiento<textarea name="dpa" [(ngModel)]="legal.processingAgreement" required maxlength="40000"></textarea></label>
            <label>Política de privacidad<textarea name="policy" [(ngModel)]="legal.policy" required maxlength="40000"></textarea></label>
            <label class="privacy-check"><input type="checkbox" name="confirmed" [(ngModel)]="legal.confirmed" />
              Confirmo que estos textos exactos cuentan con aprobación jurídica.</label>
            <button pButton type="submit" [disabled]="!legal.confirmed || !legal.version || !legal.approvalReference
              || !legal.terms || !legal.processingAgreement || !legal.policy">Publicar versión</button>
          </fieldset>
        </form>
      }
      @if (error()) { <p role="alert" class="privacy-error">{{ error() }}</p> }
      @if (notice()) { <p role="status">{{ notice() }}</p> }
    </main>
  `,
})
export class PlatformPrivacy implements OnInit {
  private readonly api = inject(PrivacyApi);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  readonly companyId = Number(this.route.snapshot.paramMap.get('id'));
  readonly data = signal<PrivacyPlatformStatus | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  search = '';
  userId: number | null = null;
  reference = '';
  verified = false;
  ownOperation = false;
  custodyRef = '';
  custodyVerified = false;
  revokeConfirmed = false;
  reissueRef = '';
  reissueVerified = false;
  provisionalPassword = '';
  readonly legal: LegalPublication = { version: '', approvalReference: '', terms: '', processingAgreement: '', policy: '', confirmed: false };

  ngOnInit() { if (this.companyId) this.reload(); }
  reload() { this.run(this.loadStatus(), data => this.data.set(data)); }
  communicate() { this.mutate(this.api.communicate(this.companyId)); }
  designate(expectedRepresentationId: number | null) {
    if (!this.userId) return;
    this.mutate(this.api.designate(this.companyId, {
      userId: this.userId, reference: this.reference, verified: this.verified, ownOperation: this.ownOperation, expectedRepresentationId,
    }));
  }
  revoke(id: number) { this.mutate(this.api.revoke(this.companyId, id)); }
  custody(id: number) {
    this.mutate(this.api.custody(this.companyId, id, this.custodyRef, this.custodyVerified));
  }
  reissue(id: number) {
    const request = this.api.reissue(this.companyId, id, this.provisionalPassword, this.reissueRef, this.reissueVerified);
    this.provisionalPassword = '';
    this.reissueVerified = false;
    this.mutate(request);
  }
  publish() {
    this.run(this.api.publishLegal(this.legal), value => {
      this.legal.confirmed = false;
      this.notice.set(`Versión ${value.version} publicada.`);
    });
  }
  private mutate(request: Observable<void>) {
    this.run(request.pipe(switchMap(() => this.loadStatus())), data => {
      this.data.set(data);
      this.verified = this.custodyVerified = this.revokeConfirmed = false;
      this.custodyRef = '';
      this.notice.set('Registro actualizado.');
    });
  }
  private loadStatus() { return this.api.platformStatus(this.companyId, this.search); }
  private run<T>(request: Observable<T>, next: (data: T) => void) {
    this.busy.set(true); this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next, error: (error: unknown) => this.error.set(privacyError(error)) });
  }
}
