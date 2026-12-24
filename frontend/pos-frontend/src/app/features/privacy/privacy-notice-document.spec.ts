import { TestBed } from '@angular/core/testing';
import { PrivacyNoticeDocument, noticeHeading } from './privacy-notice-document';

describe('privacy notice presentation', () => {
  it('extracts the display heading and renders the stored notice as text', () => {
    const text = 'Aviso de privacidad para compradores\n\nResponsable del tratamiento: Comercio <Demo>\n\n'
      + 'Finalidades, bases y conservación:\n• Entregas.\n\nDestinatarios o categorías: <script>ejemplo</script>';
    expect(noticeHeading(text)?.business).toBe('Comercio <Demo>');
    const fixture = TestBed.createComponent(PrivacyNoticeDocument);
    fixture.componentRef.setInput('text', text);
    fixture.componentRef.setInput('omitHeading', true);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('[role=heading]')).toHaveLength(2);
    expect(host.textContent).toContain('<script>ejemplo</script>');
    expect(host.querySelector('script')).toBeNull();
  });

  it('shows historical text with an unrecognised format in full', () => {
    const text = 'Aviso anterior\n\nSe conserva toda la información.';
    const fixture = TestBed.createComponent(PrivacyNoticeDocument);
    fixture.componentRef.setInput('text', text);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('p').textContent).toBe(text);
  });
});
