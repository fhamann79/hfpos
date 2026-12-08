import { TestBed } from '@angular/core/testing';

beforeEach(() => sessionStorage.clear());
import { SimpleChange, provideZonelessChangeDetection, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthStore } from '../../../../core/stores/auth.store';
import { InventoryStock, InventoryStockPage, InventoryTransferProduct, StockStatus } from '../../models/inventory-stock.model';
import { InventoryService } from '../../services/inventory.service';
import { InventoryTransferCreateRequest, InventoryTransferDetail } from '../../models/inventory-transfer.model';
import { InventoryTransferPanel } from './inventory-transfer-panel';

const stock: InventoryStock = {
  productId: 9, productName: 'Mouse', categoryId: 1, categoryName: 'Accesorios',
  quantity: 5, minimumStock: 3, unitCost: 2, inventoryValue: 10,
  stockStatus: StockStatus.Ok, isActive: false,
};
const mouse = { ...stock, barcode: '000019', internalCode: 'SKU-009' };
const keyboard = { ...mouse, productId: 10, productName: 'Teclado', isActive: true };
const history = { items: [], page: 1, pageSize: 25, totalItems: 0, totalPages: 0 };
const detail: InventoryTransferDetail = {
  id: 12, requestId: 'test-id', wasAlreadyProcessed: false,
  sourceEstablishmentId: 1, sourceEstablishmentName: 'A',
  destinationEstablishmentId: 2, destinationEstablishmentName: 'B',
  createdByUserId: 4, createdByUsername: 'test', createdAt: '2026-09-29T12:00:00Z',
  businessDate: '2026-09-29', timeZoneIdSnapshot: 'America/Guayaquil',
  reference: null, notes: null, lineCount: 1, totalQuantity: 2, items: [],
};

