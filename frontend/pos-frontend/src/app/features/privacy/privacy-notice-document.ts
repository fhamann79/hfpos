import { Component, computed, input } from '@angular/core';

const sectionPrefixes = [
  'Finalidades, bases y conservación:',
  'Datos, origen y forma de obtención:',
  'Destinatarios o categorías:',
  'Transferencias, países y garantías, si aplican:',
  'Información complementaria:',
];

export function noticeHeading(text: string): { title: string; business: string } | null {
  const [title, blank, responsible] = text.split(/\r?\n/, 4);
  const prefix = 'Responsable del tratamiento: ';
  if (!['Aviso de privacidad para compradores', 'Aviso de privacidad para usuarios'].includes(title)
    || blank !== '' || !responsible?.startsWith(prefix)) return null;
  return { title, business: responsible.slice(prefix.length) };
}

@Component({
  selector: 'app-privacy-notice-document',
  template: `
    <div class="document">
      @for (block of blocks(); track $index) {
        @if (block.heading) { <p class="section-heading" role="heading" [attr.aria-level]="headingLevel()">{{ block.heading }}</p> }
        @if (block.body) { <p>{{ block.body }}</p> }
      }
    </div>
  `,
  styles: `
    :host { display: block; min-inline-size: 0; }
    .document { color: #253238; line-height: 1.65; overflow-wrap: anywhere; }
    .section-heading { font-weight: 700; margin: 1.35rem 0 .35rem; font-size: 1rem; color: #176340; }
    p { margin: 0 0 .9rem; white-space: pre-wrap; }
    p:last-child { margin-block-end: 0; }
  `,
})
export class PrivacyNoticeDocument {
  readonly text = input.required<string>();
  readonly headingLevel = input(4);
  readonly omitHeading = input(false);
  readonly blocks = computed(() => {
    const text = this.text();
    const heading = noticeHeading(text);
    if (!heading) return [{ heading: '', body: text }];
    const blocks: { heading: string; body: string }[] = [];
    const lines = text.split(/\r?\n/);
    if (this.omitHeading()) lines.splice(0, 2);
    for (const line of lines) {
      const prefix = sectionPrefixes.find(value => line === value || line.startsWith(value + ' '));
      if (prefix) {
        blocks.push({ heading: prefix, body: line.slice(prefix.length).trimStart() });
      } else if (!blocks.length) {
        blocks.push({ heading: '', body: line });
      } else {
        const current = blocks[blocks.length - 1];
        current.body += (current.body ? '\n' : '') + line;
      }
    }
    return blocks.map(block => ({ ...block, body: block.body.trim() }));
  });
}
