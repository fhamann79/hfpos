import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize, map, Observable, switchMap } from 'rxjs';
import { LegalDocument, LegalPublication, PrivacyApi, PrivacyPlatformStatus } from './privacy-api';
import { privacyError } from './privacy-errors';
import { downloadLegal, legalSections } from './legal-documents';
import { PlatformApi } from '../../modules/platform/platform-api.service';

@Component({
  standalone: true, imports: [DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule],
  styleUrl: './privacy.scss',
  template: `
    <main class="privacy-standalone">
      <a routerLink="/platform/tenants">Volver a empresas</a>
      @if (companyId) {
        <h1>Matrícula y privacidad</h1>
        @if (data(); as state) {
          @if (state.firstActivationPending) {
            <p class="privacy-step">3 de 3 · Verificación y activación</p>
            <ul class="privacy-list">
              <li>{{ state.representation ? 'Facultad del representante registrada' : 'Falta designar al representante' }}</li>
              <li>{{ state.initialAdminPasswordReady ? 'El administrador puede usar su contraseña propia al activar' : 'El administrador debe establecer su contraseña propia' }}</li>
              <li>{{ state.representation?.documentsComplete ? 'Documentos vigentes completados' : 'Faltan las confirmaciones de la versión vigente' }}</li>
              <li>{{ state.representation?.custodyVerified ? 'Identidad y entrega confirmadas' : 'Falta confirmar identidad y entrega' }}</li>
            </ul>
            <div class="privacy-actions">
              <a routerLink="/matriculacion" target="_blank" rel="noopener">Abrir matriculación</a>
              <button pButton outlined type="button" (click)="reload()" [disabled]="busy()">Actualizar estado</button>
            </div>
            @if (state.readyForActivation && state.initialAdminPasswordReady) {
              <form (ngSubmit)="activate()">
                <label>Motivo de activación<input pInputText name="reason" [(ngModel)]="activationReason" maxlength="500" required /></label>
                <button pButton type="submit" [disabled]="busy() || !activationReason.trim()">Activar empresa</button>
              </form>
            }
            @if (state.separateInitialAdmin) {
              <details>
                <summary>Reemitir acceso del administrador inicial</summary>
                <fieldset [disabled]="busy()">
                  <legend>Administrador, no representante</legend>
                  <label>Referencia de verificación de identidad
                    <input pInputText [(ngModel)]="adminReissue.reference" maxlength="240" />
                  </label>
                  <label>Nueva contraseña provisional
                    <input pInputText [(ngModel)]="adminReissue.password" type="password" autocomplete="new-password" maxlength="256" />
                  </label>
                  <label class="privacy-check"><input type="checkbox" [(ngModel)]="adminReissue.verified" />
                    Verifiqué directamente la identidad del administrador inicial.
                  </label>
                  <button pButton type="button" (click)="reissueAdmin()" [disabled]="!adminReissue.verified
                    || !adminReissue.reference.trim() || adminReissue.password.length < 12">Reemitir acceso del administrador</button>
                </fieldset>
              </details>
            }
          } @else {
            @if (state.communicatedAt; as communicated) { <p>Regularización comunicada: {{ communicated | date:'dd/MM/yyyy' }}</p> }
            @else { <button pButton type="button" (click)="communicate()" [disabled]="busy()">Registrar comunicación de regularización</button> }
          }
          @if (state.representation; as representative) {
            <fieldset [disabled]="busy()">
              <legend>Representante vigente · {{ representative.username }}</legend>
              <p>Referencia de facultad: {{ representative.reference }}</p>
              <p>{{ representative.ownOperation ? 'Operación propia verificada' : representative.contractualOnly ? 'Acceso exclusivamente contractual' : 'Cuenta del comercio' }} ·
                {{ representative.custodyVerified ? 'Entrega confirmada' : representative.handoffComplete ? 'Entrega pendiente de verificar' : 'Pendiente de establecer contraseña propia' }}</p>
              @if (representative.handoffComplete && !representative.custodyVerified) {
                <label>Referencia de control de entrega<input pInputText [(ngModel)]="custodyRef" maxlength="240" /></label>
                <label class="privacy-check"><input type="checkbox" [(ngModel)]="custodyVerified" />
                  Confirmé directamente con el representante su identidad, que recibió el acceso y que solo él conoce su nueva contraseña.
                </label>
                <button pButton type="button" (click)="custody(representative.id)" [disabled]="!custodyVerified || !custodyRef.trim()">Confirmar identidad y entrega</button>
              }
              <label class="privacy-check"><input type="checkbox" [(ngModel)]="revokeConfirmed" /> Confirmo la revocación de esta facultad.</label>
              <button pButton severity="danger" type="button" (click)="revoke(representative.id)" [disabled]="!revokeConfirmed">Revocar facultad</button>
            </fieldset>
            @if (state.firstActivationPending || representative.contractualOnly) {
              <details>
                <summary>Reemitir contraseña provisional</summary>
                <fieldset [disabled]="busy()">
                  <legend>Recuperación del acceso contractual</legend>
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
          <details [open]="!state.representation">
          <summary>{{ state.representation ? 'Cambiar representante' : 'Designar representante' }}</summary>
          <fieldset [disabled]="busy()">
            <legend>Cuenta del representante</legend>
            <label>Tipo de cuenta<select [(ngModel)]="separate">
              <option [ngValue]="false">Cuenta existente de esta empresa</option>
              <option [ngValue]="true">Nueva cuenta exclusivamente contractual</option>
            </select></label>
            @if (separate) {
              <label>Usuario<input pInputText [(ngModel)]="account.username" maxlength="100" /></label>
              <label>Correo<input pInputText [(ngModel)]="account.email" type="email" maxlength="320" /></label>
              <label>Contraseña provisional<input pInputText [(ngModel)]="account.password" type="password" autocomplete="new-password" maxlength="256" /></label>
            } @else {
            @if (state.candidates.length !== 1 || search) {
            <form class="privacy-actions" (ngSubmit)="reload()">
              <label>Buscar usuario<input pInputText name="search" [(ngModel)]="search" maxlength="100" /></label>
              <button pButton type="submit" severity="secondary">Buscar</button>
            </form>
            }
            @if (state.candidates.length === 1) {
              <p>Cuenta disponible: <strong>{{ state.candidates[0].username }}</strong></p>
            } @else {
            <label>Usuario<select [(ngModel)]="userId">
              <option [ngValue]="null">Seleccionar</option>
              @for (candidate of state.candidates; track candidate.id) { <option [ngValue]="candidate.id">{{ candidate.username }}</option> }
            </select></label>
            }
            }
            <label>Referencia del respaldo de la facultad<input pInputText [(ngModel)]="reference" maxlength="240" /></label>
            <label>Régimen contractual<select [(ngModel)]="ownOperation">
              <option [ngValue]="false">Comercio tercero</option>
              <option [ngValue]="true">Operación propia con identidad verificada</option>
            </select></label>
            @if (!ownOperation) {
              <label>Referencia jurídica si el acuerdo de tratamiento no aplica (opcional)
                <input pInputText [(ngModel)]="dpaExemption" maxlength="240" />
              </label>
            }
            <label class="privacy-check"><input type="checkbox" [(ngModel)]="verified" /> Verifiqué la facultad y la identidad aplicable.</label>
            <button pButton type="button" (click)="designate(state.representation?.id ?? null)"
              [disabled]="!verified || !reference.trim() || (separate ? !account.username || !account.email || account.password.length < 12 : !userId)">Guardar designación</button>
          </fieldset>
          </details>
        } @else if (!error()) { <p>Cargando empresa…</p> }
      } @else {
        <h1>Documentos de HF One</h1>
        <details>
          <summary>Historial publicado</summary>
          <ul class="privacy-list">
            @for (item of legalHistory(); track item.id) {
              <li><button pButton outlined type="button" (click)="openLegal(item.id)" [disabled]="busy()">
                Versión {{ item.version }} · {{ item.publishedAt | date:'dd/MM/yyyy HH:mm' }}
              </button></li>
            } @empty { <li>No hay documentos publicados en esta página.</li> }
          </ul>
          @if (legalHistory().length === 30) {
            <button pButton outlined type="button" (click)="loadLegalHistory(legalHistory()[29].id)" [disabled]="busy()">Versiones anteriores</button>
          }
          @if (before) { <button pButton outlined type="button" (click)="loadLegalHistory(0)" [disabled]="busy()">Más recientes</button> }
          @if (selectedLegal(); as doc) {
            <h2>Versión {{ doc.version }}</h2>
            @for (section of sections; track section.id) {
              <details class="privacy-legal-section">
                <summary>{{ section.title }}</summary>
                <div class="privacy-document">{{ doc[section.id] }}</div>
                <button pButton outlined type="button" (click)="download(doc, section.id)">Descargar {{ section.title }}</button>
              </details>
            }
          }
        </details>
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
  private readonly platform = inject(PlatformApi);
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
  separate = false;
  account = { username: '', email: '', password: '' };
  dpaExemption = '';
  activationReason = '';
  adminReissue = { reference: '', password: '', verified: false };
  custodyRef = '';
  custodyVerified = false;
  revokeConfirmed = false;
  reissueRef = '';
  reissueVerified = false;
  provisionalPassword = '';
  readonly legal: LegalPublication = { version: '', approvalReference: '', terms: '', processingAgreement: '', policy: '', confirmed: false };
  readonly legalHistory = signal<Pick<LegalDocument, 'id' | 'version' | 'publishedAt'>[]>([]);
  readonly selectedLegal = signal<LegalDocument | null>(null);
  readonly sections = legalSections;
  readonly download = downloadLegal;
  before = 0;

  ngOnInit() { if (this.companyId) this.reload(); else this.loadLegalHistory(0); }
  reload() { this.run(this.loadStatus(), data => this.apply(data)); }
  communicate() { this.mutate(this.api.communicate(this.companyId)); }
  designate(expectedRepresentationId: number | null) {
    if (!this.userId && !this.separate) return;
    this.mutate(this.api.designate(this.companyId, {
      userId: this.separate ? 0 : this.userId!, reference: this.reference, verified: this.verified,
      ownOperation: this.ownOperation, expectedRepresentationId,
      contractualAccount: this.separate ? { ...this.account } : null,
      dpaExemptionReference: this.ownOperation ? null : this.dpaExemption.trim() || null,
    }));
    this.account.password = '';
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
  reissueAdmin() {
    const { password, reference, verified } = this.adminReissue;
    this.adminReissue = { reference: '', password: '', verified: false };
    this.mutate(this.api.reissueInitialAdmin(this.companyId, password, reference, verified));
  }
  publish() {
    this.run(this.api.publishLegal({ ...this.legal }).pipe(switchMap(value => this.api.legalHistory(0)
      .pipe(map(history => ({ value, history }))))), ({ value, history }) => {
      this.before = 0;
      this.legalHistory.set(history);
      this.selectedLegal.set(value);
      this.legal.confirmed = false;
      this.notice.set(`Versión ${value.version} publicada.`);
    });
  }
  loadLegalHistory(before: number) {
    this.run(this.api.legalHistory(before), history => { this.before = before; this.legalHistory.set(history); });
  }
  openLegal(id: number) { this.run(this.api.platformLegal(id), value => this.selectedLegal.set(value)); }
  activate() {
    this.run(this.platform.setActive(this.companyId, true, this.activationReason.trim()).pipe(switchMap(() => this.loadStatus())), data => {
      this.apply(data);
      this.notice.set('Empresa activada.');
    });
  }
  private mutate(request: Observable<void>) {
    this.run(request.pipe(switchMap(() => this.loadStatus())), data => {
      this.apply(data);
      this.verified = this.custodyVerified = this.revokeConfirmed = false;
      this.custodyRef = '';
      this.notice.set('Registro actualizado.');
    });
  }
  private loadStatus() { return this.api.platformStatus(this.companyId, this.search); }
  private apply(data: PrivacyPlatformStatus) {
    this.data.set(data);
    if (data.candidates.length === 1) this.userId = data.candidates[0].id;
    else if (!data.candidates.some(candidate => candidate.id === this.userId)) this.userId = null;
  }
  private run<T>(request: Observable<T>, next: (data: T) => void) {
    this.busy.set(true); this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next, error: (error: unknown) => this.error.set(privacyError(error)) });
  }
}
