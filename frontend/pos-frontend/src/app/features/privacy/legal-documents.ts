import type { LegalDocument } from './privacy-api';

export type LegalSection = 'terms' | 'processingAgreement' | 'policy';

export const legalSections: ReadonlyArray<{ id: LegalSection; title: string }> = [
  { id: 'terms', title: 'Términos del servicio' },
  { id: 'processingAgreement', title: 'Acuerdo de tratamiento' },
  { id: 'policy', title: 'Política de privacidad de HF One' },
];

export function downloadLegal(document: LegalDocument, section: LegalSection) {
  const text = document[section];
  if (!text) return;
  const href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = window.document.createElement('a');
  link.href = href;
  link.download = `hf-one-${section}-${document.version.replace(/[^a-zA-Z0-9._-]/g, '_')}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
