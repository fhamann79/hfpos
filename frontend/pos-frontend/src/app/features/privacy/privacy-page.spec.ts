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
    const selects = host.querySelectorAll<HTMLSelectElement>('select[multiple]');
    expect(selects.length).toBe(2);
    const retained = fixture.componentInstance.selection().users;
    fixture.detectChanges();
    expect(fixture.componentInstance.selection().users).toBe(retained);
    selects[1].options[2].selected = true;
    selects[1].dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.selection().buyers).toEqual(['sale']);
    expect(host.querySelector('select:not([multiple])')?.querySelector('option:checked')?.textContent).toBe('Seleccionar');
    button('Vista previa').click();
    await fixture.whenStable();
    expect(host.textContent).toContain('Buyers notice');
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
    expect(page.suggest('invoice')).toContain('no a todos los datos');
    expect(page.preview()).toBeNull();
    expect(page.publishedConfirmed).toBe(false);
  });
});
