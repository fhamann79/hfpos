import { TestBed } from '@angular/core/testing';
import { PrivacyApi, PrivacyFields } from './privacy-api';
import { PrivacyPage } from './privacy-page';

describe('assisted notice template', () => {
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
