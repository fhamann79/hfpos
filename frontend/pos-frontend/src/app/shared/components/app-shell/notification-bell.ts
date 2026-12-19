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
        <h2>Notificaciones</h2>
        @if (unavailable()) { <p role="status">No se pudieron cargar las notificaciones.</p> }
        @for (item of data()?.items ?? []; track item.key) {
          <article>
            <small>{{ labels[item.category] }}{{ item.resolved ? ' · Atendida' : '' }}{{ !item.read ? ' · Sin leer' : '' }}</small>
            <a [routerLink]="['/', item.destination]" (click)="mark(item); panel.hide()">{{ item.title }}</a>
            @if (item.dueAt && !item.resolved) { <small>Objetivo: {{ item.dueAt | date:'dd/MM/yyyy' }}</small> }
            @if (!item.read) { <button pButton text type="button" title="Marcar como leída" aria-label="Marcar como leída"
              [disabled]="pending().has(item.key)" (click)="mark(item)"><i class="pi pi-check" aria-hidden="true"></i></button> }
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
    h2 { margin-block: 0 .5rem; font-size: 1.05rem; }
    article { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: .3rem;
      padding-block: .65rem; border-block-end: 1px solid var(--p-content-border-color, #cbd5e1); margin-block-end: .4rem; }
    article small { grid-column: 1; }
    article > a { grid-column: 1; min-inline-size: 0; overflow-wrap: anywhere; }
    article > button { grid-column: 2; grid-row: 1 / span 2; inline-size: 2.25rem; block-size: 2.25rem; padding: 0; }
  `,
})
export class NotificationBell implements OnInit {
  private readonly api = inject(PrivacyApi);
  private readonly destroy = inject(DestroyRef);
  readonly open = signal(false);
  readonly data = signal<NotificationPage | null>(null);
  readonly unavailable = signal(false);
  readonly pending = signal(new Set<string>());
  readonly labels = { information: 'Información', pendingAction: 'Acción', activationRequirement: 'Requisito de activación' };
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
  private apply(data: NotificationPage) { this.data.set(data); this.unavailable.set(false); }
  private removePending(key: string) { this.pending.update(keys => new Set([...keys].filter(k => k !== key))); }
}
