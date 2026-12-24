import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize, Observable, switchMap } from 'rxjs';
import {
  LegalDocument, NoticeSummary, NoticeVersion, PrivacyApi, PrivacyDraft, PrivacyEvidence,
  PrivacyFields, PrivacyPreview, PrivacyPurpose, PrivacySelf, PublicPrivacyDocument,
} from './privacy-api';
import { privacyError, privacyErrorCode } from './privacy-errors';
import { PrivacyNoticeDocument } from './privacy-notice-document';

type Audience = PrivacyPurpose['audience'];

const purposes = [
  { id: 'sale', audience: 'buyers', label: 'Atender compras y entregas',
    basis: 'contract', hint: 'Si la persona hizo un pedido, puedes usar sus datos para atenderlo y coordinar la entrega.',
    retention: 'Hasta completar la entrega solicitada.' },
  { id: 'invoice', audience: 'buyers', label: 'Emitir facturas',
    basis: 'law', hint: 'Confirma la obligación y el plazo de tus comprobantes. No lo apliques a todos los datos de clientes.',
    retention: 'Durante el plazo legal aplicable al comprobante.' },
  { id: 'accounts', audience: 'users', label: 'Crear cuentas y permitir el acceso',
    basis: 'contract', hint: 'Si el acceso es necesario para cumplir un acuerdo con esa persona, puedes indicarlo aquí.',
    retention: 'Mientras la cuenta esté activa.' },
  { id: 'security', audience: 'users', label: 'Proteger el acceso y resolver incidentes',
    basis: 'interest', hint: 'Usa esta base solo si ya evaluaste y documentaste el interés del negocio.',
    retention: '' },
  { id: 'other', audience: null, label: 'Otra actividad',
    basis: '', hint: 'Describe la actividad concreta y qué necesita saber la persona.', retention: '' },
];
const audienceExamples = {
  users: {
    collection: 'Nombre y correo de trabajo proporcionados al crear la cuenta.',
    recipients: 'Personal autorizado para administrar las cuentas.',
  },
  buyers: {
    collection: 'Nombre y datos de contacto que el cliente entrega al comprar.',
    recipients: 'Personas autorizadas para atender el pedido en el negocio.',
  },
};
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
const noOwnTransfers = 'En sus operaciones propias, el negocio no envía estos datos ni permite su acceso desde otro país.';
const ownTransfersHeading = 'Operaciones propias del negocio.';
const ownTransferDetails = /^Operaciones propias del negocio\.\nPaíses: ([^\n]+)\nMedidas de protección: ([\s\S]+)$/;

