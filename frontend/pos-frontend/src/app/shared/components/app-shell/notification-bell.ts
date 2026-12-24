import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PopoverModule } from 'primeng/popover';
import { EMPTY, catchError, exhaustMap, interval, startWith, tap } from 'rxjs';
import { NotificationItem, NotificationPage, PrivacyApi } from '../../../features/privacy/privacy-api';

@Component({
  selector: 'app-notification-bell', standalone: true, imports: [DatePipe, RouterLink, ButtonModule, PopoverModule],
  template: `
    <button pButton type="button" text class="bell" title="Notificaciones" aria-haspopup="dialog"
      [attr.aria-expanded]="open()" [attr.aria-label]="'Notificaciones, ' + (data()?.unread ?? 0) + ' sin leer'"
      (click)="panel.toggle($event)">
      <i class="pi pi-bell" aria-hidden="true"></i>
      @if (data()?.unread; as unread) { <span class="badge" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span> }
    </button>
    <p-popover #panel appendTo="body" styleClass="hf-notifications-popover" (onShow)="open.set(true); load(1)" (onHide)="open.set(false)">
      <section class="tray" aria-label="Notificaciones">
        <header class="tray-header">
          <h2>Notificaciones</h2>
          @if (data(); as pageData) { <small>{{ pageData.unread }} sin leer</small> }
        </header>
        @if (unavailable()) { <p role="status">No se pudieron cargar las notificaciones.</p> }
        @for (item of data()?.items ?? []; track item.key) {
          <article [class.action-required]="item.category !== 'information' && !item.resolved">
            <small class="item-state">
              <span class="category">{{ item.resolved ? 'Atendida' : labels[item.category] }}</span>
              @if (!item.read) { <span>Sin leer</span> }
            </small>
            <h3>{{ item.title }}</h3>
            @if (item.dueAt && !item.resolved) { <small>Fecha objetivo {{ item.dueAt | date:'dd/MM/yyyy' }}</small> }
            <div class="item-actions">
              <a [routerLink]="['/', item.destination]" [fragment]="privacySection(item)"
                [queryParams]="privacyDocument(item)" (click)="mark(item); panel.hide()">{{ actionLabel(item) }}</a>
              @if (!item.read) {
                <button pButton text type="button" [disabled]="pending().has(item.key)" (click)="mark(item)">Marcar como leída</button>
              }
            </div>
          </article>
        } @empty { @if (!unavailable()) { <p>{{ data() ? 'No hay notificaciones.' : 'Cargando…' }}</p> } }
        @if (page > 1) { <button pButton type="button" text (click)="load(page - 1)">Anterior</button> }
        @if (data()?.hasMore) { <button pButton type="button" text (click)="load(page + 1)">Siguiente</button> }
        <a routerLink="/privacy" (click)="panel.hide()">Privacidad</a>
      </section>
    </p-popover>
  `,
  styles: `
    .bell { position: relative; inline-size: 2.65rem; block-size: 2.65rem; }
    .badge { position: absolute; top: 0; right: -.15rem; font-size: .7rem; background: #115e59; color: white;
      border-radius: 6px; padding: .1rem .25rem; min-inline-size: 1rem; text-align: center; }
    .tray { inline-size: min(20rem, 76vw); max-block-size: 65vh; overflow: auto; overflow-wrap: anywhere; }
    a { color: #08695e; text-decoration: underline; text-underline-offset: .15em; }
    .tray-header { display: flex; align-items: baseline; justify-content: space-between; gap: .5rem; flex-wrap: wrap; margin-block-end: .8rem; }
    h2 { margin: 0; font-size: 1.05rem; }
    h3 { margin: .4rem 0; font-size: .95rem; }
    article { border: 1px solid #dce3e7; border-radius: 6px; padding: .65rem; margin-block-end: .6rem; background: #f7fafb; }
    article.action-required { border-inline-start: 3px solid #087f70; background: #fff; }
    .item-state, .item-actions { display: flex; flex-wrap: wrap; gap: .35rem .75rem; align-items: center; }
    .category { color: #35515c; font-weight: 700; }
    .action-required .category { color: #08695e; }
    .item-actions { margin-block-start: .4rem; font-size: .875rem; }
    .item-actions button { padding: .35rem .4rem; color: #35515c; font: inherit; }
    .item-actions a { font-weight: 600; }
    .item-actions :focus-visible { outline: 2px solid #087f70; outline-offset: 2px; }
  `,
})
export class NotificationBell implements OnInit {
  private readonly api = inject(PrivacyApi);
  private readonly destroy = inject(DestroyRef);
  readonly open = signal(false);
  readonly data = signal<NotificationPage | null>(null);
  readonly unavailable = signal(false);
  readonly pending = signal(new Set<string>());
  readonly labels = { information: 'Información', pendingAction: 'Acción pendiente', activationRequirement: 'Requisito de activación' };
  page = 1;
  private requestId = 0;

  ngOnInit() {
    interval(90_000).pipe(startWith(0), exhaustMap(() => {
      const id = ++this.requestId;
      return this.api.notifications(this.page).pipe(
        catchError(() => { if (id === this.requestId) this.unavailable.set(true); return EMPTY; }),
        // Manual pagination takes precedence over an in-flight refresh.
        tap(data => {
          if (id === this.requestId) this.apply(data);
        }),
      );
    }), takeUntilDestroyed(this.destroy)).subscribe();
  }
  load(page: number) {
    const id = ++this.requestId;
    this.api.notifications(page).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: data => { if (id === this.requestId) { this.page = page; this.apply(data); } },
      error: () => { if (id === this.requestId) this.unavailable.set(true); },
    });
  }
  mark(item: NotificationItem) {
    if (item.read || this.pending().has(item.key)) return;
    this.pending.update(keys => new Set(keys).add(item.key));
    this.api.read(item.key).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.removePending(item.key); this.load(this.page); },
      error: () => { this.removePending(item.key); this.unavailable.set(true); },
    });
  }
  privacySection(item: NotificationItem): string | undefined {
    if (item.destination !== 'privacy') return undefined;
    if (item.key.startsWith('privacy:regularize-contract:')) return 'regularizacion';
    if (item.key.startsWith('privacy:regularize-users:')) return 'constancias';
    if (item.key === 'privacy:configure' || item.key.startsWith('privacy:published:')) return 'avisos-del-negocio';
    return 'mis-avisos';
  }
  privacyDocument(item: NotificationItem): { aviso: 'politica' | 'comercio' } | undefined {
    if (item.destination !== 'privacy') return undefined;
    if (item.key.startsWith('privacy:policy:')) return { aviso: 'politica' };
    if (item.key.startsWith('privacy:notice:')) return { aviso: 'comercio' };
    return undefined;
  }
  actionLabel(item: NotificationItem): string {
    if (item.destination === 'privacy') {
      if (item.key === 'privacy:configure') return 'Configurar avisos';
      if (item.key.startsWith('privacy:regularize-contract:')) return 'Ver pasos de regularización';
      if (item.key.startsWith('privacy:regularize-users:')) return 'Ver constancias';
      if (item.key.startsWith('privacy:published:')) return 'Ver publicación';
      if (this.privacyDocument(item)) return item.resolved ? 'Consultar documento' : 'Revisar y registrar recepción';
    }
    return 'Abrir detalle';
  }
  private apply(data: NotificationPage) { this.data.set(data); this.unavailable.set(false); }
  private removePending(key: string) { this.pending.update(keys => new Set([...keys].filter(k => k !== key))); }
}
