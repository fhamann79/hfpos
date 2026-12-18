import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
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
import { privacyError } from './privacy-errors';

const purposes = [
  { id: 'accounts', label: 'Cuentas y acceso', hint: 'Evalúa ejecución contractual. Distingue la cuenta activa de respaldos y reclamaciones justificadas.' },
  { id: 'security', label: 'Seguridad y trazabilidad', hint: 'Evalúa interés legítimo documentado. Define la ventana necesaria para detectar e investigar incidentes.' },
  { id: 'sale', label: 'Compras y entregas', hint: 'Evalúa ejecución contractual. Distingue la ejecución, la gestión de reclamos y obligaciones legales que apliquen.' },
  { id: 'invoice', label: 'Facturación', hint: 'Evalúa obligación legal. El mínimo de siete años aplica a comprobantes alcanzados, no a todos los datos de clientes. Verifica el plazo y ámbito aplicables.' },
  { id: 'other', label: 'Otra finalidad', hint: 'Describe la finalidad y justifica la base y el criterio de conservación.' },
];
const bases = [
  ['contract', 'Ejecución contractual o medidas precontractuales'], ['law', 'Obligación legal'],
  ['interest', 'Interés legítimo documentado'], ['consent', 'Consentimiento específico obtenido por separado'],
  ['order', 'Orden judicial'], ['public', 'Misión de interés público o potestad pública'],
  ['vital', 'Intereses vitales'], ['source', 'Fuente accesible al público conforme a la ley'],
];
const evidenceLabels: Record<string, string> = {
  NoticeReceived: 'Recepción del aviso del comercio', PolicyReceived: 'Recepción de la política de HF One',
  DpaAccepted: 'Aceptación del acuerdo de tratamiento', TermsAccepted: 'Aceptación de términos',
};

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
  readonly purposes = purposes;
  readonly bases = bases;
  readonly evidenceLabels = evidenceLabels;
  readonly audiences = [
    { id: 'users', label: 'Usuarios' }, { id: 'buyers', label: 'Compradores (público)' },
  ] as const;
  readonly audienceFields: { id: keyof PrivacyAudience; label: string; limit: number }[] = [
    { id: 'collection', label: 'Datos, origen y forma de obtención', limit: 1000 },
    { id: 'recipients', label: 'Destinatarios o categorías', limit: 1000 },
    { id: 'transfers', label: 'Transferencias, lugares y garantías', limit: 1000 },
    { id: 'otherInformation', label: 'Información complementaria', limit: 2200 },
  ];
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
    this.run(this.api.draft(), result => this.setDraft(result));
    this.api.link().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => this.setLink(value.publicId), error: (error: unknown) => this.error.set(privacyError(error)),
    });
    this.clearPreview();
  }
  clearPreview() { this.preview.set(null); this.publishedConfirmed = false; }
  private setDraft(draft: PrivacyDraft) {
    this.selection.set({
      users: draft.fields.purposes.filter(row => row.audience === 'users').map(row => row.purpose),
      buyers: draft.fields.purposes.filter(row => row.audience === 'buyers').map(row => row.purpose),
    });
    this.draft.set(draft);
  }
  choose(fields: PrivacyFields, audience: 'users' | 'buyers', ids: string[]) {
    this.selection.update(selection => ({ ...selection, [audience]: ids }));
    fields.purposes = [...fields.purposes.filter(row => row.audience !== audience), ...ids.map(purpose =>
      fields.purposes.find(row => row.audience === audience && row.purpose === purpose)
      ?? { audience, purpose, basis: '', retention: '' })];
    this.clearPreview();
  }
  suggest(purpose: string) { return this.purposes.find(item => item.id === purpose)?.hint ?? ''; }
  purposeLabel(purpose: string) { return this.purposes.find(item => item.id === purpose)?.label ?? purpose; }
  save(input: PrivacyDraft) {
    this.run(this.api.save(input), result => { this.setDraft(result); this.notice.set('Borrador guardado.'); });
  }
  review(input: PrivacyDraft) {
    this.run(this.api.preview(input.fields), result => { this.preview.set(result); this.publishedConfirmed = false; });
  }
  publish(input: PrivacyDraft, preview: PrivacyPreview) {
    const copy = structuredClone(input);
    const confirmed = this.publishedConfirmed;
    this.run(this.api.save(copy).pipe(switchMap(saved => {
      this.setDraft(saved);
      return this.api.publish(saved.revision!, preview.hash, confirmed);
    })), result => {
      this.clearPreview();
      this.setLink(result.publicId);
      this.refresh();
      this.loadHistory(0);
      this.notice.set(`Versión ${result.version.version} publicada.`);
    });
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
  private run<T>(request: Observable<T>, next: (data: T) => void) {
    this.busy.set(true); this.error.set(''); this.notice.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next, error: (error: unknown) => this.error.set(privacyError(error)) });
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
