import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PlatformApi } from '../../modules/platform/platform-api.service';
import { PlatformPrivacy } from './platform-privacy';
import { PrivacyApi, PrivacyPlatformStatus } from './privacy-api';

describe('platform enrollment guidance', () => {
  const pending: PrivacyPlatformStatus = {
    firstActivationPending: true,
    communicatedAt: null,
    readyForActivation: false,
    representation: {
      id: 8, userId: 2, username: 'representante.sintetico', reference: 'Referencia sintética',
      ownOperation: false, handoffComplete: true, custodyVerified: false, contractualOnly: true,
      documentsComplete: true,
    },
    candidates: [],
    initialAdminPasswordReady: true,
    separateInitialAdmin: true,
    companyName: 'Comercio sintético',
    initialAdminUsername: 'administrador.sintetico',
  };
  const ready: PrivacyPlatformStatus = {
    ...pending,
    readyForActivation: true,
    representation: { ...pending.representation!, custodyVerified: true },
  };
  const api = {
    custody: vi.fn(),
    platformStatus: vi.fn(),
  };

  beforeEach(() => {
    api.custody.mockReset().mockReturnValue(of(undefined));
    api.platformStatus.mockReset().mockReturnValue(of(pending));
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 7 }) } } },
      { provide: PrivacyApi, useValue: api },
      { provide: PlatformApi, useValue: {} },
    ] });
  });

  it('prioritizes custody, keeps exceptional actions closed and offers activation after successful refresh', () => {
    const fixture = TestBed.createComponent(PlatformPrivacy);
    fixture.detectChanges();
    const main: HTMLElement = fixture.nativeElement;
    const next = main.querySelector('.enrollment-next');
    expect(next?.textContent).toContain('Confirmar identidad y entrega');
    expect(next?.textContent).not.toContain('Activar empresa');
    expect(main.querySelector<HTMLDetailsElement>('details.enrollment-exceptions')?.open).toBe(false);

    const page = fixture.componentInstance;
    page.custody(8);
    expect(api.custody).not.toHaveBeenCalled();
    api.platformStatus.mockReturnValue(of(ready));
    page.custodyRef = 'Entrega verificada';
    page.custodyVerified = true;
    page.custody(8);
    fixture.detectChanges();

    expect(api.custody).toHaveBeenCalledWith(7, 8, 'Entrega verificada', true);
    expect(next?.textContent).toContain('Identidad y entrega confirmadas.');
    expect(next?.textContent).toContain('Activar empresa');
  });

  it('keeps the custody success and asks to refresh when the saved change was not reloaded', () => {
    const fixture = TestBed.createComponent(PlatformPrivacy);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    api.platformStatus.mockReturnValue(throwError(() => new Error('Synthetic network failure')));
    page.custodyRef = 'Entrega verificada';
    page.custodyVerified = true;
    page.custody(8);
    fixture.detectChanges();

    const next = (fixture.nativeElement as HTMLElement).querySelector('.enrollment-next');
    expect(next?.textContent).toContain('Identidad y entrega confirmadas.');
    expect(next?.textContent).toContain('Actualizar estado');
    expect(next?.textContent).not.toContain('Confirmar identidad y entrega');
    expect(next?.textContent).not.toContain('Activar empresa');
  });
});
