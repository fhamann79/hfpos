import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize, Observable, switchMap } from 'rxjs';
import {
  LegalDocument, NoticeSummary, NoticeVersion, PrivacyApi, PrivacyAudience, PrivacyDraft, PrivacyEvidence,
  PrivacyFields, PrivacyPreview, PrivacySelf, PublicPrivacyDocument,
} from './privacy-api';
import { privacyError, privacyErrorCode } from './privacy-errors';

const purposes = [
  { id: 'accounts', label: 'Crear cuentas y permitir el acceso', hint: 'Ejemplo: dar acceso a alguien mientras su cuenta está activa.',
    retention: 'Mientras la cuenta esté activa.' },
  { id: 'security', label: 'Proteger el acceso y resolver incidentes', hint: 'Define cuánto tiempo necesitas los registros para detectar e investigar incidentes.', retention: '' },
  { id: 'sale', label: 'Atender compras y entregas', hint: 'Ejemplo: usar el contacto para coordinar una entrega que pidió el cliente.',
    retention: 'Hasta completar la entrega solicitada.' },
  { id: 'invoice', label: 'Emitir facturas', hint: 'Confirma el plazo aplicable a los comprobantes de tu negocio. No lo apliques a todos los datos de clientes.', retention: '' },
  { id: 'other', label: 'Otra actividad', hint: 'Describe el uso concreto en Información complementaria.', retention: '' },
];
const bases = [
  ['contract', 'Cumplir un acuerdo o atender un pedido previo'], ['law', 'Cumplir una obligación que establece la ley'],
  ['interest', 'Proteger un interés del negocio que ya evalué y documenté'],
  ['consent', 'La persona ya dio su permiso para este uso por separado'],
  ['order', 'Orden judicial'], ['public', 'Misión de interés público o potestad pública'],
  ['vital', 'Intereses vitales'], ['source', 'Fuente accesible al público conforme a la ley'],
];
const evidenceLabels: Record<string, string> = {
  NoticeReceived: 'Recepción del aviso del comercio', PolicyReceived: 'Recepción de la política de HF One',
  DpaAccepted: 'Aceptación del acuerdo de tratamiento', TermsAccepted: 'Aceptación de términos',
};
const noTransfers = 'No realizamos transferencias internacionales de estos datos.';

@Component({
  standalone: true, imports: [DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule],
  styleUrl: './privacy.scss', templateUrl: './privacy-page.html',
})
export class PrivacyPage implements OnInit {
  private readonly api = inject(PrivacyApi);
  private readonly destroy = inject(DestroyRef);
  readonly self = signal<PrivacySelf | null>(null);
  readonly draft = signal<PrivacyDraft | null>(null);
  readonly selection = signal<{ users: string[]; buyers: string[] }>({ users: [], buyers: [] });
  readonly preview = signal<PrivacyPreview | null>(null);
  readonly visibleNotice = signal<NoticeVersion | null>(null);
  readonly visibleLegal = signal<LegalDocument | null>(null);
  readonly history = signal<NoticeSummary[]>([]);
  readonly evidence = signal<PrivacyEvidence[]>([]);
  readonly buyerLink = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly draftConflict = signal(false);
  readonly confirmDraftReload = signal(false);
  readonly purposes = purposes;
  readonly bases = bases;
  readonly evidenceLabels = evidenceLabels;
  readonly audiences = [
    { id: 'users', label: 'Usuarios' }, { id: 'buyers', label: 'Compradores (público)' },
  ] as const;
  readonly audienceFields: { id: keyof PrivacyAudience; label: string; limit: number }[] = [
    { id: 'collection', label: '¿Qué datos recoges y cómo llegan a tu negocio?', limit: 1000 },
    { id: 'recipients', label: '¿Con quién compartes esos datos?', limit: 1000 },
  ];
  readonly steps = ['Datos del negocio', 'Actividades con clientes', 'Actividades con usuarios internos', 'Revisión y publicación'];
  transfer = { buyers: '', users: '' };
  transferDetails = { buyers: { countries: '', measures: '', prior: '' }, users: { countries: '', measures: '', prior: '' } };
  readonly stepHeading = viewChild<ElementRef<HTMLHeadingElement>>('stepHeading');
  step = 0;
  publishedConfirmed = false;
  ownEvidence = true;
  evidencePage = 1;
  hasMoreHistory = false;
  historyCursor = 0;

