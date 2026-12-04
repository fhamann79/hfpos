import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PermissionService } from '../../../../core/services/permission.service';
import { AuthStore } from '../../../../core/stores/auth.store';
import { ProductVatCategory } from '../../../../core/utils/vat-category';
import { CashSession } from '../../../cash-sessions/models/cash-session.model';
import { CashSessionService } from '../../../cash-sessions/services/cash-session.service';
import { CreditNoteService } from '../../../credit-notes/services/credit-note.service';
import { PosProduct } from '../../models/pos-product.model';
import { SaleListItem } from '../../models/sale-list-item.model';
import { Sale } from '../../models/sale.model';
import { SalePaymentMethod } from '../../models/sale-payment-method.model';
import { PosKeyboardService } from '../../services/pos-keyboard.service';
import { PosProductCatalogService } from '../../services/pos-product-catalog.service';
import { PosWorkstationService } from '../../services/pos-workstation.service';
import { PosWorkstationPage } from './pos-workstation-page';

describe('PosWorkstationPage void refresh', () => {
  const catalogService = {
    refreshCartProducts: vi.fn(() => of([] as PosProduct[])),
    getProductsWithStock: vi.fn(() => of({ products: [], inventoryAvailable: true })),
  };

  const workstationService = {
    sendSaleInvoiceEmail: vi.fn((_id: number, _payload: { requestId?: string; toEmail: string }) => of({})),
    voidSale: vi.fn(() => of({ id: 42, isVoided: true })),
    isBusinessError: vi.fn((error: HttpErrorResponse, code: string) => error.error?.error === code),
    resolveBusinessError: vi.fn(() => 'Debes abrir una caja para registrar la devolución de efectivo.'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: PermissionService, useValue: { hasPermission: () => true } },
        { provide: AuthStore, useValue: { companyTimeZoneId: () => 'America/Guayaquil', companyId: () => 1,
          establishmentId: () => 1, emissionPointId: () => 1, username: () => 'synthetic', me: () => ({ userId: '10' }) } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: PosProductCatalogService, useValue: catalogService },
        { provide: PosWorkstationService, useValue: workstationService },
        { provide: CreditNoteService, useValue: {} },
        { provide: CashSessionService, useValue: {} },
        { provide: PosKeyboardService, useValue: {} },
        { provide: MessageService, useValue: { add: vi.fn() } },
      ],
    });
  });

  it('retries the pinned invoice payload and requires a separate action after definite rejection', () => {
    workstationService.sendSaleInvoiceEmail
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({
        status: 502, error: { error: 'SALE_INVOICE_EMAIL_SEND_FAILED' },
      })));
    const component = TestBed.runInInjectionContext(() => new PosWorkstationPage());
    component.invoiceEmailSale.set({ id: 42 } as Sale);
    component.sendInvoiceEmail({ toEmail: 'original@example.test', message: 'original' });
    expect(component.invoiceEmailAction()).toBe('retry');
    component.sendInvoiceEmail({ toEmail: 'edited@example.test', message: 'edited' });
    expect(component.invoiceEmailAction()).toBe('new');
    const first = workstationService.sendSaleInvoiceEmail.mock.calls[0][1];
    expect(workstationService.sendSaleInvoiceEmail.mock.calls[1][1]).toEqual(first);
    component.newInvoiceEmail();
    expect(workstationService.sendSaleInvoiceEmail).toHaveBeenCalledTimes(2);
    component.sendInvoiceEmail({ toEmail: 'edited@example.test', message: 'edited' });
    const next = workstationService.sendSaleInvoiceEmail.mock.calls[2][1];
    expect(next.requestId).not.toBe(first.requestId);
    expect(next.toEmail).toBe('edited@example.test');
  });

  it('adds and increases a zero-stock service but rejects physical zero stock and inactive services', () => {
    const component = TestBed.runInInjectionContext(() => new PosWorkstationPage());
    component.inventoryAvailable.set(true);
    const service: PosProduct = { id: 71, name: 'Synthetic service', price: 10,
      vatCategory: ProductVatCategory.Vat15, stock: 0, isActive: true, tracksInventory: false };
    expect(component.addProduct({ ...service, tracksInventory: true })).toBe(false);
    expect(component.addProduct({ ...service, isActive: false })).toBe(false);
    expect(component.addProduct(service)).toBe(true);
    expect(component.addProduct(service)).toBe(true);
    component.updateQuantity({ productId: service.id, quantity: 5 });
    expect(component.cart()[0].quantity).toBe(5);
    expect(component['findCartItemsExceedingStock']()).toEqual([]);
    component.inventoryAvailable.set(false);
    expect(component.addProduct(service)).toBe(false);
  });

  it('does not keep a stale nontracking exemption when cart refresh no longer authorizes the product', () => {
    const component = TestBed.runInInjectionContext(() => new PosWorkstationPage());
    component.inventoryAvailable.set(true);
    const service: PosProduct = { id: 71, name: 'Synthetic service', price: 10,
      vatCategory: ProductVatCategory.Vat15, stock: 0, isActive: true, tracksInventory: false };
    component.addProduct(service);
    component['refreshCartStock']();
    expect(component.cart()[0].product.isActive).toBe(false);
    expect(component.cart()[0].product.tracksInventory).toBe(true);
    expect(component['findCartItemsExceedingStock']()).toHaveLength(1);
  });

  it('refreshes sales, cash session and inventory after a successful void', () => {
    const component = TestBed.runInInjectionContext(() => new PosWorkstationPage());
    const loadProducts = vi.spyOn(component, 'loadProducts').mockImplementation(() => undefined);
    const loadCash = vi.spyOn(component, 'loadCurrentCashSession').mockImplementation(() => undefined);
    const loadSales = vi.spyOn(component, 'loadSales').mockImplementation(() => undefined);

    component.saleToVoid.set({
      id: 42,
      number: '001-001-000000042',
      paymentMethod: SalePaymentMethod.Cash,
    } as SaleListItem);
    component.voidVisible.set(true);

    component.confirmVoid('Error de cobro');

    expect(workstationService.voidSale).toHaveBeenCalledWith(42, { reason: 'Error de cobro' });
    expect(loadProducts).toHaveBeenCalledOnce();
    expect(loadCash).toHaveBeenCalledOnce();
    expect(loadSales).toHaveBeenCalledOnce();
    expect(component.voidVisible()).toBe(false);
    expect(component.saleToVoid()).toBeNull();
  });

  it('invalidates and refreshes the current cash session when close wins the race', () => {
    workstationService.voidSale.mockReturnValueOnce(throwError(() => new HttpErrorResponse({
      status: 409,
      error: { error: 'SALE_VOID_CASH_SESSION_REQUIRED' },
    })));
    const component = TestBed.runInInjectionContext(() => new PosWorkstationPage());
    const loadCash = vi.spyOn(component, 'loadCurrentCashSession').mockImplementation(() => undefined);
    component.saleToVoid.set({ id: 42, paymentMethod: SalePaymentMethod.Cash } as SaleListItem);
    component.currentCashSession.set({ id: 9 } as CashSession);

    component.confirmVoid('Error de cobro');

    expect(component.currentCashSession()).toBeNull();
    expect(loadCash).toHaveBeenCalledOnce();
    expect(component.saleToVoid()?.id).toBe(42);
  });

  it('keeps the active cart snapshot when the remote availability probe returns no catalog rows', () => {
    const component = TestBed.runInInjectionContext(() => new PosWorkstationPage());
    const product: PosProduct = {
      id: 7,
      name: 'Producto en carrito',
      barcode: 'BAR-7',
      internalCode: 'INT-7',
      price: 4.25,
      vatCategory: ProductVatCategory.Vat15,
      isActive: true,
      stock: 9,
    };

    component.cart.set([
      {
        productId: product.id,
        productName: product.name,
        quantity: 2,
        unitPrice: product.price,
        discountAmount: 0.5,
        stock: product.stock,
        product,
      },
    ]);
    component.allProducts.set([product]);
    component.activeCartProductId.set(product.id);

    component.loadProducts();

    expect(catalogService.getProductsWithStock).toHaveBeenCalledOnce();
    expect(component.inventoryAvailable()).toBe(true);
    expect(component.allProducts()).toEqual([product]);
    expect(component.cart()).toHaveLength(1);
    expect(component.cart()[0]).toEqual(expect.objectContaining({
      productId: 7,
      productName: 'Producto en carrito',
      quantity: 2,
      unitPrice: 4.25,
      discountAmount: 0.5,
      stock: 9,
    }));
    expect(component.cart()[0].product).toBe(product);
    expect(component.activeCartProductId()).toBe(7);
  });
});
