import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { PrivacyApi, PublicPrivacyDocument } from './privacy-api';
import { privacyError } from './privacy-errors';
import { PrivacyNoticeDocument, noticeHeading } from './privacy-notice-document';

@Component({
  standalone: true, imports: [DatePipe, PrivacyNoticeDocument],
  template: `
    <main class="public-page">
      <header class="brand"><img src="/hf-one-logo.svg" alt="HF One" width="140" height="40" /></header>
      @if (document(); as notice) {
        <article>
          <header>
            @if (heading(); as commerce) {
              <p class="eyebrow">{{ commerce.title }}</p>
              <h1>{{ commerce.business }}</h1>
            } @else {
              <h1>{{ platform ? 'Política de privacidad de HF One' : 'Aviso de privacidad para compradores' }}</h1>
            }
            <p class="metadata">Versión {{ notice.version }} · Publicado el {{ notice.publishedAt | date:'dd/MM/yyyy' }}</p>
          </header>
          <app-privacy-notice-document [text]="notice.text" [omitHeading]="!!heading()" [headingLevel]="2" />
        </article>
      } @else {
        <h1>{{ platform ? 'Política de privacidad de HF One' : 'Aviso de privacidad para compradores' }}</h1>
        @if (error()) { <p role="alert">{{ error() }}</p> } @else { <p role="status">Cargando documento…</p> }
      }
    </main>
  `,
  styles: `
    :host { display: block; min-block-size: 100dvh; background: #f3f5f4; color: #253238; border-block-start: 4px solid #087f70; }
    .public-page { max-inline-size: 54rem; margin: auto; padding: clamp(1rem, 4vw, 3rem); }
    .brand { margin-block-end: 1.5rem; }
    .brand img { display: block; object-fit: contain; }
    article { padding: clamp(1rem, 4vw, 2.75rem); background: #fff; border: 1px solid #dce3e0; border-radius: 8px; }
    article > header { border-block-end: 1px solid #dce3e0; padding-block-end: 1rem; margin-block-end: 1.5rem; }
    h1 { font-size: clamp(1.65rem, 4.5vw, 2.5rem); margin: .35rem 0 .6rem; overflow-wrap: anywhere; }
    .eyebrow { margin: 0; color: #176340; font-weight: 600; }
    .metadata { margin: 0; color: #4d5e56; font-size: .9rem; }
  `,
})
export class PrivacyBuyers implements OnInit {
  private readonly api = inject(PrivacyApi);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  readonly document = signal<PublicPrivacyDocument | null>(null);
  readonly error = signal('');
  readonly platform = this.route.snapshot.data['platform'] === true;
  readonly heading = computed(() => this.platform ? null : noticeHeading(this.document()?.text ?? ''));
  ngOnInit() {
    const request = this.platform ? this.api.publicPolicy() : this.api.buyers(this.route.snapshot.paramMap.get('id') ?? '');
    request.pipe(takeUntilDestroyed(this.destroy))
      .subscribe({ next: doc => this.document.set(doc), error: (error: unknown) => this.error.set(privacyError(error)) });
  }
}