  ngOnInit() { this.refresh(); this.loadHistory(0); }
  refresh() {
    this.api.self().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => this.self.set(value), error: (error: unknown) => this.error.set(privacyError(error)),
    });
  }
  loadDraft() {
    if (this.draftConflict() && !this.confirmDraftReload()) return;
    this.run(this.api.draft(), result => {
      this.setDraft(result);
      this.draftConflict.set(false);
      this.confirmDraftReload.set(false);
      this.clearPreview();
      this.goToStep(0);
    });
    this.api.link().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => this.setLink(value.publicId), error: (error: unknown) => this.error.set(privacyError(error)),
    });
  }
  clearPreview() { this.preview.set(null); this.publishedConfirmed = false; }
  private setDraft(draft: PrivacyDraft, keepTransfers = false) {
    this.selection.set({
      users: draft.fields.purposes.filter(row => row.audience === 'users').map(row => row.purpose),
      buyers: draft.fields.purposes.filter(row => row.audience === 'buyers').map(row => row.purpose),
    });
    this.draft.set(draft);
    if (keepTransfers) return;
    for (const id of ['buyers', 'users'] as const) {
      const value = draft.fields[id].transfers.trim();
      this.transfer[id] = value === noTransfers ? 'no' : '';
      this.transferDetails[id] = { countries: '', measures: '', prior: value === noTransfers ? '' : value };
    }
  }
  chooseTransfer(fields: PrivacyFields, audience: 'buyers' | 'users', choice: string) {
    this.transfer[audience] = choice;
    this.updateTransfer(fields, audience);
  }
  updateTransfer(fields: PrivacyFields, audience: 'buyers' | 'users') {
    const { countries, measures, prior } = this.transferDetails[audience];
    fields[audience].transfers = this.transfer[audience] === 'no' ? noTransfers
      : this.transfer[audience] === 'yes' && countries.trim() && measures.trim()
        ? `Países: ${countries.trim()}\nMedidas de protección: ${measures.trim()}` : prior;
    this.clearPreview();
  }
  choose(fields: PrivacyFields, audience: 'users' | 'buyers', ids: string[]) {
    this.selection.update(selection => ({ ...selection, [audience]: ids }));
    fields.purposes = [...fields.purposes.filter(row => row.audience !== audience), ...ids.map(purpose =>
      fields.purposes.find(row => row.audience === audience && row.purpose === purpose)
      ?? { audience, purpose, basis: '', retention: '' })];
    this.clearPreview();
  }
  suggest(purpose: string) { return this.purposes.find(item => item.id === purpose)?.hint ?? ''; }
  toggle(fields: PrivacyFields, audience: 'buyers' | 'users', purpose: string, selected: boolean) {
    const current = this.selection()[audience];
    this.choose(fields, audience, selected ? [...new Set([...current, purpose])] : current.filter(id => id !== purpose));
  }
  nextStep(input: PrivacyDraft) {
    const fields = input.fields;
    this.error.set('');
    if (this.step === 0 && (!fields.controllerName.trim() || !fields.rightsContact.trim())) {
      this.error.set('Completa el nombre del negocio y el canal de contacto antes de continuar.');
    } else if (this.step === 1 || this.step === 2) {
      const audience = this.step === 1 ? 'buyers' : 'users';
      const rows = fields.purposes.filter(row => row.audience === audience);
      const item = fields[audience];
      if (!rows.length || rows.some(row => !row.basis || !row.retention.trim()) || !item.collection.trim()
        || !item.recipients.trim() || !this.transfer[audience]
        || (this.transfer[audience] === 'yes' && (!this.transferDetails[audience].countries.trim()
          || !this.transferDetails[audience].measures.trim()))
        || !item.transfers.trim() || (rows.some(row => row.purpose === 'other') && !item.otherInformation.trim())) {
        this.error.set('Completa qué datos usas, con quién los compartes, si salen del país y el motivo y plazo de cada actividad.');
      }
    }
    if (!this.error()) this.goToStep(this.step + 1);
  }
  goToStep(step: number) {
    this.step = step;
    this.error.set('');
    globalThis.requestAnimationFrame?.(() => this.stepHeading()?.nativeElement.focus());
  }
  purposeLabel(purpose: string) { return this.purposes.find(item => item.id === purpose)?.label ?? purpose; }
  retentionExample(purpose: string) { return this.purposes.find(item => item.id === purpose)?.retention ?? ''; }
  save(input: PrivacyDraft) {
    for (const audience of ['buyers', 'users'] as const) {
      const { countries, measures } = this.transferDetails[audience];
      const choice = this.transfer[audience];
      if ((choice === 'yes' && (!countries.trim() || !measures.trim()))
        || (!choice && (countries.trim() || measures.trim()))) {
        this.goToStep(audience === 'buyers' ? 1 : 2);
        this.notice.set('');
        this.error.set('Antes de guardar, indica si envías datos a otro país. Si eliges Sí, completa los países y las medidas de protección.');
        return;
      }
    }
    if (this.draftConflict()) return;
    this.run(this.api.save(input), result => { this.setDraft(result, true); this.notice.set('Borrador guardado.'); }, true);
  }
  review(input: PrivacyDraft) {
    this.run(this.api.preview(input.fields), result => { this.preview.set(result); this.publishedConfirmed = false; });
  }
  publish(input: PrivacyDraft, preview: PrivacyPreview) {
    if (this.draftConflict()) return;
    const copy = structuredClone(input);
    const confirmed = this.publishedConfirmed;
    this.run(this.api.save(copy).pipe(switchMap(saved => {
      this.setDraft(saved, true);
      return this.api.publish(saved.revision!, preview.hash, confirmed);
    })), result => {
      this.clearPreview();
      this.setLink(result.publicId);
      this.refresh();
      this.loadHistory(0);
      this.notice.set(`Versión ${result.version.version} publicada.`);
    }, true);
  }
  loadHistory(before: number) {
    this.api.history(before).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: items => {
        this.history.set(items);
        this.hasMoreHistory = items.length === 30;
        this.historyCursor = items.at(-1)?.version ?? 0;
      }, error: (error: unknown) => this.error.set(privacyError(error)),
    });
  }
  openNotice(version: number) {
    this.run(this.api.notice(version), doc => { this.visibleLegal.set(null); this.visibleNotice.set(doc); });
  }
  openLegal(id: number) {
    this.run(this.api.legal(id), doc => { this.visibleNotice.set(null); this.visibleLegal.set(doc); });
  }
  receive(id: number, policy: boolean) {
    this.run(this.api.receive(id, policy), () => { this.notice.set('Recepción registrada.'); this.refresh(); });
  }
  loadEvidence(page: number) {
    const own = this.ownEvidence;
    this.run(this.api.evidence(page, own), items => { this.evidencePage = page; this.evidence.set(items); });
  }
  identify(row: PrivacyEvidence) {
    if (row.kind === 'NoticeReceived') this.openNotice(row.documentId);
    else this.openLegal(row.documentId);
  }
  private setLink(id: string | null) { this.buyerLink.set(id ? new URL(`/aviso-privacidad/${id}`, location.origin).href : ''); }
  private run<T>(request: Observable<T>, next: (data: T) => void, watchDraft = false) {
    this.busy.set(true); this.error.set(''); this.notice.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next, error: (error: unknown) => {
        if (watchDraft && privacyErrorCode(error) === 'PRIVACY_DRAFT_STALE') this.draftConflict.set(true);
        else this.error.set(privacyError(error));
      } });
  }
}

@Component({
  standalone: true, imports: [DatePipe], styleUrl: './privacy.scss',
  template: `
    <main class="privacy-standalone">
      <h1>{{ platform ? 'Política de privacidad de HF One' : 'Privacidad del comercio' }}</h1>
      @if (document(); as notice) {
        <p>Versión {{ notice.version }} · {{ notice.publishedAt | date:'dd/MM/yyyy' }}</p>
        <div class="privacy-document">{{ notice.text }}</div>
      } @else { <p role="status">{{ error() || 'Cargando aviso…' }}</p> }
    </main>
  `,
})
export class PrivacyBuyers implements OnInit {
  private readonly api = inject(PrivacyApi);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  readonly document = signal<PublicPrivacyDocument | null>(null);
  readonly error = signal('');
  readonly platform = this.route.snapshot.data['platform'] === true;
  ngOnInit() {
    const request = this.platform ? this.api.publicPolicy() : this.api.buyers(this.route.snapshot.paramMap.get('id') ?? '');
    request.pipe(takeUntilDestroyed(this.destroy))
      .subscribe({ next: doc => this.document.set(doc), error: (error: unknown) => this.error.set(privacyError(error)) });
  }
}
