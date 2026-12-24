import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PrivacyApi, PrivacyFields } from './privacy-api';
import { PrivacyPage } from './privacy-page';

describe('assisted notice template', () => {
  it('protects unsaved edits when a notification opens a different section', () => {
    const fragment = new Subject<string>();
    const queryParamMap = convertToParamMap({});
    const api = { self: () => of({ canManage: false, policy: null, notice: null }), history: () => of([]) };
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { fragment, queryParamMap: of(queryParamMap), snapshot: { queryParamMap } } },
      { provide: PrivacyApi, useValue: api },
    ] });
    const page = TestBed.runInInjectionContext(() => new PrivacyPage());
    page.ngOnInit();
    const blank = { collection: '', recipients: '', transfers: '', otherInformation: '' };
    const draft = { revision: null, fields: { controllerName: 'Synthetic', rightsContact: '',
      users: { ...blank }, buyers: { ...blank }, purposes: [] } };
    page.draft.set(draft);
    page.clearPreview();
    fragment.next('regularizacion');
    expect(page.confirmClose()).toBe(true);
    page.cancelClose();
    expect(page.draft()).toBe(draft);
    fragment.next('constancias');
    page.closeEditor();
    expect(page.draft()).toBeNull();
  });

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
    button('Configurar avisos').click();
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
    expect(host.textContent).not.toContain('Describe la otra actividad');
    for (const [index, purpose, example] of [
      [0, 'sale', 'Hasta completar la entrega solicitada.'],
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
      buyers: expect.objectContaining({ transfers: 'En sus operaciones propias, el negocio no envía estos datos ni permite su acceso desde otro país.', otherInformation: '' }),
    }));
    expect(api.draft).toHaveBeenCalledTimes(2); // Overview and explicit opening of the latest draft.
    expect(api.history).toHaveBeenCalledTimes(1);
    expect(api.self).toHaveBeenCalledTimes(1);
    expect(api.preview).toHaveBeenCalledTimes(1);
    expect(api.link).not.toHaveBeenCalled();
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

  it('does not discard local work on a conflict without confirming a successful reload', () => {
    const audience = { collection: '', recipients: '', transfers: '', otherInformation: '' };
    const stored = { revision: 'r2', fields: { controllerName: 'Vigente', rightsContact: 'Contact',
      buyers: { ...audience }, users: { ...audience }, purposes: [] } };
    const local = structuredClone(stored);
    local.revision = 'r1';
    local.fields.controllerName = 'Local sin guardar';
    const api = { draft: vi.fn(() => of(stored)), link: vi.fn(() => of({ publicId: null })),
      save: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'PRIVACY_DRAFT_STALE' } }))) };
    TestBed.configureTestingModule({ providers: [{ provide: PrivacyApi, useValue: api }] });
    const page = TestBed.runInInjectionContext(() => new PrivacyPage());
    page.draft.set(local);
    page.save(local);
    expect(page.draftConflict()).toBe(true);
    page.loadDraft();
    expect(api.draft).not.toHaveBeenCalled();
    expect(page.draft()).toBe(local);
    page.confirmDraftReload.set(true);
    page.loadDraft();
    expect(page.draft()).toBe(stored);
    expect(page.draftConflict()).toBe(false);
    expect(page.confirmDraftReload()).toBe(false);
  });

  it('keeps legacy transfer text visible but requires an explicit answer and both affirmative details', () => {
    const legacy = 'Texto anterior, sin clasificación';
    const audience = { collection: 'Datos', recipients: 'Personal', transfers: legacy, otherInformation: '' };
    const draft = { revision: 'r1', fields: { controllerName: 'Negocio', rightsContact: 'Contacto',
      buyers: { ...audience }, users: { ...audience },
      purposes: [{ audience: 'buyers' as const, purpose: 'sale', basis: 'contract', retention: 'Al entregar' }] } };
    const api = { save: vi.fn(), draft: () => of(draft), link: () => of({ publicId: null }) };
    TestBed.configureTestingModule({ providers: [{ provide: PrivacyApi, useValue: api }] });
    const page = TestBed.runInInjectionContext(() => new PrivacyPage());
    page.loadDraft();
    page.step = 1;
    expect(page.transfer.buyers).toBe('');
    expect(page.transferDetails.buyers.prior).toBe(legacy);
    page.nextStep(draft);
    expect(page.step).toBe(1);
    page.chooseTransfer(draft.fields, 'buyers', 'yes');
    page.transferDetails.buyers.countries = 'País sintético';
    page.updateTransfer(draft.fields, 'buyers');
    page.nextStep(draft);
    expect(page.step).toBe(1);
    expect(draft.fields.buyers.transfers).toBe(legacy);
    page.save(draft);
    expect(page.error()).toContain('Antes de guardar');
    page.chooseTransfer(draft.fields, 'buyers', '');
    page.save(draft);
    expect(api.save).not.toHaveBeenCalled();
    page.chooseTransfer(draft.fields, 'buyers', 'yes');
    page.transferDetails.buyers.measures = 'Medida declarada';
    page.updateTransfer(draft.fields, 'buyers');
    page.nextStep(draft);
    expect(page.step).toBe(2);
    expect(draft.fields.buyers.transfers).toBe('Operaciones propias del negocio.\nPaíses: País sintético\nMedidas de protección: Medida declarada');
  });
  it('ends the editor only after a real publication response and retains links to the published version', async () => {
    const blank = { collection: '', recipients: '', transfers: '', otherInformation: '' };
    const draft = { revision: 'r1', pendingPublication: true, fields: { controllerName: 'Synthetic shop', rightsContact: 'synthetic',
      users: { ...blank }, buyers: { ...blank }, purposes: [] } };
    const preview = { usersText: 'Users notice', buyersText: 'Buyers notice', hash: 'preview' };
    const result = { version: { version: 5, publishedAt: '2026-12-20T12:00:00Z' }, publicId: 'synthetic' };
    const publish = new Subject<typeof result>();
    const api = {
      self: vi.fn(() => of({ canManage: true, policy: null, notice: null, canReadEvidence: false })),
      history: vi.fn(() => of([])), draft: vi.fn(() => of(draft)), save: vi.fn(() => of(draft)),
      publish: vi.fn(() => publish),
      notice: vi.fn(() => of({ ...result.version, usersText: 'Published internal', buyersText: 'Published public' })),
    };
    TestBed.configureTestingModule({ imports: [PrivacyPage], providers: [
      provideRouter([]), { provide: PrivacyApi, useValue: api },
    ] });
    const fixture = TestBed.createComponent(PrivacyPage);
    fixture.autoDetectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const page = fixture.componentInstance;
    const button = (label: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === label)!;
    button('Continuar borrador').click();
    page.goToStep(3);
    page.preview.set(preview);
    page.publishedConfirmed = true;
    fixture.detectChanges();
    button('Atrás').click();
    fixture.detectChanges();
    expect(page.step).toBe(2);
    expect(page.preview()).toBeNull();
    expect(page.publishedConfirmed).toBe(false);
    expect(button('Publicar ambos avisos')).toBeUndefined();
    expect(button('Continuar')).toBeDefined();
    page.goToStep(3);
    page.preview.set(preview);
    page.publishedConfirmed = true;
    fixture.detectChanges();
    button('Publicar ambos avisos').click();
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Avisos publicados correctamente');
    expect(page.draft()).not.toBeNull();
    publish.next(result);
    publish.complete();
    await fixture.whenStable();
    expect(host.textContent).toContain('Avisos publicados correctamente');
    expect(host.textContent).toContain('Versión 5');
    expect(page.draft()).toBeNull();
    expect(page.buyerLink()).toContain('/aviso-privacidad/synthetic');
    button('Ver aviso interno').click();
    await fixture.whenStable();
    expect(api.notice).toHaveBeenCalledWith(5);
    expect(host.textContent).toContain('Published internal');
    expect(host.textContent).not.toContain('Published public');
  });

  it('retains old supplemental notes without requiring another activity and excludes inactive new descriptions', () => {
    const buyers = { collection: 'Contact', recipients: 'Staff', transfers: '', otherInformation: 'Old note' };
    const draft = { revision: 'r1', fields: { controllerName: 'Synthetic', rightsContact: 'synthetic',
      buyers, users: { ...buyers }, purposes: [] } };
    TestBed.configureTestingModule({ providers: [{ provide: PrivacyApi, useValue: { draft: () => of(draft) } }] });
    const page = TestBed.runInInjectionContext(() => new PrivacyPage());
    page.loadDraft();
    page.choose(draft.fields, 'buyers', ['other']);
    expect(buyers.otherInformation).toBe('Old note');
    buyers.otherInformation = 'Temporary description';
    page.choose(draft.fields, 'buyers', ['sale']);
    expect(buyers.otherInformation).toBe('Old note');
    page.choose(draft.fields, 'buyers', ['sale', 'other']);
    expect(buyers.otherInformation).toBe('Temporary description');
  });
});