describe('InventoryTransferPanel', () => {
  function configure() {
    const companyId = signal(1);
    const inventory = {
      getTransferDestinations: vi.fn(() => of([{ id: 1, name: 'A' }, { id: 2, name: 'B' }])),
      getTransfers: vi.fn(() => of(history)),
      getTransferById: vi.fn(() => of(detail)),
      getTransferProducts: vi.fn((_search: string | null, _take: number): Observable<InventoryTransferProduct[]> =>
        of([mouse, keyboard])),
      getStocks: vi.fn((_search: string | null, _id: number | null, _positive: boolean, _page: number, _size: number) =>
        of({ items: [stock], page: 1, pageSize: 1, totalItems: 1, totalPages: 1,
          summary: { totalProducts: 1, outOfStockProducts: 0, lowStockProducts: 0,
            inactiveProducts: 1, totalInventoryUnits: 5, totalInventoryValue: 10 } })),
      createTransfer: vi.fn((_payload: InventoryTransferCreateRequest) => of(detail)),
      resolveError: vi.fn(() => 'Stock insuficiente'),
    };
    TestBed.configureTestingModule({ imports: [InventoryTransferPanel], providers: [
      provideZonelessChangeDetection(), provideNoopAnimations(),
      { provide: InventoryService, useValue: inventory },
      { provide: AuthStore, useValue: {
        companyId, establishmentId: () => 1, companyTimeZoneId: () => 'America/Guayaquil',
      } },
    ] });
    return { inventory, companyId };
  }

  function setup(canWrite = true) {
    const { inventory, companyId } = configure();
    const panel = TestBed.runInInjectionContext(() => new InventoryTransferPanel());
    panel.canWrite = canWrite;
    panel.ngOnInit();
    return { panel, inventory, companyId };
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('debounces remote searches and keeps selected products outside the next result', () => {
    vi.useFakeTimers();
    const { panel, inventory } = setup();
    panel.searchProducts(1, 'mouse');
    vi.advanceTimersByTime(300);
    panel.changeProduct(panel.lines[0], mouse);
    panel.lines[0].quantity = 2;
    panel.addLine();
    const second = panel.lines[1];
    inventory.getTransferProducts.mockReturnValue(of([]));
    panel.searchProducts(second.id, '0');
    panel.searchProducts(second.id, ' 000019 ');
    expect(inventory.getTransferProducts).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(300);
    expect(inventory.getTransferProducts).toHaveBeenLastCalledWith('000019', 30);
    expect(inventory.getTransferProducts).toHaveBeenCalledTimes(2);
    expect(panel.searchState(second.id).results()).toEqual([]);
    expect(panel.searchState(second.id).status()).toContain('No se encontraron');
    expect(panel.selectedProducts().map(item => item.productId)).toEqual([9]);
    expect(panel.stockFor(9)).toBe(5);
    panel.destinationId = 2;
    panel.removeLine(second.id);
    expect(panel.validationMessage).toBeNull();
    panel.submit();
    expect(inventory.createTransfer).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ productId: 9, quantity: 2 }],
    }));
    panel.ngOnDestroy();
  });

  it('ignores stale responses immediately when a new search is scheduled', () => {
    vi.useFakeTimers();
    const { panel, inventory } = setup();
    const old = new Subject<InventoryTransferProduct[]>();
    const recent = new Subject<InventoryTransferProduct[]>();
    inventory.getTransferProducts.mockReturnValueOnce(old).mockReturnValueOnce(recent);
    panel.searchProducts(1, 'old');
    vi.advanceTimersByTime(300);
    panel.changeProduct(panel.lines[0], 'recent');
    panel.searchProducts(1, 'recent');
    old.next([]);
    old.complete();
    expect(panel.searchState(1).results()).toHaveLength(0);
    expect(panel.searchState(1).status()).toContain('Buscando');
    vi.advanceTimersByTime(300);
    recent.next([{ ...stock, productId: 25, barcode: null, internalCode: null }]);
    recent.complete();
    expect(panel.searchState(1).results().map(item => item.productId)).toEqual([25]);
    expect(panel.searchState(1).status()).toBe('1 resultado disponible');
    panel.ngOnDestroy();
  });

  it('reports lookup errors and ignores responses after destruction', () => {
    vi.useFakeTimers();
    const { panel, inventory } = setup();
    inventory.getTransferProducts.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    panel.searchProducts(1, 'failure');
    vi.advanceTimersByTime(300);
    expect(panel.searchState(1).status()).toBe('Stock insuficiente');
    const response = new Subject<InventoryTransferProduct[]>();
    inventory.getTransferProducts.mockReturnValueOnce(response);
    panel.searchProducts(1, 'pending');
    vi.advanceTimersByTime(300);
    panel.ngOnDestroy();
    response.next([]);
    response.complete();
    expect(panel.searchState(1).results()).toHaveLength(0);
  });

  it('discards an in-flight result when the authenticated scope changes', () => {
    vi.useFakeTimers();
    const { panel, inventory, companyId } = setup();
    const response = new Subject<InventoryTransferProduct[]>();
    inventory.getTransferProducts.mockReturnValueOnce(response);
    panel.searchProducts(1, 'SKU-009');
    vi.advanceTimersByTime(300);
    companyId.set(2);
    response.next([mouse]);
    expect(panel.searchState(1).results()).toEqual([]);
    panel.ngOnDestroy();
  });

  it('renders one named combobox per line and preserves the codes of a homonym selected by keyboard', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    const { inventory } = configure();
    const homonym = { ...mouse, productId: 12, internalCode: 'SKU-012', barcode: '000012', quantity: 7 };
    inventory.getTransferProducts.mockReturnValue(of([mouse, homonym]));
    const fixture = TestBed.createComponent(InventoryTransferPanel);
    try {
      fixture.componentRef.setInput('canWrite', true);
      fixture.detectChanges();
      const panel = fixture.componentInstance;
      const root: HTMLElement = fixture.nativeElement;
      const input = root.querySelector<HTMLInputElement>('#transfer-product-1')!;
      expect(input.getAttribute('role')).toBe('combobox');
      expect(root.querySelector('#' + input.getAttribute('aria-labelledby'))?.textContent).toBe('Producto 1');
      expect(root.querySelectorAll('.transfer-product input')).toHaveLength(1);
      input.focus();
      input.value = 'Mouse';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await vi.runAllTimersAsync();
      fixture.detectChanges();
      const option = root.querySelector('.p-autocomplete-option');
      expect(option?.textContent).toContain('000019');
      expect(option?.getAttribute('aria-labelledby')).toBe('transfer-option-1-9');
      expect(inventory.getTransferProducts).toHaveBeenCalledExactlyOnceWith('Mouse', 30);
      for (const code of ['ArrowDown', 'ArrowDown', 'Enter']) {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: code, code, bubbles: true }));
      }
      fixture.detectChanges();
      expect(panel.lines[0].productId).toBe(12);
      expect(input.value).toBe('Mouse (Inactivo)');
      const selectedCode = root.querySelector('#' + input.getAttribute('aria-describedby'))?.textContent;
      expect(selectedCode).toContain('SKU-012');
      expect(selectedCode).toContain('000012');
      expect(selectedCode).not.toContain('SKU-009');
      root.querySelector<HTMLButtonElement>('.transfer-lines-heading button')!.click();
      fixture.detectChanges();
      expect(root.querySelectorAll('.transfer-product input')).toHaveLength(2);
      expect(panel.stockFor(12)).toBe(7);
      expect(inventory.createTransfer).not.toHaveBeenCalled();
    } finally {
      try {
        // PrimeNG defers overlay alignment outside Angular's stability tracking.
        await vi.runAllTimersAsync();
      } finally {
        fixture.destroy();
      }
    }
  });

  it('ignores an older refresh and does not overwrite a fresher selection of the same ID', () => {
    vi.useFakeTimers();
    const { panel, inventory } = setup();
    const line = panel.lines[0];
    const page = (quantity: number): InventoryStockPage => ({
      items: [{ ...stock, quantity }], page: 1, pageSize: 1, totalItems: 1, totalPages: 1,
      summary: { totalProducts: 1, outOfStockProducts: 0, lowStockProducts: 0,
        inactiveProducts: 1, totalInventoryUnits: quantity, totalInventoryValue: 2 * quantity },
    });
    panel.searchProducts(line.id, 'Mouse');
    vi.advanceTimersByTime(300);
    panel.changeProduct(line, mouse);

    const older = new Subject<InventoryStockPage>();
    const latest = new Subject<InventoryStockPage>();
    const concurrent = new Subject<InventoryStockPage>();
    inventory.getStocks.mockReturnValueOnce(older).mockReturnValueOnce(latest).mockReturnValueOnce(concurrent);
    panel.ngOnChanges({ stockRevision: new SimpleChange(0, 1, false) });
    panel.ngOnChanges({ stockRevision: new SimpleChange(1, 2, false) });
    latest.next(page(4));
    latest.complete();
    older.next(page(1));
    older.complete();
    expect(panel.stockFor(9)).toBe(4);

    panel.ngOnChanges({ stockRevision: new SimpleChange(2, 3, false) });
    panel.changeProduct(line, 'Mouse');
    const newerProduct = { ...mouse, quantity: 8 };
    inventory.getTransferProducts.mockReturnValueOnce(of([newerProduct]));
    panel.searchProducts(line.id, 'Mouse');
    vi.advanceTimersByTime(300);
    panel.changeProduct(line, newerProduct);
    concurrent.next(page(2));
    concurrent.complete();
    expect(panel.lines[0].productId).toBe(9);
    expect(panel.stockFor(9)).toBe(8);
    panel.ngOnDestroy();
  });

  it('refreshes selected off-page stock by ID when the page signals a stock change', () => {
    const { panel, inventory } = setup();
    panel.destinationId = 2;
    panel.lines = [{ id: 1, productId: 9, quantity: 4 }];
    const requestId = panel.requestId;
    inventory.getTransferProducts.mockReturnValue(of([]));
    inventory.getStocks.mockReturnValue(of({ items: [{ ...stock, quantity: 3 }],
      page: 1, pageSize: 1, totalItems: 1, totalPages: 1,
      summary: { totalProducts: 1, outOfStockProducts: 0, lowStockProducts: 1,
        inactiveProducts: 1, totalInventoryUnits: 3, totalInventoryValue: 6 } }));
    panel.ngOnChanges({ stockRevision: new SimpleChange(0, 1, false) });
    expect(inventory.getStocks).toHaveBeenCalledWith(null, 9, false, 1, 1);
    expect(panel.stockFor(9)).toBe(3);
    expect(panel.validationMessage).toContain('supera');
    expect(panel.lines).toEqual([{ id: 1, productId: 9, quantity: 4 }]);
    expect(panel.requestId).toBe(requestId);
  });

  it('hides the transfer form without write permission and excludes the origin', () => {
    const { panel, inventory } = setup(false);
    expect(panel.validationMessage).toContain('permiso');
    panel.submit();
    expect(inventory.createTransfer).not.toHaveBeenCalled();
    expect(inventory.getTransferDestinations).not.toHaveBeenCalled();
    expect(inventory.getTransfers).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 25 }));
  });

  it('rejects invalid destination, empty lines, nonpositive quantity and duplicates', () => {
    const { panel, inventory } = setup();
    panel.selectedProducts.set([mouse, keyboard]);
    expect(panel.destinations()).toEqual([{ id: 2, name: 'B' }]);
    panel.destinationId = 1;
    expect(panel.validationMessage).toContain('destino');
    panel.submit();
    expect(panel.submitError()).toContain('destino');
    expect(inventory.createTransfer).not.toHaveBeenCalled();
    panel.destinationId = 2;
    panel.lines = [];
    expect(panel.validationMessage).toContain('producto');
    panel.lines = [{ id: 1, productId: 9, quantity: 0 }];
    expect(panel.validationMessage).toContain('mayor a cero');
    panel.lines[0].quantity = 6;
    expect(panel.validationMessage).toContain('supera');
    panel.lines[0].quantity = 2;
    panel.addLine();
    panel.lines[1].productId = 9;
    panel.lines[1].quantity = 1;
    expect(panel.validationMessage).toContain('repitas');
    panel.lines[1].productId = 10;
    expect(panel.validationMessage).toBeNull();
    expect(panel.productLabel(mouse)).toContain('Inactivo');
  });

  it('retains requestId on retry and rotates it for a new operation', () => {
    const { panel, inventory } = setup();
    panel.selectedProducts.set([mouse]);
    panel.destinationId = 2;
    panel.lines = [{ id: 1, productId: 9, quantity: 2 }];
    inventory.createTransfer.mockImplementation(() => throwError(() =>
      new HttpErrorResponse({ status: 409, error: { error: 'INVENTORY_TRANSFER_INSUFFICIENT_STOCK' } })));
    const requestId = panel.requestId;
    panel.submit();
    panel.submit();
    expect(inventory.createTransfer).toHaveBeenCalledTimes(2);
    expect(inventory.createTransfer.mock.calls[0]?.[0]?.requestId).toBe(requestId);
    expect(inventory.createTransfer.mock.calls[1]?.[0]?.requestId).toBe(requestId);
    expect(panel.submitError()).toBe('Stock insuficiente');
    panel.resetDraft();
    expect(panel.requestId).not.toBe(requestId);
  });

  it('refreshes stocks, kardex and paged history after success and exposes detail', () => {
    const { panel, inventory } = setup();
    panel.selectedProducts.set([mouse]);
    panel.destinationId = 2;
    panel.lines = [{ id: 1, productId: 9, quantity: 2 }];
    const transferred = vi.fn();
    panel.transferred.subscribe(transferred);
    panel.submit();
    expect(transferred).toHaveBeenCalledOnce();
    expect(inventory.getTransfers).toHaveBeenCalledTimes(2);
    expect(panel.detail()?.id).toBe(12);
    expect(panel.detailVisible).toBe(true);
    panel.loadTransfers(2, 10);
    expect(inventory.getTransfers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 10 }));
  });
});
