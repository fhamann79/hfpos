import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { finalize, map, Observable, switchMap } from 'rxjs';
import { LegalDocument, LegalPublication, PrivacyApi, PrivacyPlatformStatus } from './privacy-api';
import { privacyError } from './privacy-errors';
import { downloadLegal, legalSections } from './legal-documents';
import { PlatformApi } from '../../modules/platform/platform-api.service';

@Component({
  standalone: true, imports: [DatePipe, NgTemplateOutlet, FormsModule, RouterLink, ButtonModule, InputTextModule, PasswordModule],
  styleUrls: ['./privacy.scss', './privacy-enrollment-layout.scss'],
  template: `
    <main class="privacy-standalone">
      <a routerLink="/platform/tenants">Volver a empresas</a>
      @if (companyId) {
        @if (activatedCompany(); as company) {
          <section class="enrollment-card enrollment-next" data-testid="activation-success" aria-labelledby="activation-heading">
            <p class="privacy-step">Matrícula completada</p>
            <h1 id="activation-heading" #activatedHeading tabindex="-1">Empresa activada</h1>
            <p role="status" class="enrollment-feedback"><strong>{{ company }}</strong> ya puede operar. Su administrador puede iniciar sesión con su contraseña personal.</p>
            <div class="privacy-actions"><a pButton routerLink="/platform/tenants">Volver al listado de empresas</a><a routerLink="/login">Abrir el inicio de sesión del comercio</a></div>
          </section>
        } @else if (data(); as state) {
          <header class="enrollment-header">
            <p class="privacy-step">{{ state.firstActivationPending ? 'Primera activación · Plataforma' : 'Regularización · Plataforma' }}</p>
            <h1>{{ state.companyName }}</h1>
            <p>{{ state.firstActivationPending ? 'Matrícula en curso. El acceso comercial se abre al activar la empresa.' : 'Matrícula y privacidad de la empresa' }}</p>
          </header>

          <section class="enrollment-card enrollment-next" aria-labelledby="platform-next">
            <h2 id="platform-next" #nextHeading tabindex="-1">Siguiente paso</h2>
            @if (error()) { <p role="alert" class="enrollment-feedback privacy-error">{{ error() }}</p> }
            @if (notice()) { <p role="status" class="enrollment-feedback">{{ notice() }}</p> }
            @if (refreshPending()) {
              <button pButton type="button" (click)="refreshProgress()" [disabled]="busy()">Actualizar estado</button>
            } @else if (state.representation; as representative) {
              @if (representative.handoffComplete && !representative.custodyVerified) {
                <h3>Confirma la identidad y la entrega</h3>
                <p><strong>Responsable: Plataforma.</strong> Contacta a <strong>{{ representative.username }}</strong> por un canal seguro y comprueba la entrega de su cuenta.</p>
                <form (ngSubmit)="custody(representative.id)">
                  <fieldset [disabled]="busy()" class="enrollment-fields">
                    <label>Referencia de control de entrega
                      <input pInputText name="custodyRef" [(ngModel)]="custodyRef" maxlength="240" required />
                      <small>Indica dónde quedó registrada la verificación. No escribas contraseñas.</small>
                    </label>
                    <label class="privacy-check"><input type="checkbox" name="custodyVerified" [(ngModel)]="custodyVerified" />
                      Confirmé directamente con el representante su identidad, que recibió el acceso y que solo él conoce su nueva contraseña.
                    </label>
                    <button pButton type="submit" [disabled]="busy() || !custodyVerified || !custodyRef.trim()">Confirmar identidad y entrega</button>
                  </fieldset>
                </form>
              } @else if (state.firstActivationPending && state.readyForActivation && state.initialAdminPasswordReady) {
                <h3>Activa la empresa</h3>
                <p><strong>Responsable: Plataforma.</strong> Los requisitos están completos. Al activar, el administrador podrá iniciar sesión.</p>
                <form (ngSubmit)="activate()">
                  <label>Motivo de activación y observaciones (editable)<textarea name="reason" [(ngModel)]="activationReason" maxlength="500" required></textarea></label>
                  <button pButton type="submit" [disabled]="busy() || !activationReason.trim()">Activar empresa</button>
                </form>
              } @else if (state.firstActivationPending || !representative.handoffComplete || !representative.documentsComplete) {
                @if (state.firstActivationPending && !state.initialAdminPasswordReady && state.separateInitialAdmin) {
                  <h3>Espera la contraseña personal del administrador inicial</h3>
                  <p><strong>Responsable: {{ state.initialAdminUsername || 'administrador inicial' }}.</strong> Debe crear su contraseña en Matriculación con el acceso provisional que recibió.</p>
                } @else if (!representative.handoffComplete) {
                  <h3>Espera la contraseña personal del representante</h3>
                  <p><strong>Responsable: {{ representative.username }}.</strong> Debe crear su contraseña en Matriculación. Después podrás confirmar su identidad y la entrega.</p>
                } @else if (!representative.documentsComplete) {
                  <h3>Espera las confirmaciones del representante</h3>
                  <p><strong>Responsable: {{ representative.username }}.</strong> Debe revisar y confirmar los documentos vigentes en Matriculación con su contraseña personal.</p>
                } @else {
                  <h3>Comprueba el estado de los requisitos</h3>
                  <p><strong>Responsable: Plataforma.</strong> Actualiza el estado para saber si la empresa ya puede activarse.</p>
                }
                <div class="privacy-actions">
                  <button pButton type="button" (click)="refreshProgress()" [disabled]="busy()">Comprobar avance</button>
                  <a routerLink="/matriculacion" target="_blank" rel="noopener">Abrir Matriculación</a>
                </div>
              } @else if (state.communicatedAt; as communicated) {
                <h3>Regularización comunicada</h3>
                <p>Comunicación registrada el {{ communicated | date:'dd/MM/yyyy' }}. El comercio puede continuar operando.</p>
              } @else {
                <h3>Registra la comunicación de regularización</h3>
                <p><strong>Responsable: Plataforma.</strong> Registra cuándo se informó al comercio. La operación del comercio continúa durante la regularización.</p>
                <button pButton type="button" (click)="communicate()" [disabled]="busy()">Registrar comunicación de regularización</button>
              }
              @if (!state.firstActivationPending && (!representative.handoffComplete || !representative.documentsComplete || !representative.custodyVerified)) {
                @if (state.communicatedAt; as communicated) {
                  <p>Comunicación registrada el {{ communicated | date:'dd/MM/yyyy' }}. La operación del comercio continúa.</p>
                } @else {
                  <div class="privacy-actions">
                    <button pButton outlined type="button" (click)="communicate()" [disabled]="busy()">Registrar comunicación de regularización</button>
                  </div>
                }
              }
            } @else {
              <h3>Designa al representante autorizado</h3>
              <p><strong>Responsable: Plataforma.</strong> Registra a quien tiene facultad para confirmar los documentos del comercio.</p>
              <ng-container [ngTemplateOutlet]="designationFields" />
              @if (!state.firstActivationPending && !state.communicatedAt) {
                <div class="privacy-actions">
                  <button pButton outlined type="button" (click)="communicate()" [disabled]="busy()">Registrar comunicación de regularización</button>
                </div>
              }
            }
          </section>

          @if (state.firstActivationPending) {
            <section class="enrollment-card" aria-labelledby="platform-requirements">
              <h2 id="platform-requirements">Requisitos de primera activación</h2>
              <p class="enrollment-progress-label">{{ completedRequirements(state) }} de {{ state.separateInitialAdmin && state.representation ? 5 : 4 }} requisitos completos</p>
              <progress [value]="completedRequirements(state)" [max]="state.separateInitialAdmin && state.representation ? 5 : 4" aria-label="Requisitos completos"></progress>
              <ul class="enrollment-checklist" data-testid="activation-checklist">
                <li [class.is-complete]="!!state.representation"><strong>{{ state.representation ? 'Completo' : 'Pendiente' }} · Representación</strong>
                  <span>Plataforma · {{ state.representation ? state.representation.username : 'designa a la persona autorizada' }}</span></li>
                <li [class.is-complete]="state.initialAdminPasswordReady"><strong>{{ state.initialAdminPasswordReady ? 'Completo' : 'Pendiente' }} · Contraseña del administrador</strong>
                  <span>{{ state.initialAdminUsername || 'Administrador inicial' }} · {{ state.initialAdminPasswordReady ? 'contraseña personal establecida' : 'crea su contraseña' }}</span></li>
                @if (state.separateInitialAdmin && state.representation; as representative) {
                  <li [class.is-complete]="representative.handoffComplete"><strong>{{ representative.handoffComplete ? 'Completo' : 'Pendiente' }} · Contraseña del representante</strong>
                    <span>{{ representative.username }} · {{ representative.handoffComplete ? 'contraseña personal establecida' : 'crea su contraseña' }}</span></li>
                }
                <li [class.is-complete]="!!state.representation?.custodyVerified"><strong>{{ state.representation?.custodyVerified ? 'Completo' : 'Pendiente' }} · Entrega verificada</strong>
                  <span>Plataforma · {{ state.representation?.custodyVerified ? 'identidad y entrega confirmadas' : 'confirma identidad y entrega' }}</span></li>
                <li [class.is-complete]="!!state.representation?.documentsComplete"><strong>{{ state.representation?.documentsComplete ? 'Completo' : 'Pendiente' }} · Documentos vigentes</strong>
                  <span>Representante · {{ state.representation?.documentsComplete ? 'confirmaciones registradas' : 'registra sus confirmaciones' }}</span></li>
              </ul>
            </section>
          }

          @if (!refreshPending() && (state.representation || state.separateInitialAdmin)) {
            <details class="enrollment-card enrollment-exceptions">
              <summary>Acciones excepcionales</summary>
              <p>Usa estas opciones si debes reemitir un acceso, cambiar al representante o revocar su facultad.</p>
              @if (state.separateInitialAdmin) {
                <details>
                  <summary>Reemitir acceso del administrador inicial</summary>
                  <fieldset [disabled]="busy()">
                    <legend>Administrador inicial · {{ state.initialAdminUsername }}</legend>
                    <label>Referencia de verificación de identidad
                      <input pInputText [(ngModel)]="adminReissue.reference" maxlength="240" />
                    </label>
                    <label>Nueva contraseña provisional (12 a 256 caracteres)
                      <p-password [(ngModel)]="adminReissue.password" [feedback]="false" [toggleMask]="true" autocomplete="new-password" [maxlength]="256" />
                    </label>
                    <label>Repite la contraseña provisional (12 a 256 caracteres)
                      <p-password [(ngModel)]="adminReissue.confirmation" [feedback]="false" [toggleMask]="true" autocomplete="new-password" [maxlength]="256" />
                    </label>
                    @if (adminReissue.confirmation && adminReissue.confirmation !== adminReissue.password) { <p class="privacy-error">Las contraseñas no coinciden.</p> }
                    <label class="privacy-check"><input type="checkbox" [(ngModel)]="adminReissue.verified" />
                      Verifiqué directamente la identidad del administrador inicial.
                    </label>
                    <button pButton type="button" (click)="reissueAdmin()" [disabled]="!adminReissue.verified
                      || !adminReissue.reference.trim() || adminReissue.password.length < 12
                      || adminReissue.password !== adminReissue.confirmation">Reemitir acceso del administrador</button>
                  </fieldset>
                </details>
              }
              @if (state.representation; as representative) {
                <p><strong>Representante vigente · {{ representative.username }}</strong></p>
                  <p>Referencia de facultad: {{ representative.reference }}</p>
                  <p>{{ representative.ownOperation ? 'Operación propia verificada' : representative.contractualOnly ? 'Acceso exclusivamente contractual' : 'Cuenta del comercio' }} ·
                    {{ representative.custodyVerified ? 'Entrega confirmada' : representative.handoffComplete ? 'Entrega pendiente de verificar' : 'Pendiente de establecer contraseña propia' }}</p>
                <details>
                  <summary>Revocar facultad del representante</summary>
                  <label class="privacy-check"><input type="checkbox" [(ngModel)]="revokeConfirmed" [disabled]="busy()" /> Confirmo la revocación de la facultad de {{ representative.username }}.</label>
                  <button pButton severity="danger" type="button" (click)="revoke(representative.id)" [disabled]="busy() || !revokeConfirmed">Revocar facultad</button>
                </details>
                @if (state.firstActivationPending || representative.contractualOnly) {
                  <details>
                    <summary>Reemitir contraseña provisional del representante</summary>
                    <fieldset [disabled]="busy()">
                      <legend>Recuperación del acceso contractual · {{ representative.username }}</legend>
                      <label>Referencia de verificación de identidad y facultad
                        <input pInputText [(ngModel)]="reissueRef" maxlength="240" />
                      </label>
                      <label>Nueva contraseña provisional (12 a 256 caracteres)
                        <p-password [(ngModel)]="provisionalPassword" [feedback]="false" [toggleMask]="true" autocomplete="new-password" [maxlength]="256" />
                      </label>
                      <label>Repite la contraseña provisional (12 a 256 caracteres)
                        <p-password [(ngModel)]="provisionalConfirmation" [feedback]="false" [toggleMask]="true" autocomplete="new-password" [maxlength]="256" />
                      </label>
                      @if (provisionalConfirmation && provisionalConfirmation !== provisionalPassword) { <p class="privacy-error">Las contraseñas no coinciden.</p> }
                      <label class="privacy-check"><input type="checkbox" [(ngModel)]="reissueVerified" />
                        Verifiqué la identidad y facultad del representante por un canal seguro.
                      </label>
                      <button pButton type="button" (click)="reissue(representative.id)" [disabled]="!reissueVerified
                        || !reissueRef.trim() || provisionalPassword.length < 12
                        || provisionalPassword !== provisionalConfirmation">Reemitir contraseña</button>
                    </fieldset>
                  </details>
                }
              }
              @if (state.representation) {
                <details>
                  <summary>Cambiar representante</summary>
                  <ng-container [ngTemplateOutlet]="designationFields" />
                </details>
              }
            </details>
          }
          <ng-template #designationFields>
          <fieldset [disabled]="busy()">
            <legend>Cuenta del representante</legend>
            <label>Tipo de cuenta<select [(ngModel)]="separate">
              <option [ngValue]="false">Cuenta existente de esta empresa</option>
              <option [ngValue]="true">Nueva cuenta exclusivamente contractual</option>
            </select></label>
            @if (separate) {
              <label>Usuario<input pInputText [(ngModel)]="account.username" maxlength="100" /></label>
              <label>Correo<input pInputText [(ngModel)]="account.email" type="email" maxlength="320" /></label>
              <label>Contraseña provisional (12 a 256 caracteres)<p-password [(ngModel)]="account.password" [feedback]="false"
                [toggleMask]="true" autocomplete="new-password" [maxlength]="256" /></label>
              <label>Repite la contraseña provisional<p-password [(ngModel)]="accountConfirmation" [feedback]="false"
                [toggleMask]="true" autocomplete="new-password" [maxlength]="256" /></label>
                @if (accountConfirmation && accountConfirmation !== account.password) { <p class="privacy-error">Las contraseñas no coinciden.</p> }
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
              [disabled]="!verified || !reference.trim() || (separate ? !account.username || !account.email
                || account.password.length < 12 || account.password !== accountConfirmation : !userId)">Guardar designación</button>
          </fieldset>
          </ng-template>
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
      @if (!companyId || !data()) {
        @if (error()) { <p role="alert" class="privacy-error">{{ error() }}</p> }
        @if (notice()) { <p role="status">{{ notice() }}</p> }
        @if (companyId && error()) { <button pButton type="button" [disabled]="busy()" (click)="reload()">Intentar cargar de nuevo</button> }
      }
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
  readonly refreshPending = signal(false);
  private readonly nextHeading = viewChild<ElementRef<HTMLHeadingElement>>('nextHeading');
  private readonly activatedHeading = viewChild<ElementRef<HTMLHeadingElement>>('activatedHeading');
  search = '';
  userId: number | null = null;
  reference = '';
  verified = false;
  ownOperation = false;
  separate = false;
  account = { username: '', email: '', password: '' };
  accountConfirmation = '';
  dpaExemption = '';
  activationReason = 'Primera activación tras verificar la representación, las cuentas y los documentos aplicables.';
  readonly activatedCompany = signal('');
  adminReissue = { reference: '', password: '', confirmation: '', verified: false };
  custodyRef = '';
  custodyVerified = false;
  revokeConfirmed = false;
  reissueRef = '';
  reissueVerified = false;
  provisionalPassword = '';
  provisionalConfirmation = '';
  readonly legal: LegalPublication = { version: '', approvalReference: '', terms: '', processingAgreement: '', policy: '', confirmed: false };
  readonly legalHistory = signal<Pick<LegalDocument, 'id' | 'version' | 'publishedAt'>[]>([]);
  readonly selectedLegal = signal<LegalDocument | null>(null);
  readonly sections = legalSections;
  readonly download = downloadLegal;
  before = 0;

  ngOnInit() { if (this.companyId) this.reload(); else this.loadLegalHistory(0); }
  reload() { this.run(this.loadStatus(), data => this.apply(data)); }
  refreshProgress() {
    this.run(this.loadStatus(), data => {
      this.apply(data);
      this.notice.set('Estado de la matrícula actualizado.');
      this.focusHeading(this.nextHeading);
    });
  }
  completedRequirements(state: PrivacyPlatformStatus) {
    const representative = state.representation;
    const requirements = [!!representative, state.initialAdminPasswordReady, !!representative?.custodyVerified,
      !!representative?.documentsComplete];
    if (state.separateInitialAdmin && representative) requirements.push(representative.handoffComplete);
    return requirements.filter(Boolean).length;
  }
  communicate() {
    this.mutate(this.api.communicate(this.companyId), 'Comunicación de regularización registrada.');
  }
  designate(expectedRepresentationId: number | null) {
    if (this.busy() || (!this.userId && !this.separate) || (this.separate && this.account.password !== this.accountConfirmation)) return;
    this.mutate(this.api.designate(this.companyId, {
      userId: this.separate ? 0 : this.userId!, reference: this.reference, verified: this.verified,
      ownOperation: this.ownOperation, expectedRepresentationId,
      contractualAccount: this.separate ? { ...this.account } : null,
      dpaExemptionReference: this.ownOperation ? null : this.dpaExemption.trim() || null,
    }), 'Designación del representante guardada.');
    this.account.password = this.accountConfirmation = '';
  }
  revoke(id: number) {
    this.mutate(this.api.revoke(this.companyId, id), 'Facultad revocada. Puedes designar a otro representante.');
  }
  custody(id: number) {
    if (!this.custodyVerified || !this.custodyRef.trim()) return;
    this.mutate(this.api.custody(this.companyId, id, this.custodyRef, this.custodyVerified), 'Identidad y entrega confirmadas.');
  }
  reissue(id: number) {
    if (this.busy() || this.provisionalPassword !== this.provisionalConfirmation) return;
    const request = this.api.reissue(this.companyId, id, this.provisionalPassword, this.reissueRef, this.reissueVerified);
    this.provisionalPassword = this.provisionalConfirmation = '';
    this.reissueVerified = false;
    this.mutate(request, 'Acceso provisional del representante reemitido. Entrégaselo por un canal seguro.');
  }
  reissueAdmin() {
    if (this.busy() || this.adminReissue.password !== this.adminReissue.confirmation) return;
    const { password, reference, verified } = this.adminReissue;
    this.adminReissue = { reference: '', password: '', confirmation: '', verified: false };
    this.mutate(this.api.reissueInitialAdmin(this.companyId, password, reference, verified),
      'Acceso provisional del administrador inicial reemitido. Entrégaselo por un canal seguro.');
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
    const state = this.data();
    if (!state?.readyForActivation || !state.initialAdminPasswordReady || !this.activationReason.trim()) return;
    this.run(this.platform.setActive(this.companyId, true, this.activationReason.trim()), result => {
      this.activatedCompany.set(result.company.name);
      this.focusHeading(this.activatedHeading);
    });
  }
  private mutate(request: Observable<void>, confirmation: string) {
    this.run(request.pipe(switchMap(() => {
      this.verified = this.custodyVerified = this.revokeConfirmed = false;
      this.custodyRef = '';
      this.notice.set(confirmation);
      this.refreshPending.set(true);
      this.focusHeading(this.nextHeading);
      return this.loadStatus();
    })), data => this.apply(data), 'No se pudo cargar el estado actualizado. Pulsa Actualizar estado.');
  }
  private loadStatus() { return this.api.platformStatus(this.companyId, this.search); }
  private apply(data: PrivacyPlatformStatus) {
    this.refreshPending.set(false);
    this.data.set(data);
    if (data.candidates.length === 1) this.userId = data.candidates[0].id;
    else if (!data.candidates.some(candidate => candidate.id === this.userId)) this.userId = null;
  }
  private focusHeading(heading: () => ElementRef<HTMLHeadingElement> | undefined) {
    globalThis.requestAnimationFrame?.(() => heading()?.nativeElement.focus());
  }
  private run<T>(request: Observable<T>, next: (data: T) => void, refreshFailure = '') {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next, error: (error: unknown) => {
        const message = refreshFailure && this.notice() ? refreshFailure : privacyError(error);
        this.error.set(message);
        if (this.companyId) this.focusHeading(this.nextHeading);
      } });
  }
}