@Component({
  selector: 'app-privacy-page', standalone: true, imports: [DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule, PrivacyNoticeDocument],
  styleUrls: ['./privacy.scss', './privacy-commerce.scss'], templateUrl: './privacy-page.html',
})
export class PrivacyPage implements OnInit {
  private readonly api = inject(PrivacyApi);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef, { optional: true });
  private readonly destroy = inject(DestroyRef);
  readonly self = signal<PrivacySelf | null>(null);
  readonly draft = signal<PrivacyDraft | null>(null);
  readonly selection = signal<{ users: string[]; buyers: string[] }>({ users: [], buyers: [] });
  readonly preview = signal<PrivacyPreview | null>(null);
  readonly visibleNotice = signal<NoticeVersion | null>(null);
  readonly visibleLegal = signal<LegalDocument | null>(null);
  readonly published = signal<NoticeSummary | null>(null);
  readonly currentPublication = signal<NoticeSummary | null>(null);
  readonly pendingDraft = signal<boolean | null>(null);
  readonly draftStatusUnavailable = signal(false);
  readonly copyFeedback = signal('');
  readonly editorDirty = signal(false);
  readonly confirmClose = signal(false);
  readonly evidenceLoaded = signal(false);
  noticeAudience: 'users' | 'both' = 'both';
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
    { id: 'buyers', label: 'tus clientes' }, { id: 'users', label: 'tus usuarios internos' },
  ] as const;
  readonly audienceExamples = audienceExamples;
  readonly stepHelp = [
    'Comprueba el nombre que aparecerá en los dos avisos y añade un contacto que atienda las consultas.',
    'Elige las actividades que realmente haces con los datos de tus clientes. Este aviso será público.',
    'Elige las actividades que realmente haces con los datos de quienes usan HF One en tu negocio.',
    'Lee los dos avisos completos. Los clientes verán el aviso público y los usuarios de tu empresa recibirán el interno.',
  ];
  private previousOther = { buyers: '', users: '' };
  private sessionOther = { buyers: '', users: '' };
  readonly audienceFields: { id: 'collection' | 'recipients'; label: string; limit: number }[] = [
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
  historyOlderPage = false;
  hasMoreHistory = false;
  historyCursor = 0;

  private readonly router = inject(Router, { optional: true });

  ngOnInit() {
    this.refresh(true);
    this.loadHistory(0);
    this.route?.queryParamMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      this.openLinkedDocument(params.get('aviso'));
    });
    this.route?.fragment.pipe(takeUntilDestroyed(this.destroy)).subscribe(fragment => {
      if (this.self() && fragment) this.followSection(fragment);
    });
  }
  refresh(initial = false) {
    this.api.self().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => {
        this.self.set(value);
        this.currentPublication.set(value.notice);
        if (!initial) return;
        if (value.canManage) {
          this.api.draft().pipe(takeUntilDestroyed(this.destroy)).subscribe({
            next: saved => this.pendingDraft.set(saved.pendingPublication ?? (!!saved.revision && !value.notice)),
            error: () => this.draftStatusUnavailable.set(true),
          });
          if (value.notice) this.loadLink();
        }
        const fragment = this.route?.snapshot.fragment;
        if (fragment) this.focusSection(fragment);
        this.openLinkedDocument(this.route?.snapshot.queryParamMap.get('aviso') ?? null);
      },
      error: (error: unknown) => this.error.set(privacyError(error)),
    });
  }
  private openLinkedDocument(kind: string | null) {
    const status = this.self();
    if (!status || this.busy()) return;
    if (kind === 'politica' && status.policy && this.visibleLegal()?.id !== status.policy.id) {
      this.openLegal(status.policy.id);
    }
    if (kind === 'comercio' && status.notice && this.visibleNotice()?.version !== status.notice.version) {
      this.openNotice(status.notice.version, 'users');
    }
  }
  private loadLink() {
    this.api.link().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => this.setLink(value.publicId), error: (error: unknown) => this.error.set(privacyError(error)),
    });
  }
  private pendingSection: string | null = null;

  private followSection(id: string) {
    if (!['regularizacion', 'constancias', 'avisos-del-negocio'].includes(id)) {
      this.focusSection(id);
      return;
    }
    if (this.busy()) return;
    this.visibleNotice.set(null);
    this.visibleLegal.set(null);
    this.published.set(null);
    if (this.draft()) {
      this.pendingSection = id;
      this.confirmClose.set(false);
      this.closeEditor();
      return;
    }
    this.focusSection(id);
  }
  cancelClose() {
    if (this.pendingSection && this.route?.snapshot.fragment === this.pendingSection) {
      void this.router?.navigate([], { relativeTo: this.route, queryParamsHandling: 'preserve', replaceUrl: true });
    }
    this.pendingSection = null;
    this.confirmClose.set(false);
  }
  private focusSection(id: string) {
    if (!['mis-avisos', 'avisos-del-negocio', 'constancias', 'regularizacion', 'lectura-aviso', 'avisos-publicados'].includes(id)) return;
    globalThis.requestAnimationFrame?.(() => {
      const target = this.host?.nativeElement.querySelector<HTMLElement>('#' + id);
      if (target?.parentElement instanceof HTMLDetailsElement) target.parentElement.open = true;
      target?.focus();
    });
  }
  loadDraft() {
    if (this.draftConflict() && !this.confirmDraftReload()) return;
    this.run(this.api.draft(), result => {
      this.setDraft(result);
      this.pendingDraft.set(result.pendingPublication ?? (!!result.revision && !this.currentPublication()));
      this.draftStatusUnavailable.set(false);
      this.draftConflict.set(false);
      this.confirmDraftReload.set(false);
      this.resetPreview();
      this.editorDirty.set(false);
      this.confirmClose.set(false);
      this.goToStep(0);
    });
  }
  closeEditor() {
    if (this.editorDirty() && !this.confirmClose()) {
      this.confirmClose.set(true);
      if (this.pendingSection) globalThis.requestAnimationFrame?.(() => this.host?.nativeElement.querySelector<HTMLElement>('#confirm-exit')?.focus());
      return;
    }
    this.draft.set(null);
    this.resetPreview();
    this.confirmClose.set(false);
    this.draftConflict.set(false);
    this.confirmDraftReload.set(false);
    this.error.set('');
    this.notice.set('');
    const target = this.pendingSection ?? 'avisos-del-negocio';
    this.pendingSection = null;
    this.focusSection(target);
  }
  finishPublication() {
    this.published.set(null);
    this.copyFeedback.set('');
    this.focusSection('avisos-del-negocio');
  }
  private resetPreview() { this.preview.set(null); this.publishedConfirmed = false; }
  clearPreview() {
    this.resetPreview();
    this.editorDirty.set(true);
    this.error.set('');
    this.notice.set('');
  }
  private setDraft(draft: PrivacyDraft, keepTransfers = false) {
    this.selection.set({
      users: draft.fields.purposes.filter(row => row.audience === 'users').map(row => row.purpose),
      buyers: draft.fields.purposes.filter(row => row.audience === 'buyers').map(row => row.purpose),
    });
    this.draft.set(draft);
    if (keepTransfers) return;
    for (const id of ['buyers', 'users'] as const) {
      const value = draft.fields[id].transfers.trim();
      const details = ownTransferDetails.exec(value);
      this.transfer[id] = value === noOwnTransfers ? 'no' : details ? 'yes' : '';
      this.transferDetails[id] = {
        countries: details?.[1] ?? '', measures: details?.[2] ?? '',
        prior: this.transfer[id] ? '' : value,
      };
      const activeOther = this.selection()[id].includes('other');
      this.previousOther[id] = activeOther ? '' : draft.fields[id].otherInformation;
      this.sessionOther[id] = activeOther ? draft.fields[id].otherInformation : '';
    }
  }
  chooseTransfer(fields: PrivacyFields, audience: 'buyers' | 'users', choice: string) {
    this.transfer[audience] = choice;
    this.updateTransfer(fields, audience);
  }
  updateTransfer(fields: PrivacyFields, audience: 'buyers' | 'users') {
    const { countries, measures, prior } = this.transferDetails[audience];
    fields[audience].transfers = this.transfer[audience] === 'no' ? noOwnTransfers
      : this.transfer[audience] === 'yes' && countries.trim() && measures.trim()
        ? `${ownTransfersHeading}\nPaíses: ${countries.trim()}\nMedidas de protección: ${measures.trim()}` : prior;
    this.clearPreview();
  }
  choose(fields: PrivacyFields, audience: Audience, ids: string[]) {
    const hadOther = this.selection()[audience].includes('other');
    const hasOther = ids.includes('other');
    if (hadOther && !hasOther) {
      this.sessionOther[audience] = fields[audience].otherInformation;
      fields[audience].otherInformation = this.previousOther[audience];
    } else if (!hadOther && hasOther) {
      fields[audience].otherInformation = this.sessionOther[audience] || this.previousOther[audience];
    }
    this.selection.update(selection => ({ ...selection, [audience]: ids }));
    fields.purposes = [...fields.purposes.filter(row => row.audience !== audience), ...ids.map(purpose =>
      fields.purposes.find(row => row.audience === audience && row.purpose === purpose)
      ?? { audience, purpose, basis: '', retention: '' })];
    this.clearPreview();
  }
  suggest(purpose: string) { return this.purposes.find(item => item.id === purpose)?.hint ?? ''; }
  recommendedBasis(purpose: string) { return this.purposes.find(item => item.id === purpose)?.basis ?? ''; }
  basisLabel(basis: string) { return this.bases.find(([id]) => id === basis)?.[1] ?? ''; }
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
      if (!rows.length) this.error.set('Selecciona al menos una actividad que realiza tu negocio.');
      else if (rows.some(row => !row.basis || !row.retention.trim())) {
        this.error.set('Indica qué justifica cada actividad seleccionada y cuánto tiempo conservas sus datos.');
      } else if (!item.collection.trim() || !item.recipients.trim()) {
        this.error.set('Indica qué datos recoges y quién tiene acceso a ellos.');
      } else if (!this.transfer[audience]) {
        this.error.set('Responde si tu negocio envía datos o permite el acceso desde otro país.');
      } else if (this.transfer[audience] === 'yes' && (!this.transferDetails[audience].countries.trim()
        || !this.transferDetails[audience].measures.trim())) {
        this.error.set('Completa los países y las medidas de protección que aplica tu negocio.');
      } else if (rows.some(row => row.purpose === 'other') && !item.otherInformation.trim()) {
        this.error.set('Describe la otra actividad que seleccionaste.');
      }
    }
    if (!this.error()) this.goToStep(this.step + 1);
  }
  goToStep(step: number) {
    if (step !== 3) this.resetPreview();
    this.step = step;
    this.error.set('');
    globalThis.requestAnimationFrame?.(() => this.stepHeading()?.nativeElement.focus());
  }
  purposeLabel(purpose: string) { return this.purposes.find(item => item.id === purpose)?.label ?? purpose; }
  hasAdditional(audience: Audience) {
    return this.purposes.some(p => p.audience !== audience && this.selection()[audience].includes(p.id));
  }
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
    this.run(this.api.save(input), result => {
      this.applySavedDraft(input.revision, result);
      this.notice.set('Borrador guardado. Puedes continuar ahora o volver a Privacidad.');
    }, true);
  }
  review(input: PrivacyDraft) {
    this.run(this.api.preview(input.fields), result => { this.preview.set(result); this.publishedConfirmed = false; });
  }
  publish(input: PrivacyDraft, preview: PrivacyPreview) {
    if (this.step !== 3 || this.draftConflict() || this.busy() || !this.publishedConfirmed || this.preview() !== preview) return;
    const copy = structuredClone(input);
    const confirmed = this.publishedConfirmed;
    this.run(this.api.save(copy).pipe(switchMap(saved => {
      this.applySavedDraft(copy.revision, saved);
      return this.api.publish(saved.revision!, preview.hash, confirmed);
    })), result => {
      this.resetPreview();
      this.draft.set(null);
      this.pendingDraft.set(false);
      this.currentPublication.set(result.version);
      this.published.set(result.version);
      this.setLink(result.publicId);
      this.refresh();
      this.loadHistory(0);
      this.focusSection('avisos-publicados');
    }, true);
  }
  private applySavedDraft(previousRevision: string | null, saved: PrivacyDraft) {
    this.setDraft(saved, true);
    if (saved.revision !== previousRevision) this.pendingDraft.set(true);
    this.editorDirty.set(false);
  }
  loadHistory(before: number) {
    this.api.history(before).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: items => {
        this.history.set(items);
        this.historyOlderPage = before > 0;
        this.hasMoreHistory = items.length === 30;
        this.historyCursor = items.at(-1)?.version ?? 0;
      }, error: (error: unknown) => this.error.set(privacyError(error)),
    });
  }
  openNotice(version: number, audience: 'users' | 'both' = 'both') {
    this.run(this.api.notice(version), doc => {
      this.visibleLegal.set(null);
      this.noticeAudience = audience;
      this.visibleNotice.set(doc);
      this.focusSection('lectura-aviso');
    });
  }
  openLegal(id: number) {
    this.run(this.api.legal(id), doc => {
      this.visibleNotice.set(null);
      this.visibleLegal.set(doc);
      this.focusSection('lectura-aviso');
    });
  }
  closeDocument() {
    this.visibleNotice.set(null);
    this.visibleLegal.set(null);
    if (this.route?.snapshot.queryParamMap.has('aviso')) {
      void this.router?.navigate([], { relativeTo: this.route, queryParams: { aviso: null }, queryParamsHandling: 'merge',
        preserveFragment: true, replaceUrl: true });
    }
    this.error.set('');
    this.notice.set('');
    this.focusSection(this.published() ? 'avisos-publicados' : 'mis-avisos');
  }
  async copyPublicLink(input: HTMLInputElement) {
    this.copyFeedback.set('');
    try {
      await navigator.clipboard.writeText(this.buyerLink());
      this.copyFeedback.set('Enlace público copiado.');
    } catch {
      input.focus();
      input.select();
      this.copyFeedback.set('Enlace seleccionado. Puedes copiarlo con el menú del dispositivo o con Ctrl+C.');
    }
  }
  receive(id: number, policy: boolean) {
    this.run(this.api.receive(id, policy), () => { this.notice.set('Recepción registrada.'); this.refresh(); });
  }
  loadEvidence(page: number) {
    const own = this.ownEvidence;
    this.run(this.api.evidence(page, own), items => { this.evidencePage = page; this.evidence.set(items); this.evidenceLoaded.set(true); });
  }
  identify(row: PrivacyEvidence) {
    if (row.kind === 'NoticeReceived') this.openNotice(row.documentId);
    else this.openLegal(row.documentId);
  }
  private setLink(id: string | null) { this.buyerLink.set(id ? new URL(`/aviso-privacidad/${id}`, location.origin).href : ''); }
  private run<T>(request: Observable<T>, next: (data: T) => void, watchDraft = false) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next, error: (error: unknown) => {
        if (watchDraft && privacyErrorCode(error) === 'PRIVACY_DRAFT_STALE') this.draftConflict.set(true);
        else this.error.set(privacyError(error));
      } });
  }
}
