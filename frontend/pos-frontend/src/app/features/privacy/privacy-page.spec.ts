import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { PrivacyApi, PrivacyFields } from './privacy-api';
import { PrivacyPage } from './privacy-page';

describe('assisted notice template', () => {
  it('stabilizes the real editor after loading, selecting purposes and previewing without repeat requests', async () => {
    const blank = { collection: '', recipients: '', transfers: '', otherInformation: '' };
    const draft = { revision: null, fields: { controllerName: 'Synthetic shop', rightsContact: '',
      users: { ...blank }, buyers: { ...blank }, purposes: [] } };
    const api = {
      self: vi.fn(() => of({ canManage: true, policy: null, notice: null, canReadEvidence: false })),
      history: vi.fn(() => of([])), draft: vi.fn(() => of(draft)), link: vi.fn(() => of({ publicId: null })),
      preview: vi.fn(() => of({ usersText: 'Users notice', buyersText: 'Buyers notice', hash: 'preview' })),
    };
    TestBed.configureTestingModule({ imports: [PrivacyPage], providers: [
      provideRouter([]), { provide: PrivacyApi, useValue: api },
    ] });
    const fixture = TestBed.createComponent(PrivacyPage);
    fixture.autoDetectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const button = (label: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === label)!;
    button('Editar borrador').click();
    await fixture.whenStable();
    const step = () => host.querySelector('[data-testid="privacy-wizard-step"]')?.textContent;
    const input = (node: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      node.value = value;
      node.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const select = (node: HTMLSelectElement, value: string) => {
      node.value = value;
      node.dispatchEvent(new Event('change', { bubbles: true }));
    };
    expect(step()).toContain('Datos del negocio');
    input(host.querySelectorAll<HTMLInputElement>('fieldset input[pInputText]')[1], 'privacidad@test.local');
    button('Continuar').click();
    await fixture.whenStable();
    expect(step()).toContain('Actividades con clientes');
    const retained = fixture.componentInstance.selection().users;
    fixture.detectChanges();
    expect(fixture.componentInstance.selection().users).toBe(retained);
    for (const [index, purpose, example] of [
      [2, 'sale', 'Hasta completar la entrega solicitada.'],
      [0, 'accounts', 'Mientras la cuenta esté activa.'],
    ] as const) {
      host.querySelectorAll<HTMLInputElement>('fieldset input[type="checkbox"]')[index].click();
      await fixture.whenStable();
      const [basis, transfers] = host.querySelectorAll<HTMLSelectElement>('fieldset select');
      expect(basis.value).toBe('');
      expect(transfers.value).toBe('');
      button('Continuar').click();
      await fixture.whenStable();
      expect(step()).not.toContain('Revisión');
      select(basis, 'contract');
      select(transfers, 'no');
      button(`Usar si aplica: ${example}`).click();
      const [, collection, recipients] = host.querySelectorAll<HTMLTextAreaElement>('fieldset textarea');
      input(collection, 'Datos de contacto que entrega la persona.');
      input(recipients, 'Personal autorizado del negocio.');
      button('Continuar').click();
      await fixture.whenStable();
      expect(draft.fields.purposes).toEqual(expect.arrayContaining([expect.objectContaining({ purpose, retention: example })]));
    }
    expect(step()).toContain('Revisión');
    button('Vista previa').click();
    await fixture.whenStable();
    expect(host.textContent).toContain('Buyers notice');
    expect(api.preview).toHaveBeenCalledWith(expect.objectContaining({
      buyers: expect.objectContaining({ transfers: 'No realizamos transferencias internacionales de estos datos.', otherInformation: '' }),
    }));
    for (const spy of Object.values(api)) expect(spy).toHaveBeenCalledTimes(1);
  });
  it('keeps suggested bases and retention unselected and invalidates a prior preview when an audience changes', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PrivacyApi, useValue: {} }] });
    const page = TestBed.runInInjectionContext(() => new PrivacyPage());
    const blank = { collection: '', recipients: '', transfers: '', otherInformation: '' };
    const data: PrivacyFields = { controllerName: 'Synthetic shop', rightsContact: '', users: { ...blank },
      buyers: { ...blank }, purposes: [{ audience: 'users', purpose: 'accounts', basis: 'contract', retention: 'Chosen by admin' }] };
    page.preview.set({ usersText: 'Old users', buyersText: 'Old buyers', hash: 'Old' });
    page.publishedConfirmed = true;
    page.choose(data, 'buyers', ['sale', 'invoice']);
    expect(data.purposes).toEqual([
      { audience: 'users', purpose: 'accounts', basis: 'contract', retention: 'Chosen by admin' },
      { audience: 'buyers', purpose: 'sale', basis: '', retention: '' },
      { audience: 'buyers', purpose: 'invoice', basis: '', retention: '' },
    ]);
    expect(page.suggest('invoice')).toContain('No lo apliques a todos los datos');
    expect(page.preview()).toBeNull();
    expect(page.publishedConfirmed).toBe(false);
  });
});
