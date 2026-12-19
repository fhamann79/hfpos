import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { NotificationItem, PrivacyApi } from '../../../features/privacy/privacy-api';
import { NotificationBell } from './notification-bell';

describe('notification bell', () => {
  it('updates the unread count without resolving an obligation', () => {
    const item: NotificationItem = { key: 'privacy:notice:1', category: 'pendingAction', title: 'Synthetic notice',
      destination: 'privacy', dueAt: null, resolved: false, read: false };
    const api = { read: vi.fn(() => of(undefined)), notifications: vi.fn()
      .mockReturnValueOnce(of({ items: [item], unread: 1, hasMore: false }))
      .mockReturnValueOnce(of({ items: [{ ...item, read: true }], unread: 0, hasMore: false })) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PrivacyApi, useValue: api }] });
    const bell = TestBed.runInInjectionContext(() => new NotificationBell());
    bell.load(1);
    expect(bell.data()?.unread).toBe(1);
    bell.mark(item);
    expect(api.read).toHaveBeenCalledExactlyOnceWith(item.key);
    expect(bell.data()?.unread).toBe(0);
    expect(bell.data()?.items[0].resolved).toBe(false);
  });
});
