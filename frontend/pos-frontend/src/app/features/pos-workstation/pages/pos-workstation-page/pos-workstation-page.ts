import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, ViewChild, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ToastModule } from 'primeng/toast';
import { EMPTY, Observable, Subscription, finalize, fromEvent, of, switchMap, tap } from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions';
import { PermissionService } from '../../../../core/services/permission.service';
import { AuthStore } from '../../../../core/stores/auth.store';
import { formatBusinessTime as formatBusinessTimeValue } from '../../../../core/utils/business-date-format';
import { readErrorCode } from '../../../../core/utils/http-error-normalizer';
import { TaxSummary, roundMoney } from '../../../../core/utils/vat-category';
import { CartWorkstation } from '../../components/cart-workstation/cart-workstation';
import { CheckoutConfirmDialog } from '../../components/checkout-confirm-dialog/checkout-confirm-dialog';
import { CustomerSelectorDialog } from '../../components/customer-selector-dialog/customer-selector-dialog';
import { CancelCreditNoteDraftDialog } from '../../../credit-notes/components/cancel-credit-note-draft-dialog/cancel-credit-note-draft-dialog';
import { CreditNoteDetailDialog } from '../../../credit-notes/components/credit-note-detail-dialog/credit-note-detail-dialog';
import { CreditNoteEligibilityDialog } from '../../../credit-notes/components/credit-note-eligibility-dialog/credit-note-eligibility-dialog';
import { CreditNoteInventoryReturnDialog } from '../../../credit-notes/components/credit-note-inventory-return-dialog/credit-note-inventory-return-dialog';
import { CreditNoteRefundDialog } from '../../../credit-notes/components/credit-note-refund-dialog/credit-note-refund-dialog';
import { ProductSearchPanel } from '../../components/product-search-panel/product-search-panel';
import { QuickProductSearchDialog } from '../../components/quick-product-search-dialog/quick-product-search-dialog';
import { RecentSalesPanel } from '../../components/recent-sales-panel/recent-sales-panel';
import { SaleDetailDialog } from '../../components/sale-detail-dialog/sale-detail-dialog';
import { SaleInvoiceEmailDeliveriesDialog } from '../../components/sale-invoice-email-deliveries-dialog/sale-invoice-email-deliveries-dialog';
import { SaleInvoiceEmailDialog } from '../../components/sale-invoice-email-dialog/sale-invoice-email-dialog';
import { SriRideDialog } from '../../components/sri-ride-dialog/sri-ride-dialog';
import { SriSubmissionAttemptsDialog } from '../../components/sri-submission-attempts-dialog/sri-submission-attempts-dialog';
import { VoidSaleDialog } from '../../components/void-sale-dialog/void-sale-dialog';
import { CashSession, CashSessionStatus } from '../../../cash-sessions/models/cash-session.model';
import { CashSessionService } from '../../../cash-sessions/services/cash-session.service';
import { CreditNoteEligibility } from '../../../credit-notes/models/credit-note-eligibility.model';
import {
  CreateCreditNoteDraftRequest,
  CreditNote,
  CreditNoteListItem,
  RefundCreditNoteRequest,
  isCreditNoteRefundEligible,
  ReturnCreditNoteInventoryRequest,
} from '../../../credit-notes/models/credit-note.model';
import { CreditNoteService } from '../../../credit-notes/services/credit-note.service';
import { CartItem } from '../../models/cart-item.model';
import { CheckoutRequest, SalePreview, SalePreviewRequest } from '../../models/checkout-request.model';
import { CheckoutDraft, CheckoutIntent } from '../../models/checkout-intent.model';
import { PosCustomer } from '../../models/pos-customer.model';
import { PosProduct } from '../../models/pos-product.model';
import { SaleDocumentStatus, SaleDocumentType } from '../../models/sale-document.model';
import {
  SaleInvoiceEmailDelivery,
  SendCreditNoteEmailRequest,
  SendSaleInvoiceEmailRequest,
  InvoiceEmailAction,
  invoiceEmailActionAfterError,
  invoiceEmailIssueLabel,
} from '../../models/sale-invoice-email.model';
import { Sale } from '../../models/sale.model';
import { SaleListItem } from '../../models/sale-list-item.model';
import { SalePaymentMethod } from '../../models/sale-payment-method.model';
import { SriRide } from '../../models/sri-ride.model';
import { SriSubmissionAttempt } from '../../models/sri-submission-attempt.model';
import { PosKeyboardService } from '../../services/pos-keyboard.service';
import { PosCatalogSnapshot, PosProductCatalogService } from '../../services/pos-product-catalog.service';
import { PosQuickProducts } from '../../components/product-search-panel/pos-quick-products';
import { PosWorkstationService } from '../../services/pos-workstation.service';
import { CheckoutIntentService } from '../../services/checkout-intent.service';
import { SaleReceiptDialog } from '../../components/sale-receipt-dialog/sale-receipt-dialog';

@Component({
  selector: 'app-pos-workstation-page',
  standalone: true,
  imports: [
    CommonModule,
    ButtonModule,
    DialogModule,
    MessageModule,
    ToastModule,
    ProductSearchPanel,
    PosQuickProducts,
    QuickProductSearchDialog,
    CartWorkstation,
    CheckoutConfirmDialog,
    SaleReceiptDialog,
    CustomerSelectorDialog,
    CancelCreditNoteDraftDialog,
    CreditNoteDetailDialog,
    CreditNoteEligibilityDialog,
    CreditNoteInventoryReturnDialog,
    CreditNoteRefundDialog,
    RecentSalesPanel,
    SaleDetailDialog,
    SaleInvoiceEmailDeliveriesDialog,
    SaleInvoiceEmailDialog,
    SriRideDialog,
    SriSubmissionAttemptsDialog,
    VoidSaleDialog,
  ],
  providers: [MessageService],
  templateUrl: './pos-workstation-page.html',
  styleUrl: './pos-workstation-page.scss',
})
export class PosWorkstationPage implements OnInit, OnDestroy {
  private readonly permissionService = inject(PermissionService);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly catalogService = inject(PosProductCatalogService);
  private readonly workstationService = inject(PosWorkstationService);
  private readonly creditNoteService = inject(CreditNoteService);
  private readonly cashSessionService = inject(CashSessionService);
  private readonly keyboard = inject(PosKeyboardService);
  private readonly messageService = inject(MessageService);
  private readonly intentService = inject(CheckoutIntentService);
  private destroyed = false;
  private pendingCheckoutScope: string | null = null;
  private pendingIntent: CheckoutIntent | null = null;
  private cartStockGeneration = 0;
  private checkoutGeneration = 0;
  private restoreSearchAfterCheckoutDismiss = false;
  private restoreSearchAfterRecentSalesDismiss = false;
  readonly pendingCheckout = signal<CheckoutRequest | null>(null);
  readonly checkoutPendingMessage = signal('El resultado no está confirmado. Recupera el mismo cobro, sin crear otra venta.');
  readonly checkoutRecoveryError = signal('');
  readonly cashReceived = signal<number | null>(null);
  readonly receiptSale = signal<Sale | null>(null);
  readonly activeReceipt = signal<Sale | null>(null);
  readonly receiptPostSale = signal(false);
  readonly receiptVisible = signal(false);
  readonly checkoutLocked = computed(() => this.checkoutLoading() || !!this.pendingCheckout()
    || !!this.checkoutRecoveryError() || !!this.receiptSale());

  @ViewChild(ProductSearchPanel) private productSearchPanel?: ProductSearchPanel;
  @ViewChild(CartWorkstation) private cartWorkstation?: CartWorkstation;

  readonly canSell = this.permissionService.hasPermission(PERMISSIONS.posSalesCreate);
  readonly canReadReports = this.permissionService.hasPermission(PERMISSIONS.reportsSalesRead);
  readonly canVoid = this.permissionService.hasPermission(PERMISSIONS.posSalesVoid);
  readonly canSignSriDocuments = this.permissionService.hasPermission(PERMISSIONS.sriDocumentsSign);
  readonly canSubmitSriDocuments = this.permissionService.hasPermission(PERMISSIONS.sriDocumentsSubmit);
  readonly canWriteInventory = this.permissionService.hasPermission(PERMISSIONS.inventoryWrite);
  readonly canManageQuickProducts = this.permissionService.hasPermission(PERMISSIONS.catalogProductsWrite);
  private readonly quickProducts = viewChild(PosQuickProducts);
  readonly quickProductsEditorVisible = computed(() => this.quickProducts()?.editorVisible() ?? false);
  readonly companyTimeZoneId = computed(() => this.authStore.companyTimeZoneId());

  readonly allProducts = signal<PosProduct[]>([]);
  readonly searchTerm = signal('');
  readonly productsLoading = signal(false);
  readonly productsError = signal('');
  readonly inventoryAvailable = signal(false);
  readonly inventoryError = signal('');
  readonly cashSessionLoading = signal(false);
  readonly cashSessionError = signal('');
  readonly currentCashSession = signal<CashSession | null>(null);

  readonly cart = signal<CartItem[]>([]);
  readonly activeCartProductId = signal<number | null>(null);
  readonly cartRevealRequest = signal<{ productId: number } | null>(null);
  readonly selectedCustomer = signal<PosCustomer | null>(null);
  readonly saleDiscountAmount = signal(0);
  readonly selectedDocumentType = signal<SaleDocumentType>(SaleDocumentType.Ticket);
  readonly selectedPaymentMethod = signal<SalePaymentMethod>(SalePaymentMethod.Cash);
  readonly notes = signal('');
  readonly checkoutVisible = signal(false);
  readonly workstationModalActive = computed(() => this.hasCartKeyboardModal(null));
  readonly saleLookupBlocked = computed(() => this.checkoutLocked() || this.workstationModalActive());
  readonly customerSelectorVisible = signal(false);
  readonly quickSearchVisible = signal(false);
  readonly recentSalesVisible = signal(false);
  readonly checkoutLoading = signal(false);
  readonly fiscalPreview = signal<SalePreview | null>(null);
  readonly fiscalPreviewLoading = signal(false);
  readonly fiscalPreviewError = signal('');
  private readonly acceptedPreviewKey = signal('');
  readonly fiscalPreviewCurrent = computed(() => !!this.fiscalPreview() && this.acceptedPreviewKey() === this.previewIdentity());
  private readonly previewRetry = signal(0);
  private previewGeneration = 0;
  private readonly previewEffect = effect((onCleanup) => {
    const request = this.previewRequest();
    const requestKey = this.previewIdentity();
    const scope = [this.authStore.companyId(), this.authStore.establishmentId(), this.authStore.emissionPointId(), this.authStore.me()?.userId].join(':');
    this.previewRetry();
    const generation = ++this.previewGeneration;
    if (this.pendingCheckout()) return;
    this.fiscalPreview.set(null);
    this.fiscalPreviewError.set('');
    this.fiscalPreviewLoading.set(request.items.length > 0);
    if (!request.items.length || !this.canSell) return;
    const timer = setTimeout(() => {
      if (this.destroyed || generation !== this.previewGeneration) return;
      const subscription = this.workstationService.previewSale(request).subscribe({
        next: (preview) => {
          if (this.destroyed || generation !== this.previewGeneration || scope !== [this.authStore.companyId(), this.authStore.establishmentId(), this.authStore.emissionPointId(), this.authStore.me()?.userId].join(':')) return;
          if (!preview.fingerprint || !Number.isFinite(preview.total) || preview.total < 0) {
            this.fiscalPreviewError.set('No se recibió un cálculo fiscal válido.');
          } else {
            this.fiscalPreview.set(preview);
            this.acceptedPreviewKey.set(requestKey);
          }
          this.fiscalPreviewLoading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          if (this.destroyed || generation !== this.previewGeneration) return;
          this.fiscalPreviewLoading.set(false);
          this.fiscalPreviewError.set(this.workstationService.resolveBusinessError(error));
        },
      });
      this.subscriptions.push(subscription);
    }, 150);
    onCleanup(() => clearTimeout(timer));
  });

  readonly sales = signal<SaleListItem[]>([]);
  readonly recentSalesTotalItems = signal(0);
  readonly salesLoading = signal(false);
  readonly salesError = signal('');
  readonly saleDetailVisible = signal(false);
  readonly selectedSale = signal<Sale | null>(null);
  readonly creditNoteEligibilityVisible = signal(false);
  readonly creditNoteEligibilityLoading = signal(false);
  readonly creditNoteEligibilityError = signal('');
  readonly creditNoteEligibility = signal<CreditNoteEligibility | null>(null);
  readonly creditNoteEligibilitySaleId = signal<number | null>(null);
  readonly creditNoteCreating = signal(false);
  readonly creditNotesHistory = signal<CreditNoteListItem[]>([]);
  readonly creditNotesHistoryLoading = signal(false);
  readonly creditNotesHistoryError = signal('');
  readonly creditNoteToCancel = signal<CreditNoteListItem | null>(null);
  readonly creditNoteCancelVisible = signal(false);
  readonly creditNoteCancellingId = signal<number | null>(null);
  readonly creditNoteDetailVisible = signal(false);
  readonly creditNoteDetailLoading = signal(false);
  readonly creditNoteDetailError = signal('');
  readonly selectedCreditNote = signal<CreditNote | null>(null);
  readonly selectedCreditNoteId = signal<number | null>(null);
  readonly creditNoteInventoryReturnVisible = signal(false);
  readonly creditNoteInventoryReturnCreditNote = signal<CreditNote | null>(null);
  readonly creditNoteInventoryReturningId = signal<number | null>(null);
  readonly creditNoteRefundVisible = signal(false);
  readonly creditNoteRefundCreditNote = signal<CreditNote | null>(null);
  readonly creditNoteRefundingId = signal<number | null>(null);
  readonly creditNotePreparingSriDraftId = signal<number | null>(null);
  readonly creditNoteDownloadingSriXmlId = signal<number | null>(null);
  readonly creditNoteSigningSriXmlId = signal<number | null>(null);
  readonly creditNoteDownloadingSriSignedXmlId = signal<number | null>(null);
  readonly creditNoteSubmittingSriId = signal<number | null>(null);
  readonly creditNoteCheckingAuthorizationId = signal<number | null>(null);
  readonly creditNoteDownloadingAuthorizedXmlId = signal<number | null>(null);
  readonly creditNoteViewingRideId = signal<number | null>(null);
  readonly creditNoteDownloadingRidePdfId = signal<number | null>(null);
  readonly creditNoteSriAttempts = signal<SriSubmissionAttempt[]>([]);
  readonly creditNoteSriAttemptsLoading = signal(false);
  readonly creditNoteSriAttemptsError = signal('');
  readonly creditNoteEmailVisible = signal(false);
  readonly creditNoteEmailCreditNote = signal<CreditNote | null>(null);
  readonly creditNoteEmailSending = signal(false);
  readonly creditNoteEmailDeliveriesVisible = signal(false);
  readonly creditNoteEmailDeliveriesLoading = signal(false);
  readonly creditNoteEmailDeliveriesError = signal('');
  readonly creditNoteEmailDeliveries = signal<SaleInvoiceEmailDelivery[]>([]);
  readonly creditNoteEmailDeliveriesCreditNote = signal<CreditNote | null>(null);
  readonly sriSigningSaleId = signal<number | null>(null);
  readonly sriSubmittingSaleId = signal<number | null>(null);
  readonly sriCheckingAuthorizationSaleId = signal<number | null>(null);
  readonly sriProcessingSaleId = signal<number | null>(null);
  readonly sriAttemptsVisible = signal(false);
  readonly sriAttemptsLoading = signal(false);
  readonly sriAttemptsError = signal('');
  readonly sriAttempts = signal<SriSubmissionAttempt[]>([]);
  readonly sriAttemptsSale = signal<Sale | null>(null);
  readonly sriRideVisible = signal(false);
  readonly sriRideLoading = signal(false);
  readonly sriRideError = signal('');
  readonly sriRide = signal<SriRide | null>(null);
  readonly sriRidePdfDownloadingSaleId = signal<number | null>(null);
  readonly invoiceEmailVisible = signal(false);
  readonly invoiceEmailSale = signal<Sale | null>(null);
  readonly invoiceEmailAction = signal<InvoiceEmailAction>('draft');
  private invoiceEmailRequest?: SendSaleInvoiceEmailRequest;
  readonly invoiceEmailSending = signal(false);
  readonly invoiceEmailDeliveriesVisible = signal(false);
  readonly invoiceEmailDeliveriesLoading = signal(false);
  readonly invoiceEmailDeliveriesError = signal('');
  readonly invoiceEmailDeliveries = signal<SaleInvoiceEmailDelivery[]>([]);
  readonly invoiceEmailDeliveriesSale = signal<Sale | null>(null);

  readonly voidVisible = signal(false);
  readonly voidLoading = signal(false);
  readonly saleToVoid = signal<SaleListItem | null>(null);

  readonly filteredProducts = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const products = this.allProducts();

    if (!term.length) {
      return [];
    }

    return products
      .filter((product) => this.productMatchesTerm(product, term))
      .sort((a, b) => this.productMatchRank(a, term) - this.productMatchRank(b, term) || a.name.localeCompare(b.name));
  });

  readonly maxSaleDiscountAmount = computed(() =>
    this.cart().reduce((sum, item) => sum + Math.max(item.quantity * item.unitPrice - item.discountAmount, 0), 0)
  );

  readonly effectiveSaleDiscountAmount = computed(() =>
    roundMoney(Math.min(Math.max(this.saleDiscountAmount(), 0), this.maxSaleDiscountAmount()))
  );

  readonly taxSummary = computed<TaxSummary>(() => this.fiscalPreview() ?? {
    grossSubtotal: 0, discountAmount: 0, subtotal: 0, taxAmount: 0, total: 0,
    vat15Subtotal: 0, vat5Subtotal: 0, vat0Subtotal: 0, vatExemptSubtotal: 0, vatNotSubjectSubtotal: 0,
  });

  readonly subtotal = computed(() => this.taxSummary().subtotal);

  readonly taxAmount = computed(() => this.taxSummary().taxAmount);

  readonly total = computed(() => this.taxSummary().total);

  readonly hasOpenCashSession = computed(() => this.currentCashSession()?.status === CashSessionStatus.Open);

  readonly itemCount = computed(() =>
    this.cart().reduce((count, item) => count + item.quantity, 0)
  );

  private subscriptions: Subscription[] = [];

  ngOnInit(): void {
    try {
      this.pendingIntent = this.intentService.load(this.checkoutActor());
      if (this.pendingIntent) {
        this.pendingCheckoutScope = this.pendingIntent.scope;
        this.pendingCheckout.set(this.pendingIntent.request);
        if (this.pendingCheckoutScope === this.checkoutScope()) this.restoreCheckoutDraft(this.pendingIntent.draft);
        else this.checkoutRecoveryError.set('Hay un cobro pendiente en otro punto. Recupera desde el punto original antes de volver a cobrar.');
      }
    }
    catch { this.checkoutRecoveryError.set('No se pudo recuperar el cobro pendiente. No vuelvas a cobrar sin verificar la venta.'); }
    if (this.canSell) {
      this.loadProducts();
      this.loadCurrentCashSession();
    }

    if (this.canReadReports) {
      this.loadSales();
    }

    this.subscriptions.push(
      this.keyboard.watch(['F2']).subscribe(() => {
        this.openQuickSearch();
      }),
      this.keyboard.watch(['F9']).subscribe(() => {
        this.openCheckoutDialog();
      }),
      this.keyboard.watch(['F8']).subscribe(() => {
        this.openRecentSales();
      }),
      this.keyboard.watch(['F4']).subscribe(() => {
        this.openCustomerSelector();
      }),
      this.keyboard.watch(['F12']).subscribe((event) => {
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (this.checkoutVisible()) {
          if (target?.closest('app-checkout-confirm-dialog [role="dialog"]')) {
            this.confirmCheckout();
          }
          return;
        }

        if (!this.hasCartKeyboardModal(target)) this.openCheckoutDialog();
      }),
      this.keyboard.watch(['Escape']).subscribe(() => {
        this.closeContextualDialog();
      }),
      fromEvent<KeyboardEvent>(window, 'keydown').subscribe((event) => {
        this.handleCartKeyboardShortcut(event);
      })
    );
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.checkoutGeneration++;
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  loadProducts(): void {
    this.productsLoading.set(true);
    this.productsError.set('');
    this.inventoryError.set('');

    this.catalogService.getProductsWithStock().subscribe({
      next: (snapshot) => {
        this.applyCatalogSnapshot(snapshot);
        this.productsLoading.set(false);
      },
      error: () => {
        this.productsLoading.set(false);
        this.inventoryAvailable.set(false);
        this.productsError.set('No se pudo cargar el catálogo de productos.');
      },
    });
  }

  loadSales(): void {
    this.salesLoading.set(true);
    this.salesError.set('');

    this.workstationService.getSales().subscribe({
      next: (result) => {
        this.sales.set(result.items);
        this.recentSalesTotalItems.set(result.totalItems);
        this.salesLoading.set(false);
      },
      error: () => {
        this.salesLoading.set(false);
        this.salesError.set('No se pudo cargar el historial de ventas.');
      },
    });
  }

  loadCurrentCashSession(): void {
    this.cashSessionLoading.set(true);
    this.cashSessionError.set('');

    this.cashSessionService.getCurrent().subscribe({
      next: (session) => {
        this.currentCashSession.set(session);
        this.cashSessionLoading.set(false);
      },
      error: () => {
        this.currentCashSession.set(null);
        this.cashSessionLoading.set(false);
        this.cashSessionError.set('No se pudo consultar la caja actual.');
      },
    });
  }

  openCashSessionsPage(): void {
    this.router.navigateByUrl('/cash-sessions');
  }

  cashSessionOpenedAtLabel(session: CashSession): string {
    return formatBusinessTimeValue(session.openedAt, this.companyTimeZoneId());
  }

  cashSessionOpenBusinessDateLabel(session: CashSession): string {
    return this.formatDateOnly(session.openBusinessDate);
  }

  onSearchTermChange(value: string): void {
    this.searchTerm.set(value);

    const product = this.findExactIdentifierMatch(value);
    if (!product) {
      return;
    }

    if (this.addProduct(product)) {
      this.searchTerm.set('');
    }
  }

  submitSearchTerm(): void {
    const term = this.searchTerm().trim();
    if (!term.length) {
      return;
    }

    const exactProduct = this.findExactIdentifierMatch(term);
    if (exactProduct) {
      if (this.addProduct(exactProduct)) {
        this.searchTerm.set('');
      }
      return;
    }

    const matches = this.filteredProducts();
    if (matches.length === 1 && this.addProduct(matches[0])) {
      this.searchTerm.set('');
    }
  }

  addQuickProduct(selection: { product: PosProduct; trigger: HTMLButtonElement }): void {
    if (this.saleLookupBlocked() || this.searchTerm().trim()) return;
    const { product, trigger } = selection;
    if (this.addProduct(product) && trigger.ownerDocument.activeElement === trigger) {
      this.productSearchPanel?.focusSearchInputNow();
    }
  }

  addProduct(product: PosProduct): boolean {
    if (!this.canSell || this.checkoutLocked()) {
      return false;
    }

    if (!this.inventoryAvailable()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Inventario no disponible',
        detail: 'No se puede agregar productos mientras el stock no esté disponible.',
      });
      return false;
    }

    if (!product.isActive || (product.tracksInventory !== false && product.stock <= 0)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Producto no disponible',
        detail: `"${product.name}" no tiene stock disponible.`,
      });
      return false;
    }

    let productAdded = false;

    this.cart.update((items) => {
      const found = items.find((item) => item.productId === product.id);

      if (found) {
        if (product.tracksInventory !== false && found.quantity >= product.stock) {
          this.notifyStockLimit(found.productName, found.stock);
          return items;
        }

        productAdded = true;
        return items.map((item) =>
          item.productId === product.id ? { ...item, stock: product.stock, product, quantity: item.quantity + 1 } : item
        );
      }

      productAdded = true;
      return [
        ...items,
        {
          productId: product.id,
          productName: product.name,
          quantity: 1,
          unitPrice: product.price,
          discountAmount: 0,
          stock: product.stock,
          product,
        },
      ];
    });

    if (productAdded) {
      this.revealCartLine(product.id);
    }

    return productAdded;
  }

  updateQuantity(event: { productId: number; quantity: number }): void {
    if (this.checkoutLocked()) return;
    this.activeCartProductId.set(event.productId);

    let limitedItemName: string | null = null;
    let limitedStock = 0;

    this.cart.update((items) =>
      items.map((item) => {
        if (item.productId !== event.productId) {
          return item;
        }

        const requestedQuantity = Math.max(1, Math.floor(event.quantity || 1));
        const maxQuantity = this.inventoryAvailable() && item.product.tracksInventory !== false
          ? Math.max(item.stock, 1) : requestedQuantity;
        const nextQuantity = Math.min(requestedQuantity, maxQuantity);

        if (this.inventoryAvailable() && nextQuantity !== requestedQuantity) {
          limitedItemName = item.productName;
          limitedStock = item.stock;
        }

        return {
          ...item,
          quantity: nextQuantity,
          discountAmount: this.normalizeDiscount(item.discountAmount, nextQuantity * item.unitPrice),
        };
      })
    );

    if (limitedItemName !== null) {
      this.notifyStockLimit(limitedItemName, limitedStock);
    }

    this.saleDiscountAmount.set(this.normalizeDiscount(this.saleDiscountAmount(), this.maxSaleDiscountAmount()));
  }

  updateUnitPrice(event: { productId: number; unitPrice: number }): void {
    if (this.checkoutLocked()) return;
    this.activeCartProductId.set(event.productId);

    this.cart.update((items) =>
      items.map((item) =>
        item.productId === event.productId
          ? {
              ...item,
              unitPrice: Math.max(0, Number(event.unitPrice || 0)),
              discountAmount: this.normalizeDiscount(item.discountAmount, item.quantity * Math.max(0, Number(event.unitPrice || 0))),
            }
          : item
      )
    );
    this.saleDiscountAmount.set(this.normalizeDiscount(this.saleDiscountAmount(), this.maxSaleDiscountAmount()));
  }

  updateLineDiscount(event: { productId: number; discountAmount: number }): void {
    if (this.checkoutLocked()) return;
    this.activeCartProductId.set(event.productId);

    this.cart.update((items) =>
      items.map((item) =>
        item.productId === event.productId
          ? { ...item, discountAmount: this.normalizeDiscount(event.discountAmount, item.quantity * item.unitPrice) }
          : item
      )
    );
    this.saleDiscountAmount.set(this.normalizeDiscount(this.saleDiscountAmount(), this.maxSaleDiscountAmount()));
  }

  updateSaleDiscount(discountAmount: number): void {
    if (this.checkoutLocked()) return;
    this.saleDiscountAmount.set(this.normalizeDiscount(discountAmount, this.maxSaleDiscountAmount()));
  }

  removeItem(productId: number): void {
    if (this.checkoutLocked()) return;
    const items = this.cart();
    const removedIndex = items.findIndex((item) => item.productId === productId);

    this.cart.update((items) => items.filter((item) => item.productId !== productId));
    this.moveActiveLineAfterRemoval(removedIndex);
    this.saleDiscountAmount.set(this.normalizeDiscount(this.saleDiscountAmount(), this.maxSaleDiscountAmount()));
  }

  selectCartLine(productId: number): void {
    if (this.cart().some((item) => item.productId === productId)) {
      this.activeCartProductId.set(productId);
    }
  }

  openQuickSearch(): void {
    if (this.canSell && !this.saleLookupBlocked()) this.quickSearchVisible.set(true);
  }

  openRecentSales(): void {
    if (this.canReadReports && !this.workstationModalActive()) {
      this.restoreSearchAfterRecentSalesDismiss = false;
      this.recentSalesVisible.set(true);
    }
  }

  onRecentSalesVisibleChange(visible: boolean): void {
    if (visible === this.recentSalesVisible()) return;
    this.restoreSearchAfterRecentSalesDismiss = !visible;
    this.recentSalesVisible.set(visible);
  }

  onRecentSalesHidden(): void {
    const restoreSearch = this.restoreSearchAfterRecentSalesDismiss;
    this.restoreSearchAfterRecentSalesDismiss = false;
    if (restoreSearch && !this.destroyed && !this.hasCartKeyboardModal(null)) {
      this.productSearchPanel?.focusSearchInputNow();
    }
  }

  openCustomerSelector(): void {
    if (!this.canSell || this.saleLookupBlocked()) {
      return;
    }

    this.customerSelectorVisible.set(true);
  }

  onCustomerSelectorVisibleChange(visible: boolean): void {
    this.customerSelectorVisible.set(visible);

    if (!visible) {
      this.focusMainSearch();
    }
  }

  selectCustomer(customer: PosCustomer): void {
    if (this.checkoutLocked()) return;
    this.selectedCustomer.set(customer);
    this.customerSelectorVisible.set(false);
    this.focusMainSearch();
  }

  clearCustomer(): void {
    if (this.checkoutLocked()) return;
    this.selectedCustomer.set(null);
    this.focusMainSearch();
  }

  openCheckoutDialog(): void {
    if (this.hasCartKeyboardModal(null)) return;
    if (this.pendingCheckout()) { this.confirmCheckout(); return; }
    if (this.checkoutLocked()) return;
    if (!this.fiscalPreviewCurrent() || this.fiscalPreviewLoading()) {
      this.messageService.add({ severity: 'warn', summary: 'Cálculo fiscal pendiente',
        detail: this.fiscalPreviewError() || 'Espera el cálculo del servidor antes de confirmar.' });
      return;
    }
    if (!this.canSell || !this.cart().length) {
      return;
    }

    if (!this.ensureCashSessionReady()) {
      return;
    }

    if (!this.inventoryAvailable()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Error al consultar inventario',
        detail: 'No se puede confirmar la venta sin stock actualizado.',
      });
      return;
    }

    const invalidItems = this.findCartItemsExceedingStock();
    if (invalidItems.length > 0) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Carrito inconsistente',
        detail: this.buildStockValidationMessage(invalidItems),
      });
      this.reconcileCartWithCatalog();
      return;
    }

    this.cashReceived.set(this.total());
    this.restoreSearchAfterCheckoutDismiss = false;
    this.checkoutVisible.set(true);
  }

  confirmCheckout(): void {
    if (this.destroyed || this.checkoutLoading() || this.checkoutRecoveryError() || this.receiptSale() || !this.canSell) return;
    const pending = this.pendingCheckout();
    if (pending) { this.sendCheckout(pending); return; }
    const preview = this.fiscalPreview();
    if (!preview || !this.fiscalPreviewCurrent() || this.fiscalPreviewLoading()) return;
    if (this.notes().trim().length > 500) {
      this.messageService.add({ severity: 'warn', summary: 'Notas demasiado largas', detail: 'Las notas admiten hasta 500 caracteres. Corrige el texto sin truncarlo.' });
      return;
    }
    if (!this.canSell || !this.cart().length) {
      return;
    }

    if (!this.ensureCashSessionReady()) {
      this.checkoutVisible.set(false);
      return;
    }

    if (!this.inventoryAvailable()) {
      this.messageService.add({
        severity: 'error',
        summary: 'Error al consultar inventario',
        detail: 'No se puede enviar la venta sin stock actualizado.',
      });
      return;
    }

    const invalidItems = this.findCartItemsExceedingStock();
    if (invalidItems.length > 0) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Carrito inconsistente',
        detail: this.buildStockValidationMessage(invalidItems),
      });
      this.checkoutVisible.set(false);
      this.reconcileCartWithCatalog();
      return;
    }

    if (!this.ensureInvoiceCustomerFiscalData()) {
      return;
    }

    const payload: CheckoutRequest = {
      requestId: crypto.randomUUID(),
      fiscalFingerprint: preview.fingerprint,
      cashReceived: this.selectedPaymentMethod() === SalePaymentMethod.Cash
        ? this.cashReceived() ?? this.total() : undefined,
      customerId: this.selectedCustomer()?.id ?? null,
      documentType: this.selectedDocumentType(),
      paymentMethod: this.selectedPaymentMethod(),
      discountAmount: this.effectiveSaleDiscountAmount(),
      notes: this.notes().trim() || undefined,
      items: this.cart().map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountAmount: item.discountAmount,
      })),
    };

    if (payload.cashReceived !== undefined && (!Number.isFinite(payload.cashReceived) || payload.cashReceived < this.total())) {
      this.messageService.add({ severity: 'warn', summary: 'Efectivo insuficiente', detail: 'El recibido debe cubrir el total.' });
      return;
    }
    try {
      this.checkoutPendingMessage.set('El resultado no está confirmado. Recupera el mismo cobro, sin crear otra venta.');
      this.pendingCheckoutScope = this.checkoutScope();
      this.pendingIntent = this.intentService.save(this.checkoutActor(), this.pendingCheckoutScope, payload, {
        cart: this.cart(), customer: this.selectedCustomer(), discountAmount: this.saleDiscountAmount(),
        notes: this.notes(), documentType: this.selectedDocumentType(), paymentMethod: this.selectedPaymentMethod(),
        cashReceived: this.cashReceived(),
      });
      this.pendingCheckout.set(this.pendingIntent.request);
    }
    catch { this.checkoutRecoveryError.set('No se pudo guardar la intención de cobro. No se envió la venta.'); return; }
    this.sendCheckout(this.pendingCheckout()!);
  }

  private checkoutScope(): string {
    return [this.checkoutActor(), this.authStore.establishmentId(), this.authStore.emissionPointId()].join(':');
  }

  private checkoutActor(): string {
    const company = this.authStore.companyId();
    const userId = this.authStore.me()?.userId;
    if (!company || !userId) throw new Error('Checkout identity unavailable');
    return `${company}:${encodeURIComponent(userId)}`;
  }

  private isCurrentCheckoutScope(scope: string): boolean {
    try { return scope === this.checkoutScope(); }
    catch { return false; }
  }

  private restoreCheckoutDraft(draft: CheckoutDraft): void {
    this.cartRevealRequest.set(null);
    this.cart.set(draft.cart.map(item => ({ ...item, product: { ...item.product } })));
    this.activeCartProductId.set(draft.cart[0]?.productId ?? null);
    this.selectedCustomer.set(draft.customer ? { ...draft.customer } : null);
    this.saleDiscountAmount.set(draft.discountAmount);
    this.notes.set(draft.notes);
    this.selectedDocumentType.set(draft.documentType);
    this.selectedPaymentMethod.set(draft.paymentMethod);
    this.cashReceived.set(draft.cashReceived);
  }

  private sendCheckout(payload: CheckoutRequest): void {
    const scope = this.pendingCheckoutScope;
    if (!scope || !this.isCurrentCheckoutScope(scope)) {
      this.checkoutRecoveryError.set('El contexto cambió. Recupera el cobro desde el usuario y punto originales.');
      return;
    }
    this.cartStockGeneration++;
    const generation = ++this.checkoutGeneration;
    this.checkoutLoading.set(true);
    this.subscriptions.push(this.workstationService.createSale(payload).subscribe({
      next: (sale) => {
        if (this.destroyed || generation !== this.checkoutGeneration || !this.isCurrentCheckoutScope(scope)) return;
        this.checkoutLoading.set(false);
        this.checkoutVisible.set(false);
        if (!sale.id || sale.requestId !== payload.requestId || !Number.isFinite(sale.total)) {
          this.checkoutPendingMessage.set('Reintenta recuperar el mismo cobro; no vuelvas a cobrar.');
          return;
        }
        this.intentService.clear(this.checkoutActor());
        this.checkoutGeneration++;
        this.pendingCheckout.set(null);
        this.pendingIntent = null;
        this.receiptSale.set(sale);
        this.activeReceipt.set(sale);
        this.receiptPostSale.set(true);
        this.receiptVisible.set(true);
        this.refreshOperationalData();
      },
      error: (error: HttpErrorResponse) => {
        if (this.destroyed || generation !== this.checkoutGeneration || !this.isCurrentCheckoutScope(scope)) return;
        this.checkoutGeneration++;
        this.checkoutLoading.set(false);
        this.checkoutVisible.set(false);
        const code = readErrorCode(error);
        // Only known, definitive pre-commit business failures release the frozen intent.
        const definitive = ['INSUFFICIENT_STOCK', 'CASH_SESSION_REQUIRED', 'PRODUCT_NOT_FOUND', 'PRODUCT_INACTIVE',
          'CUSTOMER_NOT_FOUND', 'CASH_RECEIVED_INVALID', 'CASH_RECEIVED_INSUFFICIENT', 'CASH_RECEIVED_NOT_APPLICABLE',
          'SALE_AMOUNT_INVALID', 'INVALID_LINE_DISCOUNT', 'INVALID_SALE_DISCOUNT', 'CUSTOMER_FISCAL_DATA_REQUIRED',
          'INVALID_ISSUER_RUC', 'INVALID_SRI_DOCUMENT_CONTEXT', 'SRI_COMPANY_MATRIX_ADDRESS_REQUIRED',
          'INVALID_SRI_CUSTOMER_IDENTIFICATION', 'SRI_XML_REQUIRED_FIELD_MISSING', 'SRI_XML_INVALID_FIELD_FORMAT',
          'SRI_BUYER_IDENTIFICATION_TYPE_REQUIRED', 'INVALID_SRI_PRODUCT_CODE', 'INVALID_SRI_PAYMENT_METHOD',
          'SRI_XML_DRAFT_GENERATION_FAILED', 'INVALID_PRODUCT_VAT_CATEGORY',
          'FISCAL_PREVIEW_REQUIRED', 'FISCAL_PREVIEW_CHANGED', 'FISCAL_PROFILE_REQUIRED',
          'PRODUCT_FISCAL_CLASSIFICATION_REQUIRED', 'FISCAL_PROFILE_NOT_EFFECTIVE',
          'FISCAL_OPERATION_FACTS_UNSUPPORTED', 'RIMPE_EXCLUDED_ACTIVITY_UNSUPPORTED',
          'FISCAL_CLASSIFICATION_CONFLICT', 'FISCAL_LEGAL_BASIS_UNSUPPORTED', 'FISCAL_ACTIVITY_UNDETERMINED']
          .includes(code ?? '') && (error.status === 400 || error.status === 404 || error.status === 409)
          || (code === 'SALE_NOTES_TOO_LONG' && error.status === 400);
        if (definitive) {
          if (this.pendingIntent) this.restoreCheckoutDraft(this.pendingIntent.draft);
          this.intentService.clear(this.checkoutActor());
          this.pendingCheckout.set(null);
          this.pendingIntent = null;
          this.messageService.add({ severity: 'warn', summary: 'Venta no registrada', detail: code === 'SALE_NOTES_TOO_LONG'
            ? 'Las notas admiten hasta 500 caracteres. Corrige el texto sin truncarlo.' : this.workstationService.resolveBusinessError(error) });
          this.refreshOperationalData();
          if (code === 'INSUFFICIENT_STOCK' || code === 'PRODUCT_INACTIVE' || code === 'PRODUCT_NOT_FOUND') this.refreshCartStock();
        } else {
          this.checkoutPendingMessage.set(code === 'REQUEST_CONFLICT'
            ? 'Conflicto de intención. Verifica la venta antes de volver a cobrar.'
            : 'El resultado no está confirmado. Recupera el mismo cobro, sin crear otra venta.');
        }
      },
    }));
  }

  setCheckoutVisible(visible: boolean): void {
    if (this.checkoutLoading() || visible === this.checkoutVisible()) return;
    this.restoreSearchAfterCheckoutDismiss = !visible;
    this.checkoutVisible.set(visible);
  }

  onCheckoutHidden(): void {
    const restoreSearch = this.restoreSearchAfterCheckoutDismiss;
    this.restoreSearchAfterCheckoutDismiss = false;
    if (restoreSearch && !this.destroyed && !this.checkoutLocked() && !this.hasCartKeyboardModal(null)) {
      this.productSearchPanel?.focusSearchInputNow();
    }
  }

  updateNotes(notes: string): void { if (!this.checkoutLocked()) this.notes.set(notes); }
  updateDocumentType(type: SaleDocumentType): void { if (!this.checkoutLocked()) this.selectedDocumentType.set(type); }
  updatePaymentMethod(method: SalePaymentMethod): void { if (!this.checkoutLocked()) this.selectedPaymentMethod.set(method); }
  updateCashReceived(received: number | null): void { if (!this.checkoutLocked()) this.cashReceived.set(received); }
  refreshFiscalPreview(): void { this.previewRetry.update(value => value + 1); }
  private previewIdentity(): string {
    return JSON.stringify([this.authStore.companyId(), this.authStore.establishmentId(), this.authStore.emissionPointId(),
      this.authStore.me()?.userId, this.previewRequest()]);
  }
  private previewRequest(): SalePreviewRequest {
    return { customerId: this.selectedCustomer()?.id ?? null, documentType: this.selectedDocumentType(),
      paymentMethod: this.selectedPaymentMethod(), discountAmount: this.effectiveSaleDiscountAmount(),
      items: this.cart().map(i => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice, discountAmount: i.discountAmount })) };
  }
  openReceipt(sale: Sale): void {
    this.saleDetailVisible.set(false);
    if (this.receiptSale()?.id === sale.id) this.receiptSale.set(sale);
    this.activeReceipt.set(sale);
    this.receiptPostSale.set(false);
    this.receiptVisible.set(true);
  }

  openPostSaleReceipt(): void {
    const sale = this.receiptSale();
    if (!sale) return;
    this.activeReceipt.set(sale);
    this.receiptPostSale.set(true);
    this.receiptVisible.set(true);
  }

  nextCustomer(): void {
    if (this.checkoutLoading() || this.pendingCheckout() || !this.receiptSale()) return;
    this.cartStockGeneration++;
    this.checkoutGeneration++;
    this.receiptVisible.set(false);
    this.receiptSale.set(null);
    this.activeReceipt.set(null);
    this.receiptPostSale.set(false);
    this.cart.set([]);
    this.activeCartProductId.set(null);
    this.cartRevealRequest.set(null);
    this.selectedCustomer.set(null);
    this.saleDiscountAmount.set(0);
    this.selectedDocumentType.set(SaleDocumentType.Ticket);
    this.selectedPaymentMethod.set(SalePaymentMethod.Cash);
    this.cashReceived.set(null);
    this.notes.set('');
    this.searchTerm.set('');
    this.productSearchPanel?.resetSearch();
    this.quickSearchVisible.set(false);
    this.customerSelectorVisible.set(false);
    this.focusMainSearch();
  }

  processSriWorkflow(saleId: number): void {
    if (!this.canSignSriDocuments || !this.canSubmitSriDocuments) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Permisos SRI',
        detail: 'No tienes permisos suficientes para procesar SRI.',
      });
      return;
    }

    if (!saleId || this.hasActiveSriProcessing()) {
      return;
    }

    this.sriProcessingSaleId.set(saleId);

    const selectedSale = this.selectedSale()?.id === saleId ? this.selectedSale() : null;
    const sale$ = selectedSale ? of(selectedSale) : this.workstationService.getSaleDetail(saleId);

    sale$.pipe(
      switchMap((sale) => {
        const validationMessage = this.getSriWorkflowValidationMessage(sale);

        if (validationMessage) {
          this.messageService.add({
            severity: 'warn',
            summary: 'Procesamiento SRI',
            detail: validationMessage,
          });
          return EMPTY;
        }

        return this.runSriWorkflow(sale);
      }),
      finalize(() => {
        this.sriProcessingSaleId.set(null);
        this.refreshSriWorkflowContext(saleId);
      })
    ).subscribe({
      next: (sale) => this.handleSriWorkflowSuccess(sale),
      error: (error: unknown) => this.handleSriWorkflowError(error),
    });
  }

  signSriXml(saleId: number): void {
    if (!this.canSignSriDocuments || this.sriSigningSaleId() || this.sriProcessingSaleId()) {
      return;
    }

    this.sriSigningSaleId.set(saleId);

    this.workstationService.signInvoiceXml(saleId).subscribe({
      next: (sale) => {
        this.sriSigningSaleId.set(null);
        this.selectedSale.set(sale);
        this.loadSales();
        this.messageService.add({
          severity: 'success',
          summary: 'XML firmado',
          detail: 'XML firmado correctamente. La factura aún no ha sido autorizada por el SRI.',
        });
      },
      error: (error: HttpErrorResponse) => {
        this.sriSigningSaleId.set(null);
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo firmar',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  submitSriInvoice(saleId: number): void {
    if (!this.canSubmitSriDocuments || this.sriSubmittingSaleId() || this.sriProcessingSaleId()) {
      return;
    }

    this.sriSubmittingSaleId.set(saleId);

    this.workstationService.submitSriInvoice(saleId).subscribe({
      next: (sale) => {
        this.sriSubmittingSaleId.set(null);
        this.selectedSale.set(sale);
        this.loadSales();
        this.reloadSriAttemptsIfOpen(saleId);
        this.messageService.add({
          severity: 'success',
          summary: 'Recibido por SRI',
          detail: 'Comprobante recibido por SRI. Consulta la autorización.',
        });
      },
      error: (error: HttpErrorResponse) => {
        this.sriSubmittingSaleId.set(null);
        this.refreshSelectedSale(saleId);
        this.reloadSriAttemptsIfOpen(saleId);
        this.messageService.add({
          severity: this.workstationService.isBusinessError(error, 'SRI_RECEPTION_REJECTED') ? 'warn' : 'error',
          summary: 'Envío SRI',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  checkSriAuthorization(saleId: number): void {
    if (!this.canSubmitSriDocuments || this.sriCheckingAuthorizationSaleId() || this.sriProcessingSaleId()) {
      return;
    }

    this.sriCheckingAuthorizationSaleId.set(saleId);

    this.workstationService.checkSriAuthorization(saleId).subscribe({
      next: (sale) => {
        this.sriCheckingAuthorizationSaleId.set(null);
        this.selectedSale.set(sale);
        this.loadSales();
        this.reloadSriAttemptsIfOpen(saleId);
        this.messageService.add({
          severity: sale.sriAuthorizationStatus === 'AUTORIZADO' ? 'success' : 'info',
          summary: sale.sriAuthorizationStatus === 'AUTORIZADO' ? 'Autorizado por SRI' : 'Consulta SRI',
          detail: sale.sriAuthorizationStatus === 'AUTORIZADO'
            ? 'Comprobante autorizado por SRI.'
            : 'Consulta de autorización realizada.',
        });
      },
      error: (error: HttpErrorResponse) => {
        this.sriCheckingAuthorizationSaleId.set(null);
        this.refreshSelectedSale(saleId);
        this.reloadSriAttemptsIfOpen(saleId);
        this.messageService.add({
          severity: this.workstationService.isBusinessError(error, 'SRI_AUTHORIZATION_PENDING') ? 'warn' : 'error',
          summary: 'Autorización SRI',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  openSriAttempts(saleId: number): void {
    const sale = this.selectedSale()?.id === saleId ? this.selectedSale() : null;
    this.sriAttemptsSale.set(sale);
    this.sriAttemptsVisible.set(true);
    this.loadSriAttempts(saleId);
  }

  loadSriAttempts(saleId = this.sriAttemptsSale()?.id): void {
    if (!saleId) {
      return;
    }

    this.sriAttemptsLoading.set(true);
    this.sriAttemptsError.set('');

    this.workstationService.getSriSubmissionAttempts(saleId).subscribe({
      next: (attempts) => {
        this.sriAttempts.set(attempts);
        this.sriAttemptsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.sriAttemptsLoading.set(false);
        this.sriAttemptsError.set(this.workstationService.resolveBusinessError(error));
      },
    });
  }

  openCreditNoteEligibility(saleId: number): void {
    if (
      this.creditNoteCreating()
      || this.creditNoteCancellingId() !== null
      || this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
    ) {
      return;
    }

    this.creditNoteEligibilitySaleId.set(saleId);
    this.creditNoteEligibility.set(null);
    this.creditNoteEligibilityError.set('');
    this.creditNoteCreating.set(false);
    this.creditNotesHistory.set([]);
    this.creditNotesHistoryError.set('');
    this.creditNotesHistoryLoading.set(false);
    this.creditNoteToCancel.set(null);
    this.creditNoteCancelVisible.set(false);
    this.creditNoteCancellingId.set(null);
    this.creditNoteDetailVisible.set(false);
    this.creditNoteDetailLoading.set(false);
    this.creditNoteDetailError.set('');
    this.selectedCreditNote.set(null);
    this.selectedCreditNoteId.set(null);
    this.creditNotePreparingSriDraftId.set(null);
    this.creditNoteDownloadingSriXmlId.set(null);
    this.creditNoteSigningSriXmlId.set(null);
    this.creditNoteDownloadingSriSignedXmlId.set(null);
    this.creditNoteSubmittingSriId.set(null);
    this.creditNoteCheckingAuthorizationId.set(null);
    this.creditNoteDownloadingAuthorizedXmlId.set(null);
    this.creditNoteViewingRideId.set(null);
    this.creditNoteDownloadingRidePdfId.set(null);
    this.creditNoteSriAttempts.set([]);
    this.creditNoteSriAttemptsLoading.set(false);
    this.creditNoteSriAttemptsError.set('');
    this.resetCreditNoteInventoryReturnState();
    this.resetCreditNoteRefundState();
    this.resetCreditNoteEmailState();
    this.creditNoteEligibilityVisible.set(true);
    this.loadCreditNoteEligibility();
    this.loadCreditNotesHistory();
  }

  loadCreditNoteEligibility(): void {
    const saleId = this.creditNoteEligibilitySaleId();
    if (!saleId) {
      return;
    }

    this.creditNoteEligibilityLoading.set(true);
    this.creditNoteEligibilityError.set('');

    this.creditNoteService.getEligibility(saleId).subscribe({
      next: (eligibility) => {
        if (this.creditNoteEligibilitySaleId() !== saleId) {
          return;
        }

        this.creditNoteEligibility.set(eligibility);
        this.creditNoteEligibilityLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.creditNoteEligibilitySaleId() !== saleId) {
          return;
        }

        this.creditNoteEligibilityLoading.set(false);
        this.creditNoteEligibilityError.set(this.resolveCreditNoteEligibilityError(error));
      },
    });
  }

  openCreditNoteDetail(creditNote: CreditNoteListItem): void {
    if (
      !this.canVoid
      || this.creditNoteCreating()
      || this.creditNoteCancellingId() !== null
      || this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
    ) {
      return;
    }

    this.selectedCreditNoteId.set(creditNote.id);
    this.selectedCreditNote.set(null);
    this.creditNoteDetailError.set('');
    this.creditNoteSriAttempts.set([]);
    this.creditNoteSriAttemptsError.set('');
    this.creditNoteSriAttemptsLoading.set(false);
    this.resetCreditNoteInventoryReturnState();
    this.resetCreditNoteRefundState();
    this.resetCreditNoteEmailState();
    this.creditNoteDetailVisible.set(true);
    this.loadCreditNoteDetail();
    this.loadCreditNoteSriAttempts();
  }

  loadCreditNoteDetail(): void {
    const creditNoteId = this.selectedCreditNoteId();
    if (!creditNoteId) {
      return;
    }

    this.creditNoteDetailLoading.set(true);
    this.creditNoteDetailError.set('');

    this.creditNoteService.getById(creditNoteId).subscribe({
      next: (creditNote) => {
        if (this.selectedCreditNoteId() !== creditNoteId) {
          return;
        }

        this.selectedCreditNote.set(creditNote);
        this.creditNoteDetailLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.selectedCreditNoteId() !== creditNoteId) {
          return;
        }

        this.creditNoteDetailLoading.set(false);
        this.creditNoteDetailError.set(this.resolveCreditNoteDetailError(error));
      },
    });
  }

  onCreditNoteDetailVisibleChange(visible: boolean): void {
    if (
      !visible
      && (
        this.creditNotePreparingSriDraftId() !== null
        || this.creditNoteDownloadingSriXmlId() !== null
        || this.creditNoteSigningSriXmlId() !== null
        || this.creditNoteDownloadingSriSignedXmlId() !== null
        || this.creditNoteSubmittingSriId() !== null
        || this.creditNoteCheckingAuthorizationId() !== null
        || this.creditNoteDownloadingAuthorizedXmlId() !== null
        || this.creditNoteViewingRideId() !== null
        || this.creditNoteDownloadingRidePdfId() !== null
        || this.creditNoteInventoryReturningId() !== null
        || this.creditNoteRefundingId() !== null
        || this.creditNoteEmailSending()
      )
    ) {
      return;
    }

    this.creditNoteDetailVisible.set(visible);

    if (!visible) {
      this.creditNoteDetailLoading.set(false);
      this.creditNoteDetailError.set('');
      this.selectedCreditNote.set(null);
      this.selectedCreditNoteId.set(null);
      this.creditNotePreparingSriDraftId.set(null);
      this.creditNoteDownloadingSriXmlId.set(null);
      this.creditNoteSigningSriXmlId.set(null);
      this.creditNoteDownloadingSriSignedXmlId.set(null);
      this.creditNoteSubmittingSriId.set(null);
      this.creditNoteCheckingAuthorizationId.set(null);
      this.creditNoteDownloadingAuthorizedXmlId.set(null);
      this.creditNoteViewingRideId.set(null);
      this.creditNoteDownloadingRidePdfId.set(null);
      this.creditNoteSriAttempts.set([]);
      this.creditNoteSriAttemptsLoading.set(false);
      this.creditNoteSriAttemptsError.set('');
      this.resetCreditNoteInventoryReturnState();
      this.resetCreditNoteRefundState();
      this.resetCreditNoteEmailState();
    }
  }

  openCreditNoteRefundDialog(creditNoteId: number): void {
    const creditNote = this.selectedCreditNote();
    if (!this.canVoid || !creditNote || creditNote.id !== creditNoteId
      || this.selectedCreditNoteId() !== creditNoteId
      || this.creditNoteDetailLoading() || this.isCreditNoteRefundBusy()
      || this.creditNoteRefundVisible() || this.creditNoteInventoryReturnVisible()
      || this.creditNoteEmailVisible() || this.creditNoteEmailDeliveriesVisible()
      || !isCreditNoteRefundEligible(creditNote)) {
      return;
    }
    this.creditNoteRefundCreditNote.set(creditNote);
    this.creditNoteRefundVisible.set(true);
    this.loadCurrentCashSession();
  }

  onCreditNoteRefundVisibleChange(visible: boolean): void {
    if (!visible && this.creditNoteRefundingId() !== null) {
      return;
    }
    this.creditNoteRefundVisible.set(visible);
    if (!visible) {
      this.creditNoteRefundCreditNote.set(null);
    }
  }

  confirmCreditNoteRefund(payload: RefundCreditNoteRequest): void {
    const creditNote = this.creditNoteRefundCreditNote();
    const selected = this.selectedCreditNote();
    if (!this.canVoid || !this.creditNoteRefundVisible() || !creditNote || !selected
      || selected.id !== creditNote.id || this.selectedCreditNoteId() !== creditNote.id
      || this.creditNoteDetailLoading() || this.isCreditNoteRefundBusy()
      || !isCreditNoteRefundEligible(selected)
      || (payload.method === SalePaymentMethod.Cash
        && (this.cashSessionLoading() || (!this.cashSessionError() && !this.hasOpenCashSession())))) {
      return;
    }

    this.creditNoteRefundingId.set(creditNote.id);
    this.creditNoteService.refund(creditNote.id, payload).pipe(
      finalize(() => this.creditNoteRefundingId.set(null))
    ).subscribe({
      next: (updatedCreditNote) => {
        this.selectedCreditNote.set(updatedCreditNote);
        this.creditNoteRefundVisible.set(false);
        this.creditNoteRefundCreditNote.set(null);
        const refund = updatedCreditNote.financialRefund;
        const amount = new Intl.NumberFormat('en-US', {
          style: 'currency', currency: 'USD',
        }).format(refund?.amount ?? updatedCreditNote.total);
        this.messageService.add({
          severity: 'success', summary: 'Devolución registrada',
          detail: `Nota ${updatedCreditNote.number || '#' + updatedCreditNote.id}: ${amount}.`,
        });
        this.loadCreditNoteDetail();
        if (refund?.method === SalePaymentMethod.Cash) {
          this.loadCurrentCashSession();
        }
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error', summary: 'No se pudo registrar la devolución',
          detail: this.resolveCreditNoteRefundError(error),
        });
        if (payload.method === SalePaymentMethod.Cash) {
          this.loadCurrentCashSession();
        }
      },
    });
  }

  private isCreditNoteRefundBusy(): boolean {
    return this.creditNoteRefundingId() !== null
      || this.creditNoteCreating() || this.creditNoteCancellingId() !== null
      || this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteEmailSending();
  }

  openCreditNoteInventoryReturnDialog(creditNoteId: number): void {
    if (!this.canWriteInventory) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para registrar devoluciones de inventario.',
      });
      return;
    }

    const creditNote = this.selectedCreditNote();
    const isAuthorized =
      creditNote?.documentStatus === SaleDocumentStatus.Authorized
      || creditNote?.sriAuthorizationStatus?.trim().toUpperCase()
        === 'AUTORIZADO';

    if (
      !creditNote
      || creditNote.id !== creditNoteId
      || this.selectedCreditNoteId() !== creditNoteId
      || this.creditNoteCreating()
      || this.creditNoteCancellingId() !== null
      || this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.creditNoteInventoryReturnVisible()
    ) {
      return;
    }

    if (
      creditNote.voidedAt !== null
      || creditNote.documentStatus === SaleDocumentStatus.Cancelled
      || creditNote.hasInventoryReturn
      || !isAuthorized
      || !creditNote.authorizationNumber?.trim()
    ) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Devolución a inventario',
        detail: 'Solo puedes devolver una nota autorizada, vigente y aún no registrada.',
      });
      return;
    }

    this.creditNoteInventoryReturnCreditNote.set(creditNote);
    this.creditNoteInventoryReturnVisible.set(true);
  }

  onCreditNoteInventoryReturnVisibleChange(visible: boolean): void {
    if (!visible && this.creditNoteInventoryReturningId() !== null) {
      return;
    }

    this.creditNoteInventoryReturnVisible.set(visible);
    if (!visible) {
      this.creditNoteInventoryReturnCreditNote.set(null);
    }
  }

  confirmCreditNoteInventoryReturn(
    payload: ReturnCreditNoteInventoryRequest
  ): void {
    const creditNote = this.creditNoteInventoryReturnCreditNote();
    const selectedCreditNote = this.selectedCreditNote();
    const isAuthorized =
      creditNote?.documentStatus === SaleDocumentStatus.Authorized
      || creditNote?.sriAuthorizationStatus?.trim().toUpperCase()
        === 'AUTORIZADO';

    if (
      !this.canWriteInventory
      || !this.creditNoteInventoryReturnVisible()
      || !creditNote
      || selectedCreditNote?.id !== creditNote.id
      || this.selectedCreditNoteId() !== creditNote.id
      || this.creditNoteCreating()
      || this.creditNoteCancellingId() !== null
      || this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || creditNote.voidedAt !== null
      || creditNote.documentStatus === SaleDocumentStatus.Cancelled
      || creditNote.hasInventoryReturn
      || !isAuthorized
      || !creditNote.authorizationNumber?.trim()
    ) {
      return;
    }

    this.creditNoteInventoryReturningId.set(creditNote.id);

    this.creditNoteService.returnToInventory(creditNote.id, payload).pipe(
      finalize(() => {
        if (this.creditNoteInventoryReturningId() === creditNote.id) {
          this.creditNoteInventoryReturningId.set(null);
        }
      })
    ).subscribe({
      next: (updatedCreditNote) => {
        if (this.selectedCreditNoteId() === updatedCreditNote.id) {
          this.selectedCreditNote.set(updatedCreditNote);
        }

        this.creditNoteInventoryReturnVisible.set(false);
        this.creditNoteInventoryReturnCreditNote.set(null);

        const documentNumber = updatedCreditNote.number
          || `#${updatedCreditNote.id}`;
        this.messageService.add({
          severity: 'success',
          summary: 'Inventario actualizado',
          detail: `La devolución de la nota ${documentNumber} fue registrada.`,
        });

        this.loadCreditNoteDetail();
        this.loadProducts();
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo registrar la devolución',
          detail: this.resolveCreditNoteInventoryReturnError(error),
        });
      },
    });
  }

  prepareCreditNoteSriDraft(creditNoteId: number): void {
    if (!this.canSignSriDocuments) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para preparar documentos SRI.',
      });
      return;
    }

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
    ) {
      return;
    }

    this.creditNotePreparingSriDraftId.set(creditNoteId);

    this.creditNoteService.prepareSriDraft(creditNoteId).pipe(
      finalize(() => this.creditNotePreparingSriDraftId.set(null))
    ).subscribe({
      next: (creditNote) => {
        if (this.selectedCreditNoteId() === creditNoteId) {
          this.selectedCreditNote.set(creditNote);
        }

        const documentNumber = creditNote.number || `#${creditNote.id}`;
        const accessKeyDetail = creditNote.accessKey
          ? ` Clave de acceso: ${creditNote.accessKey}.`
          : '';

        this.messageService.add({
          severity: 'success',
          summary: 'XML preparado',
          detail: `${documentNumber} fue preparado correctamente.${accessKeyDetail}`,
        });

        this.loadCreditNoteDetail();
        this.loadCreditNotesHistory();
        this.loadCreditNoteEligibility();
      },
      error: (error: HttpErrorResponse) => {
        const code = readErrorCode(error);

        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo preparar el XML',
          detail: this.resolveCreditNoteSriDraftError(error),
        });

        if (
          code === 'CREDIT_NOTE_SRI_DRAFT_INCONSISTENT'
          || code === 'CREDIT_NOTE_SRI_PROCESS_ALREADY_STARTED'
          || code === 'CREDIT_NOTE_SRI_DRAFT_CANCELLED'
          || code === 'CREDIT_NOTE_SRI_DRAFT_NOT_ALLOWED'
        ) {
          this.loadCreditNoteDetail();
          this.loadCreditNotesHistory();
          this.loadCreditNoteEligibility();
        }
      },
    });
  }

  downloadCreditNoteSriXmlDraft(creditNoteId: number): void {
    if (
      this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
    ) {
      return;
    }

    this.creditNoteDownloadingSriXmlId.set(creditNoteId);

    this.creditNoteService.getSriXmlDraft(creditNoteId).pipe(
      finalize(() => this.creditNoteDownloadingSriXmlId.set(null))
    ).subscribe({
      next: (blob) => {
        this.downloadBlob(
          blob,
          this.buildCreditNoteXmlDraftFileName(creditNoteId)
        );
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar el XML',
          detail: this.resolveCreditNoteSriXmlDownloadError(error),
        });
      },
    });
  }

  signCreditNoteSriXml(creditNoteId: number): void {
    if (!this.canSignSriDocuments) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para firmar documentos SRI.',
      });
      return;
    }

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
    ) {
      return;
    }

    this.creditNoteSigningSriXmlId.set(creditNoteId);

    this.creditNoteService.signSriXml(creditNoteId).pipe(
      finalize(() => this.creditNoteSigningSriXmlId.set(null))
    ).subscribe({
      next: (creditNote) => {
        if (this.selectedCreditNoteId() === creditNoteId) {
          this.selectedCreditNote.set(creditNote);
        }

        this.messageService.add({
          severity: 'success',
          summary: 'XML firmado',
          detail: `${creditNote.number || `#${creditNote.id}`} fue firmado correctamente.`,
        });

        this.loadCreditNoteDetail();
      },
      error: (error: HttpErrorResponse) => {
        const code = readErrorCode(error);

        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo firmar el XML',
          detail: this.resolveCreditNoteSriSigningError(error),
        });

        if (
          code === 'CREDIT_NOTE_SRI_SIGNATURE_INCONSISTENT'
          || code === 'CREDIT_NOTE_SRI_PROCESS_ALREADY_STARTED'
          || code === 'CREDIT_NOTE_SRI_SIGN_CANCELLED'
          || code === 'CREDIT_NOTE_SRI_SIGN_NOT_ALLOWED'
        ) {
          this.loadCreditNoteDetail();
        }
      },
    });
  }

  downloadCreditNoteSriSignedXml(creditNoteId: number): void {
    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
    ) {
      return;
    }

    this.creditNoteDownloadingSriSignedXmlId.set(creditNoteId);

    this.creditNoteService.getSriSignedXml(creditNoteId).pipe(
      finalize(() => this.creditNoteDownloadingSriSignedXmlId.set(null))
    ).subscribe({
      next: (blob) => {
        this.downloadBlob(
          blob,
          this.buildCreditNoteSignedXmlFileName(creditNoteId)
        );
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar el XML',
          detail: this.resolveCreditNoteSriSignedXmlDownloadError(error),
        });
      },
    });
  }

  submitCreditNoteSri(creditNoteId: number): void {
    if (!this.canSubmitSriDocuments) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para enviar documentos al SRI.',
      });
      return;
    }

    const creditNote = this.selectedCreditNote();
    const receptionStatus = creditNote?.sriReceptionStatus?.trim().toUpperCase();

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
      || creditNote?.id !== creditNoteId
      || creditNote.documentStatus !== SaleDocumentStatus.Draft
      || creditNote.voidedAt !== null
      || !creditNote.hasSriSignedXml
      || creditNote.sriSubmittedAt !== null
      || receptionStatus === 'RECIBIDA'
    ) {
      return;
    }

    this.creditNoteSubmittingSriId.set(creditNoteId);

    this.creditNoteService.submitSri(creditNoteId).pipe(
      finalize(() => {
        if (this.creditNoteSubmittingSriId() === creditNoteId) {
          this.creditNoteSubmittingSriId.set(null);
        }
      })
    ).subscribe({
      next: (submittedCreditNote) => {
        if (this.selectedCreditNoteId() === creditNoteId) {
          this.selectedCreditNote.set(submittedCreditNote);
        }

        this.messageService.add({
          severity: 'success',
          summary: 'Recibida por SRI',
          detail: `${submittedCreditNote.number || `#${submittedCreditNote.id}`} fue recibida por el SRI.`,
        });

        this.loadCreditNoteDetail();
        this.loadCreditNotesHistory();
        this.loadCreditNoteEligibility();
        this.loadCreditNoteSriAttempts();
      },
      error: (error: HttpErrorResponse) => {
        const code = readErrorCode(error);

        this.messageService.add({
          severity: 'error',
          summary: 'Envío SRI',
          detail: this.resolveCreditNoteSriSubmissionError(error),
        });

        this.loadCreditNoteSriAttempts();

        if (
          code === 'CREDIT_NOTE_SRI_RECEPTION_REJECTED'
          || code === 'CREDIT_NOTE_SRI_REJECTED_NOT_RESUBMITTABLE'
          || code === 'CREDIT_NOTE_SRI_ALREADY_AUTHORIZED'
        ) {
          this.loadCreditNoteDetail();
          this.loadCreditNotesHistory();
          this.loadCreditNoteEligibility();
        } else if (
          code === 'SRI_RECEPTION_ENDPOINT_NOT_CONFIGURED'
          || code === 'SRI_RECEPTION_COMMUNICATION_FAILED'
        ) {
          this.loadCreditNoteDetail();
        }
      },
    });
  }

  checkCreditNoteSriAuthorization(creditNoteId: number): void {
    if (!this.canSubmitSriDocuments) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para consultar autorizaciones SRI.',
      });
      return;
    }

    const creditNote = this.selectedCreditNote();
    const receptionStatus = creditNote?.sriReceptionStatus
      ?.trim()
      .toUpperCase();
    const authorizationStatus = creditNote?.sriAuthorizationStatus
      ?.trim()
      .toUpperCase();

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
      || creditNote?.id !== creditNoteId
      || creditNote.documentStatus !== SaleDocumentStatus.PendingAuthorization
      || creditNote.voidedAt !== null
      || !creditNote.accessKey?.trim()
      || creditNote.sriSubmittedAt === null
      || receptionStatus !== 'RECIBIDA'
      || authorizationStatus === 'AUTORIZADO'
    ) {
      return;
    }

    this.creditNoteCheckingAuthorizationId.set(creditNoteId);

    this.creditNoteService.checkSriAuthorization(creditNoteId).pipe(
      finalize(() => {
        if (this.creditNoteCheckingAuthorizationId() === creditNoteId) {
          this.creditNoteCheckingAuthorizationId.set(null);
        }
      })
    ).subscribe({
      next: (authorizedCreditNote) => {
        if (this.selectedCreditNoteId() === creditNoteId) {
          this.selectedCreditNote.set(authorizedCreditNote);
        }

        this.messageService.add({
          severity: 'success',
          summary: 'Autorizada por SRI',
          detail: `${authorizedCreditNote.number || `#${authorizedCreditNote.id}`} fue autorizada por el SRI.`,
        });

        this.loadCreditNoteDetail();
        this.loadCreditNotesHistory();
        this.loadCreditNoteEligibility();
        this.loadCreditNoteSriAttempts();
      },
      error: (error: HttpErrorResponse) => {
        const code = readErrorCode(error);
        const isPending =
          code === 'CREDIT_NOTE_SRI_AUTHORIZATION_PENDING';
        const isRejected =
          code === 'CREDIT_NOTE_SRI_AUTHORIZATION_REJECTED';

        this.messageService.add({
          severity: isPending ? 'warn' : 'error',
          summary: isPending
            ? 'Autorización pendiente'
            : isRejected
              ? 'Nota no autorizada'
              : 'Consulta de autorización',
          detail: this.resolveCreditNoteSriAuthorizationError(error),
        });

        if (isRejected) {
          this.loadCreditNoteDetail();
          this.loadCreditNotesHistory();
          this.loadCreditNoteEligibility();
          this.loadCreditNoteSriAttempts();
        } else if (isPending) {
          this.loadCreditNoteDetail();
          this.loadCreditNoteSriAttempts();
        } else if (
          code === 'SRI_AUTHORIZATION_ENDPOINT_NOT_CONFIGURED'
          || code === 'SRI_AUTHORIZATION_COMMUNICATION_FAILED'
          || code === 'CREDIT_NOTE_SRI_AUTHORIZATION_INVALID_RESPONSE'
        ) {
          this.loadCreditNoteDetail();
          this.loadCreditNoteSriAttempts();
        }
      },
    });
  }

  downloadCreditNoteSriAuthorizedXml(creditNoteId: number): void {
    if (!this.canVoid) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para descargar el XML autorizado.',
      });
      return;
    }

    const creditNote = this.selectedCreditNote();
    const isAuthorized =
      creditNote?.documentStatus === SaleDocumentStatus.Authorized
      || creditNote?.sriAuthorizationStatus?.trim().toUpperCase()
        === 'AUTORIZADO';

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
      || creditNote?.id !== creditNoteId
      || !isAuthorized
      || !creditNote.authorizationNumber?.trim()
    ) {
      return;
    }

    this.creditNoteDownloadingAuthorizedXmlId.set(creditNoteId);

    this.creditNoteService.getSriAuthorizedXml(creditNoteId).pipe(
      finalize(() => {
        if (this.creditNoteDownloadingAuthorizedXmlId() === creditNoteId) {
          this.creditNoteDownloadingAuthorizedXmlId.set(null);
        }
      })
    ).subscribe({
      next: (blob) => {
        this.downloadBlob(
          blob,
          this.buildCreditNoteAuthorizedXmlFileName(creditNoteId)
        );
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar el XML',
          detail: this.resolveCreditNoteSriAuthorizationError(
            error,
            'download'
          ),
        });
      },
    });
  }

  openCreditNoteSriRide(creditNoteId: number): void {
    if (!this.canVoid) {
      this.sriRide.set(null);
      this.sriRideError.set(
        'No tienes permiso para consultar el RIDE de la nota de crédito.'
      );
      this.sriRideLoading.set(false);
      this.sriRideVisible.set(true);
      return;
    }

    const creditNote = this.selectedCreditNote();
    const isAuthorized =
      creditNote?.documentStatus === SaleDocumentStatus.Authorized
      || creditNote?.sriAuthorizationStatus?.trim().toUpperCase()
        === 'AUTORIZADO';

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
      || creditNote?.id !== creditNoteId
      || !isAuthorized
      || !creditNote.authorizationNumber?.trim()
      || creditNote.voidedAt !== null
    ) {
      return;
    }

    this.creditNoteViewingRideId.set(creditNoteId);
    this.sriRide.set(null);
    this.sriRideError.set('');
    this.sriRideLoading.set(true);
    this.sriRideVisible.set(true);

    this.creditNoteService.getSriRide(creditNoteId).pipe(
      finalize(() => {
        if (this.creditNoteViewingRideId() === creditNoteId) {
          this.creditNoteViewingRideId.set(null);
        }
        this.sriRideLoading.set(false);
      })
    ).subscribe({
      next: (ride) => this.sriRide.set(ride),
      error: (error: HttpErrorResponse) => {
        this.sriRideError.set(
          this.resolveCreditNoteSriRideError(error, 'view')
        );
      },
    });
  }

  downloadCreditNoteSriRidePdf(creditNoteId: number): void {
    if (!this.canVoid) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para descargar el RIDE PDF.',
      });
      return;
    }

    const creditNote = this.selectedCreditNote();
    const isAuthorized =
      creditNote?.documentStatus === SaleDocumentStatus.Authorized
      || creditNote?.sriAuthorizationStatus?.trim().toUpperCase()
        === 'AUTORIZADO';

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
      || creditNote?.id !== creditNoteId
      || !isAuthorized
      || !creditNote.authorizationNumber?.trim()
      || creditNote.voidedAt !== null
    ) {
      return;
    }

    this.creditNoteDownloadingRidePdfId.set(creditNoteId);

    this.creditNoteService.getSriRidePdf(creditNoteId).pipe(
      finalize(() => {
        if (this.creditNoteDownloadingRidePdfId() === creditNoteId) {
          this.creditNoteDownloadingRidePdfId.set(null);
        }
      })
    ).subscribe({
      next: (blob) => {
        this.downloadBlob(
          blob,
          this.buildCreditNoteRidePdfFileName(creditNoteId)
        );
        const documentNumber = creditNote.number || `#${creditNoteId}`;
        this.messageService.add({
          severity: 'success',
          summary: 'RIDE PDF descargado',
          detail: `Se descargó el RIDE PDF de ${documentNumber}.`,
        });
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar el RIDE PDF',
          detail: this.resolveCreditNoteSriRideError(error, 'pdf'),
        });
      },
    });
  }

  loadCreditNoteSriAttempts(): void {
    const creditNoteId = this.selectedCreditNoteId();
    if (!creditNoteId) {
      return;
    }

    this.creditNoteSriAttemptsLoading.set(true);
    this.creditNoteSriAttemptsError.set('');

    this.creditNoteService.getSriSubmissionAttempts(creditNoteId).subscribe({
      next: (attempts) => {
        if (this.selectedCreditNoteId() !== creditNoteId) {
          return;
        }

        this.creditNoteSriAttempts.set(attempts);
        this.creditNoteSriAttemptsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.selectedCreditNoteId() !== creditNoteId) {
          return;
        }

        this.creditNoteSriAttemptsLoading.set(false);
        this.creditNoteSriAttemptsError.set(
          this.resolveCreditNoteSriAttemptsError(error)
        );
      },
    });
  }

  openCreditNoteEmailDialog(creditNoteId: number): void {
    if (!this.canSubmitSriDocuments) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para enviar documentos por email.',
      });
      return;
    }

    const creditNote = this.selectedCreditNote();
    const isAuthorized =
      creditNote?.documentStatus === SaleDocumentStatus.Authorized
      || creditNote?.sriAuthorizationStatus?.trim().toUpperCase()
        === 'AUTORIZADO';

    if (
      this.creditNotePreparingSriDraftId() !== null
      || this.creditNoteDownloadingSriXmlId() !== null
      || this.creditNoteSigningSriXmlId() !== null
      || this.creditNoteDownloadingSriSignedXmlId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
      || creditNote?.id !== creditNoteId
    ) {
      return;
    }

    if (
      !isAuthorized
      || creditNote.voidedAt !== null
      || !creditNote.authorizationNumber?.trim()
    ) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Envío de nota de crédito',
        detail: 'Solo puedes enviar una nota de crédito autorizada y no anulada.',
      });
      return;
    }

    this.creditNoteEmailCreditNote.set(creditNote);
    this.creditNoteEmailVisible.set(true);
  }

  onCreditNoteEmailVisibleChange(visible: boolean): void {
    if (
      this.creditNoteEmailSending()
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
    ) {
      return;
    }

    this.creditNoteEmailVisible.set(visible);
    if (!visible) {
      this.creditNoteEmailCreditNote.set(null);
    }
  }

  sendCreditNoteEmail(payload: SendCreditNoteEmailRequest): void {
    const creditNote = this.creditNoteEmailCreditNote();

    if (
      !this.canSubmitSriDocuments
      || !creditNote
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
    ) {
      return;
    }

    this.creditNoteEmailSending.set(true);

    this.creditNoteService.sendSriEmail(creditNote.id, payload).pipe(
      finalize(() => this.creditNoteEmailSending.set(false))
    ).subscribe({
      next: (result) => {
        this.creditNoteEmailVisible.set(false);
        this.creditNoteEmailCreditNote.set(null);

        if (
          this.creditNoteEmailDeliveriesVisible()
          && this.creditNoteEmailDeliveriesCreditNote()?.id === creditNote.id
        ) {
          this.loadCreditNoteEmailDeliveries();
        }

        const documentNumber = result.documentNumber
          || creditNote.number
          || `#${creditNote.id}`;
        this.messageService.add({
          severity: 'success',
          summary: 'Nota de crédito enviada',
          detail: `${documentNumber} fue enviada a ${result.toEmail}.`,
        });
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo enviar la nota de crédito',
          detail: this.resolveCreditNoteEmailError(error),
        });
      },
    });
  }

  openCreditNoteEmailDeliveries(creditNoteId: number): void {
    const creditNote = this.selectedCreditNote();
    const isAuthorized =
      creditNote?.documentStatus === SaleDocumentStatus.Authorized
      || creditNote?.sriAuthorizationStatus?.trim().toUpperCase()
        === 'AUTORIZADO';

    if (
      !this.canVoid
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
      || this.selectedCreditNoteId() !== creditNoteId
      || creditNote?.id !== creditNoteId
      || !isAuthorized
      || creditNote.voidedAt !== null
      || !creditNote.authorizationNumber?.trim()
    ) {
      return;
    }

    this.creditNoteEmailDeliveriesCreditNote.set(creditNote);
    this.creditNoteEmailDeliveries.set([]);
    this.creditNoteEmailDeliveriesError.set('');
    this.creditNoteEmailDeliveriesVisible.set(true);
    this.loadCreditNoteEmailDeliveries();
  }

  onCreditNoteEmailDeliveriesVisibleChange(visible: boolean): void {
    this.creditNoteEmailDeliveriesVisible.set(visible);

    if (!visible) {
      this.creditNoteEmailDeliveriesCreditNote.set(null);
      this.creditNoteEmailDeliveriesLoading.set(false);
      this.creditNoteEmailDeliveries.set([]);
      this.creditNoteEmailDeliveriesError.set('');
    }
  }

  loadCreditNoteEmailDeliveries(
    creditNoteId = this.creditNoteEmailDeliveriesCreditNote()?.id
  ): void {
    if (!creditNoteId) {
      return;
    }

    this.creditNoteEmailDeliveriesLoading.set(true);
    this.creditNoteEmailDeliveriesError.set('');

    this.creditNoteService.getSriEmailDeliveries(creditNoteId).subscribe({
      next: (deliveries) => {
        if (
          this.creditNoteEmailDeliveriesCreditNote()?.id !== creditNoteId
        ) {
          return;
        }

        this.creditNoteEmailDeliveries.set(deliveries);
        this.creditNoteEmailDeliveriesLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (
          this.creditNoteEmailDeliveriesCreditNote()?.id !== creditNoteId
        ) {
          return;
        }

        this.creditNoteEmailDeliveriesLoading.set(false);
        this.creditNoteEmailDeliveriesError.set(
          this.resolveCreditNoteEmailDeliveriesError(error)
        );
      },
    });
  }

  loadCreditNotesHistory(): void {
    const saleId = this.creditNoteEligibilitySaleId();
    if (!saleId) {
      return;
    }

    this.creditNotesHistoryLoading.set(true);
    this.creditNotesHistoryError.set('');

    this.creditNoteService.getByOriginalSale(saleId).subscribe({
      next: (creditNotes) => {
        if (this.creditNoteEligibilitySaleId() !== saleId) {
          return;
        }

        this.creditNotesHistory.set(creditNotes);
        this.creditNotesHistoryLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.creditNoteEligibilitySaleId() !== saleId) {
          return;
        }

        this.creditNotesHistoryLoading.set(false);
        this.creditNotesHistoryError.set(this.resolveCreditNotesHistoryError(error));
      },
    });
  }

  createCreditNoteDraft(payload: CreateCreditNoteDraftRequest): void {
    if (!this.canVoid) {
      this.messageService.add({
        severity: 'error',
        summary: 'Permiso requerido',
        detail: 'No tienes permiso para crear borradores de nota de crédito.',
      });
      return;
    }

    if (this.creditNoteCreating()) {
      return;
    }

    this.creditNoteCreating.set(true);
    this.creditNoteService.createDraft(payload).subscribe({
      next: (creditNote) => {
        this.creditNoteCreating.set(false);
        const documentNumber = creditNote.number || `#${creditNote.id}`;
        const total = new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
        }).format(creditNote.total);

        this.messageService.add({
          severity: 'success',
          summary: 'Borrador creado',
          detail: `${documentNumber} por ${total}.`,
        });
        this.loadCreditNoteEligibility();
        this.loadCreditNotesHistory();
      },
      error: (error: HttpErrorResponse) => {
        this.creditNoteCreating.set(false);
        const code = readErrorCode(error);

        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo crear el borrador',
          detail: this.resolveCreditNoteDraftError(error),
        });

        if (
          code === 'CREDIT_NOTE_QUANTITY_EXCEEDS_AVAILABLE'
          || code === 'CREDIT_NOTE_ORIGINAL_SALE_FULLY_CREDITED'
        ) {
          this.loadCreditNoteEligibility();
          this.loadCreditNotesHistory();
        }
      },
    });
  }

  openCancelCreditNoteDraft(creditNote: CreditNoteListItem): void {
    if (
      !this.canVoid
      || !creditNote.canCancelDraft
      || this.creditNoteCreating()
      || this.creditNoteCancellingId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
    ) {
      return;
    }

    this.creditNoteToCancel.set(creditNote);
    this.creditNoteCancelVisible.set(true);
  }

  onCancelCreditNoteVisibleChange(visible: boolean): void {
    if (!visible && this.creditNoteCancellingId() !== null) {
      return;
    }

    this.creditNoteCancelVisible.set(visible);
    if (!visible) {
      this.creditNoteToCancel.set(null);
    }
  }

  cancelCreditNoteDraft(reason: string): void {
    const creditNote = this.creditNoteToCancel();
    if (
      !this.canVoid
      || !creditNote?.canCancelDraft
      || this.creditNoteCreating()
      || this.creditNoteCancellingId() !== null
      || this.creditNoteSubmittingSriId() !== null
      || this.creditNoteCheckingAuthorizationId() !== null
      || this.creditNoteDownloadingAuthorizedXmlId() !== null
      || this.creditNoteViewingRideId() !== null
      || this.creditNoteDownloadingRidePdfId() !== null
      || this.creditNoteInventoryReturningId() !== null
      || this.creditNoteRefundingId() !== null
      || this.creditNoteEmailSending()
    ) {
      return;
    }

    this.creditNoteCancellingId.set(creditNote.id);
    this.creditNoteService.cancelDraft(creditNote.id, { reason }).subscribe({
      next: (cancelledCreditNote) => {
        this.creditNoteCancellingId.set(null);
        this.creditNoteCancelVisible.set(false);
        this.creditNoteToCancel.set(null);

        this.messageService.add({
          severity: 'success',
          summary: 'Borrador cancelado',
          detail: `${cancelledCreditNote.number || `#${cancelledCreditNote.id}`} fue cancelado.`,
        });
        this.loadCreditNoteEligibility();
        this.loadCreditNotesHistory();
        if (
          this.creditNoteDetailVisible()
          && this.selectedCreditNoteId() === cancelledCreditNote.id
        ) {
          this.loadCreditNoteDetail();
        }
      },
      error: (error: HttpErrorResponse) => {
        this.creditNoteCancellingId.set(null);
        const code = readErrorCode(error);

        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo cancelar el borrador',
          detail: this.resolveCreditNoteCancellationError(error),
        });

        if (
          code === 'CREDIT_NOTE_DRAFT_ALREADY_CANCELLED'
          || code === 'CREDIT_NOTE_DRAFT_NOT_CANCELLABLE'
          || code === 'CREDIT_NOTE_DRAFT_SRI_PROCESS_STARTED'
        ) {
          this.creditNoteCancelVisible.set(false);
          this.creditNoteToCancel.set(null);
          this.loadCreditNoteEligibility();
          this.loadCreditNotesHistory();
          if (
            this.creditNoteDetailVisible()
            && this.selectedCreditNoteId() === creditNote.id
          ) {
            this.loadCreditNoteDetail();
          }
        }
      },
    });
  }

  onCreditNoteEligibilityVisibleChange(visible: boolean): void {
    if (
      !visible
      && (
        this.creditNoteCreating()
        || this.creditNoteCancellingId() !== null
        || this.creditNotePreparingSriDraftId() !== null
        || this.creditNoteDownloadingSriXmlId() !== null
        || this.creditNoteSigningSriXmlId() !== null
        || this.creditNoteDownloadingSriSignedXmlId() !== null
        || this.creditNoteSubmittingSriId() !== null
        || this.creditNoteCheckingAuthorizationId() !== null
        || this.creditNoteDownloadingAuthorizedXmlId() !== null
        || this.creditNoteViewingRideId() !== null
        || this.creditNoteDownloadingRidePdfId() !== null
        || this.creditNoteInventoryReturningId() !== null
        || this.creditNoteRefundingId() !== null
        || this.creditNoteEmailSending()
      )
    ) {
      return;
    }

    this.creditNoteEligibilityVisible.set(visible);

    if (!visible) {
      this.creditNoteCreating.set(false);
      this.creditNoteEligibilityLoading.set(false);
      this.creditNoteEligibilityError.set('');
      this.creditNoteEligibility.set(null);
      this.creditNoteEligibilitySaleId.set(null);
      this.creditNotesHistory.set([]);
      this.creditNotesHistoryLoading.set(false);
      this.creditNotesHistoryError.set('');
      this.creditNoteCancelVisible.set(false);
      this.creditNoteToCancel.set(null);
      this.creditNoteCancellingId.set(null);
      this.creditNoteDetailVisible.set(false);
      this.creditNoteDetailLoading.set(false);
      this.creditNoteDetailError.set('');
      this.selectedCreditNote.set(null);
      this.selectedCreditNoteId.set(null);
      this.creditNotePreparingSriDraftId.set(null);
      this.creditNoteDownloadingSriXmlId.set(null);
      this.creditNoteSigningSriXmlId.set(null);
      this.creditNoteDownloadingSriSignedXmlId.set(null);
      this.creditNoteSubmittingSriId.set(null);
      this.creditNoteCheckingAuthorizationId.set(null);
      this.creditNoteDownloadingAuthorizedXmlId.set(null);
      this.creditNoteViewingRideId.set(null);
      this.creditNoteDownloadingRidePdfId.set(null);
      this.creditNoteSriAttempts.set([]);
      this.creditNoteSriAttemptsLoading.set(false);
      this.creditNoteSriAttemptsError.set('');
      this.resetCreditNoteInventoryReturnState();
      this.resetCreditNoteRefundState();
      this.resetCreditNoteEmailState();
    }
  }

  openInvoiceEmailDeliveries(saleId: number): void {
    const sale = this.selectedSale()?.id === saleId ? this.selectedSale() : null;
    this.invoiceEmailDeliveriesSale.set(sale);
    this.invoiceEmailDeliveriesVisible.set(true);
    this.loadInvoiceEmailDeliveries(saleId);
  }

  loadInvoiceEmailDeliveries(saleId = this.invoiceEmailDeliveriesSale()?.id): void {
    if (!saleId) {
      return;
    }

    this.invoiceEmailDeliveriesLoading.set(true);
    this.invoiceEmailDeliveriesError.set('');

    this.workstationService.getSaleInvoiceEmailDeliveries(saleId).subscribe({
      next: (deliveries) => {
        this.invoiceEmailDeliveries.set(deliveries);
        this.invoiceEmailDeliveriesLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.invoiceEmailDeliveriesLoading.set(false);
        this.invoiceEmailDeliveriesError.set(
          this.workstationService.resolveBusinessError(error) || 'No se pudo cargar el historial de emails.'
        );
      },
    });
  }

  openSriRide(saleId: number): void {
    this.sriRide.set(null);
    this.sriRideError.set('');
    this.sriRideLoading.set(true);
    this.sriRideVisible.set(true);

    this.workstationService.getSriRide(saleId).subscribe({
      next: (ride) => {
        this.sriRide.set(ride);
        this.sriRideLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.sriRideLoading.set(false);
        this.sriRideError.set(this.workstationService.resolveBusinessError(error));
      },
    });
  }

  downloadSriXmlDraft(saleId: number): void {
    this.workstationService.getSriXmlDraft(saleId).subscribe({
      next: (blob) => this.downloadBlob(blob, this.buildXmlFileName(saleId, 'draft')),
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  downloadSriSignedXml(saleId: number): void {
    this.workstationService.getSriSignedXml(saleId).subscribe({
      next: (blob) => this.downloadBlob(blob, this.buildXmlFileName(saleId, 'signed')),
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  downloadSriAuthorizedXml(saleId: number): void {
    this.workstationService.getSriAuthorizedXml(saleId).subscribe({
      next: (blob) => this.downloadBlob(blob, this.buildAuthorizedXmlFileName(saleId)),
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  downloadSriRidePdf(saleId: number): void {
    if (this.sriRidePdfDownloadingSaleId()) {
      return;
    }

    this.sriRidePdfDownloadingSaleId.set(saleId);

    this.workstationService.getSriRidePdf(saleId).pipe(
      finalize(() => this.sriRidePdfDownloadingSaleId.set(null))
    ).subscribe({
      next: (blob) => {
        this.downloadBlob(blob, this.buildRidePdfFileName(saleId));
        this.messageService.add({
          severity: 'success',
          summary: 'RIDE PDF descargado',
          detail: 'El RIDE PDF fue descargado correctamente.',
        });
      },
      error: (error: HttpErrorResponse) => {
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo descargar el RIDE PDF',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  openInvoiceEmailDialog(saleId: number): void {
    const sale = this.selectedSale()?.id === saleId ? this.selectedSale() : null;

    if (!sale || sale.documentType !== SaleDocumentType.Invoice || sale.isVoided || !this.isSriAuthorized(sale)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Envio de factura',
        detail: 'Solo puedes enviar por email una factura autorizada y no anulada.',
      });
      return;
    }

    this.invoiceEmailSale.set(sale);
    this.invoiceEmailRequest = undefined;
    this.invoiceEmailAction.set('draft');
    this.invoiceEmailVisible.set(true);
  }

  onInvoiceEmailVisibleChange(visible: boolean): void {
    if (this.invoiceEmailSending()) {
      return;
    }

    this.invoiceEmailVisible.set(visible);

    if (!visible) {
      this.invoiceEmailSale.set(null);
    }
  }

  sendInvoiceEmail(payload: SendSaleInvoiceEmailRequest): void {
    const sale = this.invoiceEmailSale();
    const action = this.invoiceEmailAction();

    if (!sale || this.invoiceEmailSending() || action === 'blocked' || action === 'new') {
      return;
    }

    this.invoiceEmailRequest ??= { ...payload, requestId: crypto.randomUUID() };
    if (action === 'confirm') this.invoiceEmailRequest.confirmResend = true;
    const request = { confirmResend: false, ...this.invoiceEmailRequest };
    this.invoiceEmailSending.set(true);

    this.workstationService.sendSaleInvoiceEmail(sale.id, request).pipe(
      finalize(() => this.invoiceEmailSending.set(false))
    ).subscribe({
      next: () => {
        this.invoiceEmailVisible.set(false);
        this.invoiceEmailSale.set(null);
        this.reloadInvoiceEmailDeliveriesIfOpen(sale.id);
        this.messageService.add({
          severity: 'success',
          summary: 'Factura aceptada por SMTP',
        });
      },
      error: (error: HttpErrorResponse) => {
        this.invoiceEmailAction.set(invoiceEmailActionAfterError(readErrorCode(error)));
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo enviar la factura por email',
          detail: this.resolveInvoiceEmailError(error),
        });
      },
    });
  }

  newInvoiceEmail(): void {
    if (this.invoiceEmailAction() !== 'new') return;
    this.invoiceEmailRequest = undefined;
    this.invoiceEmailAction.set('draft');
  }

  openSaleDetail(saleId: number): void {
    this.saleDetailVisible.set(true);
    this.selectedSale.set(null);

    this.workstationService.getSaleDetail(saleId).subscribe({
      next: (sale) => this.selectedSale.set(sale),
      error: () => {
        this.saleDetailVisible.set(false);
        this.messageService.add({ severity: 'error', summary: 'Detalle', detail: 'No se pudo obtener el detalle de la venta.' });
      },
    });
  }

  openSaleDetailFromRecent(saleId: number): void {
    this.recentSalesVisible.set(false);
    this.openSaleDetail(saleId);
  }

  openVoidDialog(sale: SaleListItem): void {
    this.saleToVoid.set(sale);
    this.voidVisible.set(true);
  }

  openVoidDialogFromRecent(sale: SaleListItem): void {
    this.recentSalesVisible.set(false);
    this.openVoidDialog(sale);
  }

  confirmVoid(reason: string): void {
    const sale = this.saleToVoid();
    if (!sale) {
      return;
    }

    this.voidLoading.set(true);
    this.workstationService.voidSale(sale.id, { reason }).subscribe({
      next: () => {
        this.voidLoading.set(false);
        this.voidVisible.set(false);
        this.saleToVoid.set(null);
        this.messageService.add({ severity: 'success', summary: 'Venta anulada', detail: 'La venta fue anulada correctamente.' });
        this.refreshOperationalData();
        if (this.selectedSale()?.id === sale.id) {
          this.openSaleDetail(sale.id);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.voidLoading.set(false);

        if (this.workstationService.isBusinessError(error, 'SALE_VOID_CASH_SESSION_REQUIRED')) {
          this.currentCashSession.set(null);
          this.loadCurrentCashSession();
          this.messageService.add({
            severity: 'warn',
            summary: 'Caja requerida para devolución',
            detail: this.workstationService.resolveBusinessError(error),
          });
          return;
        }

        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo anular',
          detail: this.workstationService.resolveBusinessError(error),
        });
      },
    });
  }

  handleUnavailableProductSelection(product: PosProduct): void {
    if (!this.inventoryAvailable()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Inventario no disponible',
        detail: 'No se puede agregar productos mientras el stock no esté disponible.',
      });
      return;
    }

    this.messageService.add({
      severity: 'warn',
      summary: 'Producto no disponible',
      detail: `"${product.name}" no tiene stock disponible.`,
    });
  }

  onQuickSearchVisibleChange(visible: boolean): void {
    this.quickSearchVisible.set(visible);

    if (!visible) {
      this.focusMainSearch();
    }
  }

  handleQuickProductSelection(product: PosProduct): void {
    if (this.addProduct(product)) {
      this.searchTerm.set('');
    }
  }

  private hasActiveSriProcessing(): boolean {
    return !!(
      this.sriProcessingSaleId()
      || this.sriSigningSaleId()
      || this.sriSubmittingSaleId()
      || this.sriCheckingAuthorizationSaleId()
    );
  }

  private getSriWorkflowValidationMessage(sale: Sale): string | null {
    if (!sale.id) {
      return 'La venta no es válida para procesamiento SRI.';
    }

    if (sale.documentType !== SaleDocumentType.Invoice) {
      return 'Solo las facturas pueden procesarse con SRI.';
    }

    if (sale.isVoided) {
      return 'No se puede procesar SRI para una venta anulada.';
    }

    if (this.isSriAuthorized(sale)) {
      return 'El comprobante ya está autorizado por SRI.';
    }

    if (!sale.hasSriXmlDraft) {
      return 'La factura no tiene XML draft disponible para procesar SRI.';
    }

    return null;
  }

  private runSriWorkflow(sale: Sale): Observable<Sale> {
    return this.ensureSriXmlSigned(sale).pipe(
      switchMap((signedSale) => this.submitSignedXmlIfNeeded(signedSale)),
      switchMap((submittedSale) => this.workstationService.checkSriAuthorization(submittedSale.id))
    );
  }

  private ensureSriXmlSigned(sale: Sale): Observable<Sale> {
    if (sale.hasSriSignedXml) {
      return of(sale);
    }

    return this.workstationService.signInvoiceXml(sale.id).pipe(
      tap((signedSale) => this.selectedSale.set(signedSale))
    );
  }

  private submitSignedXmlIfNeeded(sale: Sale): Observable<Sale> {
    if (this.isSriReceived(sale)) {
      return of(sale);
    }

    return this.workstationService.submitSriInvoice(sale.id).pipe(
      tap((submittedSale) => {
        this.selectedSale.set(submittedSale);
        this.messageService.add({
          severity: 'success',
          summary: 'Recibido por SRI',
          detail: 'Comprobante recibido por SRI. La autorización aún está pendiente.',
        });
      })
    );
  }

  private handleSriWorkflowSuccess(sale: Sale): void {
    this.selectedSale.set(sale);

    if (this.isSriAuthorized(sale)) {
      this.messageService.add({
        severity: 'success',
        summary: 'Autorizado por SRI',
        detail: 'Comprobante autorizado por SRI.',
      });
      return;
    }

    if (this.isSriAuthorizationPending(sale)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Autorización pendiente',
        detail: 'Comprobante recibido por SRI. La autorización aún está pendiente.',
      });
      return;
    }

    if (this.isSriAuthorizationRejected(sale)) {
      this.messageService.add({
        severity: 'error',
        summary: 'Autorización SRI',
        detail: sale.sriLastSubmissionError || 'El SRI no autorizó el comprobante. Revisa el historial de intentos.',
      });
      return;
    }

    if (this.isSriReceptionRejected(sale)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Recepción SRI',
        detail: sale.sriLastSubmissionError || 'El SRI devolvió el comprobante. Revisa el historial de intentos.',
      });
      return;
    }

    this.messageService.add({
      severity: 'info',
      summary: 'Consulta SRI',
      detail: 'Consulta de autorización realizada.',
    });
  }

  private handleSriWorkflowError(error: unknown): void {
    if (!(error instanceof HttpErrorResponse)) {
      this.messageService.add({
        severity: 'error',
        summary: 'Procesamiento SRI',
        detail: 'No se pudo completar el procesamiento SRI.',
      });
      return;
    }

    if (this.workstationService.isBusinessError(error, 'SRI_AUTHORIZATION_PENDING')) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Autorización pendiente',
        detail: 'Comprobante recibido por SRI. La autorización aún está pendiente.',
      });
      return;
    }

    if (this.workstationService.isBusinessError(error, 'SRI_RECEPTION_REJECTED')) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Recepción SRI',
        detail: this.workstationService.resolveBusinessError(error),
      });
      return;
    }

    if (this.workstationService.isBusinessError(error, 'SRI_AUTHORIZATION_REJECTED')) {
      this.messageService.add({
        severity: 'error',
        summary: 'Autorización SRI',
        detail: this.workstationService.resolveBusinessError(error),
      });
      return;
    }

    this.messageService.add({
      severity: 'error',
      summary: 'Procesamiento SRI',
      detail: this.workstationService.resolveBusinessError(error) || 'No se pudo completar el procesamiento SRI.',
    });
  }

  private refreshSriWorkflowContext(saleId: number): void {
    this.refreshSelectedSale(saleId);
    this.loadSales();
    this.reloadSriAttemptsIfOpen(saleId);
  }

  private isSriReceived(sale: Sale): boolean {
    return this.normalizeSriStatus(sale.sriReceptionStatus) === 'RECIBIDA';
  }

  private isSriReceptionRejected(sale: Sale): boolean {
    return this.normalizeSriStatus(sale.sriReceptionStatus) === 'DEVUELTA';
  }

  private isSriAuthorized(sale: Sale): boolean {
    return sale.documentStatus === SaleDocumentStatus.Authorized
      || this.normalizeSriStatus(sale.sriAuthorizationStatus) === 'AUTORIZADO';
  }

  private isSriAuthorizationPending(sale: Sale): boolean {
    return this.normalizeSriStatus(sale.sriAuthorizationStatus) === 'PENDIENTE';
  }

  private isSriAuthorizationRejected(sale: Sale): boolean {
    const authorizationStatus = this.normalizeSriStatus(sale.sriAuthorizationStatus);

    return sale.documentStatus === SaleDocumentStatus.Rejected
      || authorizationStatus === 'NO AUTORIZADO'
      || authorizationStatus === 'NO_AUTORIZADO';
  }

  private normalizeSriStatus(status: string | null | undefined): string {
    return status?.trim().toUpperCase() ?? '';
  }

  private applyCatalogSnapshot(snapshot: PosCatalogSnapshot): void {
    this.inventoryAvailable.set(snapshot.inventoryAvailable);

    // getProductsWithStock() is now an availability probe only. Its intentionally
    // empty product list must never be treated as a replacement catalog because
    // doing so would reconcile away products already present in an active cart.
    if (snapshot.inventoryAvailable) {
      this.inventoryError.set('');
      return;
    }

    this.inventoryError.set('No se pudo cargar el stock. Intenta refrescar antes de vender.');
  }

  private ensureCashSessionReady(): boolean {
    if (this.hasOpenCashSession()) {
      return true;
    }

    this.messageService.add({
      severity: 'warn',
      summary: 'Caja requerida',
      detail: 'Debes abrir caja antes de vender.',
    });
    return false;
  }

  private ensureInvoiceCustomerFiscalData(): boolean {
    if (this.selectedDocumentType() !== SaleDocumentType.Invoice) {
      return true;
    }

    const customer = this.selectedCustomer();
    if (!customer) {
      return true;
    }

    const identificationType = customer.identificationType?.trim() ?? '';
    const identification = customer.identification?.trim() ?? '';
    const message = this.validateInvoiceCustomerIdentification(identificationType, identification);

    if (!message) {
      return true;
    }

    this.messageService.add({
      severity: 'warn',
      summary: 'Datos fiscales del cliente',
      detail: message,
    });
    return false;
  }

  private validateInvoiceCustomerIdentification(identificationType: string, identification: string): string {
    if (!identificationType || !identification) {
      return 'Completa el tipo y numero de identificacion del cliente para emitir factura.';
    }

    switch (identificationType) {
      case '04':
        return /^\d{13}$/.test(identification) ? '' : 'El RUC debe tener 13 digitos.';
      case '05':
        return /^\d{10}$/.test(identification) ? '' : 'La cedula debe tener 10 digitos.';
      case '06':
        return /^[A-Za-z0-9]{1,20}$/.test(identification) ? '' : 'El pasaporte debe ser alfanumerico y maximo 20 caracteres.';
      case '07':
        return identification === '9999999999999' ? '' : 'Consumidor final debe usar identificacion 9999999999999.';
      default:
        return 'Selecciona un tipo de identificacion valido para emitir factura.';
    }
  }

  private refreshOperationalData(): void {
    if (this.canSell) {
      this.loadProducts();
      this.loadCurrentCashSession();
    }

    if (this.canReadReports) {
      this.loadSales();
    }
  }

  private refreshSelectedSale(saleId: number): void {
    if (this.selectedSale()?.id !== saleId) {
      return;
    }

    this.workstationService.getSaleDetail(saleId).subscribe({
      next: (sale) => this.selectedSale.set(sale),
      error: () => undefined,
    });

    this.loadSales();
  }

  private reloadSriAttemptsIfOpen(saleId: number): void {
    if (this.sriAttemptsVisible() && this.sriAttemptsSale()?.id === saleId) {
      this.loadSriAttempts(saleId);
    }
  }

  private reloadInvoiceEmailDeliveriesIfOpen(saleId: number): void {
    if (this.invoiceEmailDeliveriesVisible() && this.invoiceEmailDeliveriesSale()?.id === saleId) {
      this.loadInvoiceEmailDeliveries(saleId);
    }
  }

  private reconcileCartWithCatalog(): void {
    if (this.checkoutLocked()) return;
    const stockMap = new Map(this.allProducts().map((product) => [product.id, product]));

    this.cart.update((items) =>
      items
        .map((item) => {
          const product = stockMap.get(item.productId);

          if (!product) return item;

          const nextStock = this.inventoryAvailable() ? product.stock : item.stock;

          return {
            ...item,
            productName: product.name,
            unitPrice: item.unitPrice,
            stock: nextStock,
            product,
          };
        })
        .filter((item): item is CartItem => !!item)
    );

    this.ensureActiveCartLine();
  }

  private refreshCartStock(): void {
    const generation = ++this.cartStockGeneration;
    const scope = this.checkoutScope();
    const cart = this.cart();
    this.subscriptions.push(this.catalogService.refreshCartProducts(cart.map(item => item.productId)).subscribe({
      next: products => {
        if (this.destroyed || generation !== this.cartStockGeneration || scope !== this.checkoutScope() || this.checkoutLocked()) return;
        const byId = new Map(products.map(p => [p.id, p]));
        this.cart.update(items => items.map(item => {
          const current = byId.get(item.productId);
          return { ...item, stock: current?.isActive ? current.stock : 0,
            product: current ?? { ...item.product, isActive: false, tracksInventory: true } };
        }));
      },
      error: () => { if (!this.destroyed && generation === this.cartStockGeneration && scope === this.checkoutScope()) this.inventoryAvailable.set(false); },
    }));
  }

  private findCartItemsExceedingStock(): CartItem[] {
    if (!this.inventoryAvailable()) {
      return [];
    }

    return this.cart().filter((item) => !item.product.isActive
      || (item.product.tracksInventory !== false && item.quantity > item.stock));
  }

  private buildStockValidationMessage(items: CartItem[]): string {
    const [firstItem] = items;
    if (!firstItem) {
      return 'Hay productos con cantidades mayores al stock disponible.';
    }

    if (items.length === 1) {
      return `"${firstItem.productName}" supera el stock disponible (${firstItem.stock}).`;
    }

    return 'Hay varios productos con cantidades mayores al stock disponible.';
  }

  private notifyStockLimit(productName: string, stock: number): void {
    this.messageService.add({
      severity: 'warn',
      summary: 'Stock máximo alcanzado',
      detail: `"${productName}" solo tiene ${stock} unidades disponibles.`,
    });
  }

  private normalizeDiscount(value: number, maxValue: number): number {
    return roundMoney(Math.min(Math.max(Number(value) || 0, 0), Math.max(maxValue, 0)));
  }

  private handleCartKeyboardShortcut(event: KeyboardEvent): void {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey
      || !this.canSell || !this.cart().length || this.hasCartKeyboardModal(target)) {
      return;
    }

    const key = event.key;
    if (event.altKey) {
      if (key.toLowerCase() === 'q' && !event.repeat && !event.shiftKey && !this.checkoutLocked()) {
        this.toggleCartQuantityFocus(event, target);
      }
      return;
    }

    if (this.isEditableTarget(target) && !this.isEmptyMainSearch(target)) return;

    if (key === 'ArrowDown') {
      this.moveActiveLine(1);
      event.preventDefault();
      return;
    }

    if (key === 'ArrowUp') {
      this.moveActiveLine(-1);
      event.preventDefault();
      return;
    }

    if (key === '+' || key === '=') {
      this.adjustActiveLineQuantity(1);
      event.preventDefault();
      return;
    }

    if (key === '-' || key === '_') {
      this.adjustActiveLineQuantity(-1);
      event.preventDefault();
      return;
    }

    if (key === 'Delete') {
      this.removeActiveLine();
      event.preventDefault();
    }
  }

  private hasCartKeyboardModal(target: HTMLElement | null): boolean {
    return !!target?.closest('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')
      || this.quickSearchVisible()
      || this.customerSelectorVisible()
      || this.checkoutVisible()
      || this.quickProductsEditorVisible()
      || this.recentSalesVisible()
      || this.saleDetailVisible()
      || this.voidVisible()
      || this.receiptVisible()
      || this.creditNoteEligibilityVisible()
      || this.creditNoteCancelVisible()
      || this.creditNoteDetailVisible()
      || this.creditNoteInventoryReturnVisible()
      || this.creditNoteRefundVisible()
      || this.creditNoteEmailVisible()
      || this.creditNoteEmailDeliveriesVisible()
      || this.sriAttemptsVisible()
      || this.sriRideVisible()
      || this.invoiceEmailVisible()
      || this.invoiceEmailDeliveriesVisible();
  }

  private toggleCartQuantityFocus(event: KeyboardEvent, target: HTMLElement | null): void {
    if (this.cartWorkstation?.isQuantityInput(target)) {
      if (this.productSearchPanel?.focusSearchInputNow()) event.preventDefault();
    } else if (this.isEmptyMainSearch(target)) {
      const item = this.getActiveCartItem();
      if (item && this.cartWorkstation?.focusQuantity(item.productId)) event.preventDefault();
    }
  }

  private isEditableTarget(target: HTMLElement | null): boolean {
    if (!target) {
      return false;
    }

    const tagName = target.tagName.toLowerCase();
    return tagName === 'input' || tagName === 'textarea' || tagName === 'select'
      || target.isContentEditable;
  }

  private isEmptyMainSearch(target: HTMLElement | null): boolean {
    return target instanceof HTMLInputElement
      && this.productSearchPanel?.isSearchInput(target) === true
      && !this.searchTerm().trim();
  }

  private moveActiveLine(direction: 1 | -1): void {
    const items = this.cart();
    if (!items.length) {
      this.activeCartProductId.set(null);
      return;
    }

    const currentIndex = Math.max(
      items.findIndex((item) => item.productId === this.activeCartProductId()),
      0
    );
    const nextIndex = Math.min(Math.max(currentIndex + direction, 0), items.length - 1);
    this.revealCartLine(items[nextIndex].productId);
  }

  private revealCartLine(productId: number): void {
    this.activeCartProductId.set(productId);
    this.cartRevealRequest.set({ productId });
  }

  private adjustActiveLineQuantity(delta: 1 | -1): void {
    const activeItem = this.getActiveCartItem();
    if (!activeItem) {
      return;
    }

    const nextQuantity = Math.max(1, activeItem.quantity + delta);
    this.updateQuantity({ productId: activeItem.productId, quantity: nextQuantity });
  }

  private removeActiveLine(): void {
    const activeItem = this.getActiveCartItem();
    if (!activeItem) {
      return;
    }

    this.removeItem(activeItem.productId);
  }

  private getActiveCartItem(): CartItem | null {
    this.ensureActiveCartLine();
    return this.cart().find((item) => item.productId === this.activeCartProductId()) ?? null;
  }

  private moveActiveLineAfterRemoval(removedIndex: number): void {
    const items = this.cart();

    if (!items.length) {
      this.activeCartProductId.set(null);
      return;
    }

    const nextIndex = Math.min(Math.max(removedIndex, 0), items.length - 1);
    this.activeCartProductId.set(items[nextIndex].productId);
  }

  private ensureActiveCartLine(): void {
    const items = this.cart();

    if (!items.length) {
      this.activeCartProductId.set(null);
      return;
    }

    const activeProductId = this.activeCartProductId();
    if (!activeProductId || !items.some((item) => item.productId === activeProductId)) {
      this.activeCartProductId.set(items[items.length - 1].productId);
    }
  }

  private findExactIdentifierMatch(value: string): PosProduct | null {
    const term = value.trim().toLowerCase();
    if (!term.length) {
      return null;
    }

    return this.allProducts().find((product) =>
      this.sameIdentifier(product.barcode, term) || this.sameIdentifier(product.internalCode, term)
    ) ?? null;
  }

  private productMatchesTerm(product: PosProduct, term: string): boolean {
    return this.productSearchText(product).some((value) => value.includes(term));
  }

  private productMatchRank(product: PosProduct, term: string): number {
    if (this.sameIdentifier(product.barcode, term) || this.sameIdentifier(product.internalCode, term)) {
      return 0;
    }

    if (product.name.toLowerCase().startsWith(term)) {
      return 1;
    }

    return 2;
  }

  private sameIdentifier(value: string | null | undefined, term: string): boolean {
    return !!value && value.trim().toLowerCase() === term;
  }

  private productSearchText(product: PosProduct): string[] {
    return [product.name, product.barcode ?? '', product.internalCode ?? '']
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value.length > 0);
  }

  private focusMainSearch(): void {
    this.productSearchPanel?.focusSearchInput();
  }

  private downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  private buildXmlFileName(saleId: number, suffix: 'draft' | 'signed'): string {
    const sale = this.selectedSale()?.id === saleId ? this.selectedSale() : null;
    const fallback = this.sales().find((item) => item.id === saleId);
    const identifier = sale?.number ?? fallback?.number ?? String(saleId);
    return `factura-${this.sanitizeFileNamePart(identifier)}-${suffix}.xml`;
  }

  private buildCreditNoteXmlDraftFileName(creditNoteId: number): string {
    const creditNote = this.selectedCreditNoteId() === creditNoteId
      ? this.selectedCreditNote()
      : null;
    const identifier = creditNote?.number ?? String(creditNoteId);

    return `nota-credito-${this.sanitizeFileNamePart(identifier)}-draft.xml`;
  }

  private buildCreditNoteSignedXmlFileName(creditNoteId: number): string {
    const creditNote = this.selectedCreditNoteId() === creditNoteId
      ? this.selectedCreditNote()
      : null;
    const identifier = creditNote?.number ?? String(creditNoteId);

    return `nota-credito-${this.sanitizeFileNamePart(identifier)}-firmado.xml`;
  }

  private buildCreditNoteAuthorizedXmlFileName(creditNoteId: number): string {
    const creditNote = this.selectedCreditNoteId() === creditNoteId
      ? this.selectedCreditNote()
      : null;
    const identifier = creditNote?.number ?? String(creditNoteId);

    return `nota-credito-${this.sanitizeFileNamePart(identifier)}-autorizado.xml`;
  }

  private buildCreditNoteRidePdfFileName(creditNoteId: number): string {
    const creditNote = this.selectedCreditNoteId() === creditNoteId
      ? this.selectedCreditNote()
      : null;
    const identifier = creditNote?.number ?? String(creditNoteId);

    return `nota-credito-${this.sanitizeFileNamePart(identifier)}-RIDE.pdf`;
  }

  private buildAuthorizedXmlFileName(saleId: number): string {
    const sale = this.selectedSale()?.id === saleId ? this.selectedSale() : null;
    const fallback = this.sales().find((item) => item.id === saleId);
    const identifier = sale?.number ?? fallback?.number;
    const prefix = identifier ? this.sanitizeFileNamePart(identifier) : `sale-${saleId}`;
    return `${prefix}-authorized.xml`;
  }

  private buildRidePdfFileName(saleId: number): string {
    const sale = this.selectedSale()?.id === saleId ? this.selectedSale() : null;
    const fallback = this.sales().find((item) => item.id === saleId);
    const identifier = sale?.number ?? fallback?.number;
    const prefix = identifier ? this.sanitizeFileNamePart(identifier) : `sale-${saleId}`;
    return `${prefix}-RIDE.pdf`;
  }

  private sanitizeFileNamePart(value: string): string {
    return value.trim().replace(/[^a-zA-Z0-9-]/g, '-') || 'sin-numero';
  }

  private formatDateOnly(value: string | null | undefined): string {
    if (!value) {
      return '-';
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) {
      return '-';
    }

    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  private resetCreditNoteRefundState(): void {
    this.creditNoteRefundVisible.set(false);
    this.creditNoteRefundCreditNote.set(null);
    this.creditNoteRefundingId.set(null);
  }

  private resetCreditNoteInventoryReturnState(): void {
    this.creditNoteInventoryReturnVisible.set(false);
    this.creditNoteInventoryReturnCreditNote.set(null);
    this.creditNoteInventoryReturningId.set(null);
  }

  private resetCreditNoteEmailState(): void {
    this.creditNoteEmailVisible.set(false);
    this.creditNoteEmailCreditNote.set(null);
    this.creditNoteEmailSending.set(false);
    this.creditNoteEmailDeliveriesVisible.set(false);
    this.creditNoteEmailDeliveriesLoading.set(false);
    this.creditNoteEmailDeliveriesError.set('');
    this.creditNoteEmailDeliveries.set([]);
    this.creditNoteEmailDeliveriesCreditNote.set(null);
  }

  private closeContextualDialog(): void {
    if (this.quickProductsEditorVisible()) return;
    if (this.checkoutLoading()) return;
    if (this.creditNoteRefundVisible()) {
      this.onCreditNoteRefundVisibleChange(false);
      return;
    }

    if (this.creditNoteInventoryReturnVisible()) {
      if (this.creditNoteInventoryReturningId() !== null) {
        return;
      }

      this.onCreditNoteInventoryReturnVisibleChange(false);
      return;
    }

    if (this.creditNoteEmailVisible()) {
      this.onCreditNoteEmailVisibleChange(false);
      return;
    }

    if (this.creditNoteEmailDeliveriesVisible()) {
      this.onCreditNoteEmailDeliveriesVisibleChange(false);
      return;
    }

    if (this.creditNoteDetailVisible()) {
      this.onCreditNoteDetailVisibleChange(false);
      return;
    }

    if (this.quickSearchVisible()) {
      this.quickSearchVisible.set(false);
      this.focusMainSearch();
      return;
    }

    if (this.customerSelectorVisible()) {
      this.customerSelectorVisible.set(false);
      this.focusMainSearch();
      return;
    }

    if (this.checkoutVisible()) {
      this.setCheckoutVisible(false);
      return;
    }

    if (this.recentSalesVisible()) {
      this.onRecentSalesVisibleChange(false);
      return;
    }

    if (this.saleDetailVisible()) {
      if (this.creditNoteCancelVisible()) {
        if (this.creditNoteCancellingId() !== null) {
          return;
        }

        this.onCancelCreditNoteVisibleChange(false);
        return;
      }

      if (this.creditNoteEligibilityVisible()) {
        if (this.creditNoteCreating() || this.creditNoteCancellingId() !== null) {
          return;
        }

        this.onCreditNoteEligibilityVisibleChange(false);
        return;
      }

      if (this.invoiceEmailVisible()) {
        this.onInvoiceEmailVisibleChange(false);
        return;
      }

      if (this.sriAttemptsVisible()) {
        this.sriAttemptsVisible.set(false);
        return;
      }

      if (this.invoiceEmailDeliveriesVisible()) {
        this.invoiceEmailDeliveriesVisible.set(false);
        return;
      }

      this.saleDetailVisible.set(false);
      this.focusMainSearch();
      return;
    }

    if (this.voidVisible()) {
      this.voidVisible.set(false);
      this.focusMainSearch();
    }
  }

  private resolveInvoiceEmailError(error: HttpErrorResponse): string {
    const issue = invoiceEmailIssueLabel(readErrorCode(error));
    if (issue) return issue;
    switch (readErrorCode(error)) {
      case 'COMPANY_EMAIL_DISABLED':
        return 'Habilita el envio de correos en Configuracion Fiscal.';
      case 'COMPANY_EMAIL_NOT_TESTED':
        return 'Primero envia un correo de prueba exitoso en Configuracion Fiscal.';
      case 'COMPANY_EMAIL_SETTINGS_NOT_CONFIGURED':
        return 'Configura el correo SMTP en Configuracion Fiscal.';
      case 'COMPANY_EMAIL_PASSWORD_REQUIRED':
        return 'Guarda la contrasena/API Key SMTP antes de enviar correos.';
      case 'COMPANY_EMAIL_SMTP_HOST_REQUIRED':
        return 'Ingresa el servidor SMTP en Configuracion Fiscal.';
      case 'COMPANY_EMAIL_FROM_REQUIRED':
        return 'Ingresa el correo remitente en Configuracion Fiscal.';
      case 'COMPANY_EMAIL_INVALID_ADDRESS':
        return 'El email ingresado no es valido.';
      case 'SALE_NOT_AUTHORIZED':
        return 'Solo se pueden enviar facturas autorizadas por el SRI.';
      case 'SRI_AUTHORIZED_XML_NOT_AVAILABLE':
        return 'No esta disponible el XML autorizado de la factura.';
      case 'SRI_RIDE_PDF_NOT_AVAILABLE':
        return 'No esta disponible el RIDE PDF de la factura.';
      case 'SALE_INVOICE_EMAIL_SEND_FAILED':
        return 'No se pudo enviar la factura por email. Revisa la configuracion SMTP.';
      default:
        return this.workstationService.resolveBusinessError(error) || 'No se pudo enviar la factura por email.';
    }
  }

  private resolveCreditNoteRefundError(error: HttpErrorResponse): string {
    if (error.status === 403) {
      return 'No tienes permiso para registrar devoluciones económicas.';
    }
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_REFUND_METHOD_INVALID':
        return 'Selecciona un método de devolución válido.';
      case 'CREDIT_NOTE_REFUND_REFERENCE_TOO_LONG':
        return 'La referencia no puede superar 150 caracteres.';
      case 'CREDIT_NOTE_REFUND_NOTES_TOO_LONG':
        return 'Las observaciones no pueden superar 500 caracteres.';
      case 'CREDIT_NOTE_REFUND_AMOUNT_INVALID':
      case 'CASH_MOVEMENT_AMOUNT_INVALID':
        return 'El total de la nota no es válido para registrar la devolución.';
      case 'CREDIT_NOTE_REFUND_CANCELLED':
        return 'No se puede registrar una devolución de una nota cancelada o anulada.';
      case 'CREDIT_NOTE_REFUND_REJECTED':
        return 'No se puede registrar una devolución de una nota rechazada.';
      case 'CREDIT_NOTE_REFUND_ONLY_AUTHORIZED':
        return 'Solo se pueden devolver notas autorizadas con sus datos fiscales completos.';
      case 'CREDIT_NOTE_REFUND_INCONSISTENT':
        return 'La devolución tiene datos inconsistentes y requiere revisión. No se ha generado otra salida de caja.';
      case 'CASH_SESSION_REQUIRED':
        return 'Debes abrir una caja antes de registrar una devolución en efectivo.';
      case 'CASH_SESSION_NOT_OPEN':
        return 'La caja ya no está abierta. Revisa la caja actual antes de continuar.';
      case 'CASH_SESSION_CONTEXT_MISMATCH':
        return 'La caja no corresponde al usuario y contexto operativo actuales.';
      case 'CASH_MOVEMENT_REASON_REQUIRED':
        return 'No se pudo identificar el motivo de la salida de caja. Revisa la nota.';
      case 'CREDIT_NOTE_REFUND_FAILED':
      default:
        return 'No se pudo registrar la devolución económica.';
    }
  }

  private resolveCreditNoteInventoryReturnError(
    error: HttpErrorResponse
  ): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'PRODUCT_NOT_FOUND':
        return 'Uno de los productos de la nota ya no existe en la compañía.';
      case 'CREDIT_NOTE_INVENTORY_RETURN_NOTES_TOO_LONG':
        return 'Las observaciones no pueden superar 500 caracteres.';
      case 'CREDIT_NOTE_INVENTORY_RETURN_ITEM_INVALID':
        return 'La nota contiene una línea inválida para devolver al inventario.';
      case 'CREDIT_NOTE_INVENTORY_RETURN_CANCELLED':
        return 'No se puede devolver al inventario una nota cancelada o anulada.';
      case 'CREDIT_NOTE_INVENTORY_RETURN_REJECTED':
        return 'No se puede devolver al inventario una nota rechazada.';
      case 'CREDIT_NOTE_INVENTORY_RETURN_ONLY_AUTHORIZED':
        return 'Solo se pueden devolver notas de crédito autorizadas por el SRI.';
      case 'CREDIT_NOTE_NO_PHYSICAL_ITEMS':
        return 'Esta nota solo contiene servicios sin inventario; no hay devolución física.';
      case 'CREDIT_NOTE_INVENTORY_RETURN_INCONSISTENT':
        return 'La devolución tiene datos parciales y requiere revisión antes de continuar.';
      case 'INVENTORY_CONCURRENCY_CONFLICT':
        return 'El inventario cambió durante la operación. Intenta nuevamente.';
      case 'INVALID_QUANTITY':
        return 'Una cantidad de la nota no es válida para devolver al inventario.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para registrar devoluciones de inventario.';
        }

        return 'No se pudo registrar la devolución al inventario.';
    }
  }

  private resolveCreditNoteEmailError(error: HttpErrorResponse): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_EMAIL_INVALID_ADDRESS':
        return 'El email destinatario o la copia no son válidos.';
      case 'CREDIT_NOTE_EMAIL_OPERATION_FAILED':
        return 'Revisa el asunto y el mensaje antes de volver a intentar.';
      case 'CREDIT_NOTE_EMAIL_VOIDED':
        return 'No se puede enviar una nota de crédito anulada.';
      case 'CREDIT_NOTE_EMAIL_NOT_AUTHORIZED':
        return 'Solo se pueden enviar notas de crédito autorizadas por el SRI.';
      case 'CREDIT_NOTE_EMAIL_AUTHORIZED_XML_NOT_AVAILABLE':
        return 'No está disponible el XML autorizado de la nota de crédito.';
      case 'CREDIT_NOTE_EMAIL_RIDE_PDF_NOT_AVAILABLE':
        return 'No está disponible el RIDE PDF de la nota de crédito.';
      case 'CREDIT_NOTE_EMAIL_SEND_FAILED':
        return 'No se pudo enviar la nota de crédito. Revisa la configuración SMTP.';
      case 'COMPANY_EMAIL_SETTINGS_NOT_CONFIGURED':
        return 'Configura el correo SMTP en Configuración Fiscal.';
      case 'COMPANY_EMAIL_DISABLED':
        return 'Habilita el envío de correos en Configuración Fiscal.';
      case 'COMPANY_EMAIL_SMTP_HOST_REQUIRED':
        return 'Ingresa el servidor SMTP en Configuración Fiscal.';
      case 'COMPANY_EMAIL_FROM_REQUIRED':
        return 'Ingresa el correo remitente en Configuración Fiscal.';
      case 'COMPANY_EMAIL_PASSWORD_REQUIRED':
        return 'Guarda la contraseña o API Key SMTP antes de enviar correos.';
      case 'COMPANY_EMAIL_NOT_TESTED':
        return 'Primero envía un correo de prueba exitoso en Configuración Fiscal.';
      case 'COMPANY_EMAIL_INVALID_ADDRESS':
        return 'La dirección configurada para el remitente no es válida.';
      case 'COMPANY_EMAIL_OPERATION_FAILED':
        return 'No se pudo usar la configuración de email de la compañía.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para enviar la nota de crédito por email.';
        }

        return 'No se pudo enviar por email la nota de crédito.';
    }
  }

  private resolveCreditNoteEmailDeliveriesError(
    error: HttpErrorResponse
  ): string {
    if (readErrorCode(error) === 'CREDIT_NOTE_NOT_FOUND') {
      return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
    }

    if (error.status === 403) {
      return 'No tienes permiso para consultar el historial de email de la nota de crédito.';
    }

    return 'No se pudo cargar el historial de emails de la nota de crédito.';
  }

  private resolveCreditNoteEligibilityError(error: HttpErrorResponse): string {
    if (readErrorCode(error) === 'SALE_NOT_FOUND') {
      return 'La venta original no existe o no pertenece al contexto operativo actual.';
    }

    if (error.status === 403) {
      return 'No tienes permiso para revisar la disponibilidad de notas de crédito.';
    }

    return 'No se pudo cargar la disponibilidad para nota de crédito. Intenta nuevamente.';
  }

  private resolveCreditNoteDraftError(error: HttpErrorResponse): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_REASON_REQUIRED':
        return 'Ingresa el motivo de la nota de crédito.';
      case 'CREDIT_NOTE_REASON_TOO_LONG':
        return 'El motivo no puede superar 300 caracteres.';
      case 'CREDIT_NOTE_NOTES_TOO_LONG':
        return 'Las notas no pueden superar 500 caracteres.';
      case 'CREDIT_NOTE_ITEMS_REQUIRED':
        return 'Selecciona al menos una cantidad para acreditar.';
      case 'CREDIT_NOTE_INVALID_QUANTITY':
        return 'Las cantidades a acreditar deben ser mayores que cero.';
      case 'CREDIT_NOTE_ITEM_NOT_FOUND':
        return 'Uno de los productos ya no pertenece a la factura original.';
      case 'CREDIT_NOTE_QUANTITY_EXCEEDS_AVAILABLE':
        return 'La disponibilidad cambió. Revisa las cantidades actualizadas e intenta nuevamente.';
      case 'CREDIT_NOTE_ORIGINAL_SALE_FULLY_CREDITED':
        return 'La factura ya fue acreditada completamente.';
      case 'CREDIT_NOTE_ORIGINAL_SALE_NOT_AUTHORIZED':
        return 'La factura original todavía no está autorizada por el SRI.';
      case 'DOCUMENT_SEQUENCE_ERROR':
      case 'DOCUMENT_NUMBER_GENERATION_FAILED':
        return 'No se pudo asignar el siguiente número de nota de crédito.';
      case 'SALE_NOT_FOUND':
        return 'La venta original no existe o no pertenece al contexto operativo actual.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para crear borradores de nota de crédito.';
        }

        return 'No se pudo crear el borrador de nota de crédito. Intenta nuevamente.';
    }
  }

  private resolveCreditNotesHistoryError(error: HttpErrorResponse): string {
    if (readErrorCode(error) === 'SALE_NOT_FOUND') {
      return 'La venta original no existe o no pertenece al contexto operativo actual.';
    }

    if (error.status === 403) {
      return 'No tienes permiso para consultar el historial de notas de crédito.';
    }

    return 'No se pudo cargar el historial de notas de crédito. Intenta nuevamente.';
  }

  private resolveCreditNoteCancellationError(error: HttpErrorResponse): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'El borrador no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_CANCELLATION_REASON_REQUIRED':
        return 'Ingresa el motivo de cancelación.';
      case 'CREDIT_NOTE_CANCELLATION_REASON_TOO_LONG':
        return 'El motivo de cancelación no puede superar 300 caracteres.';
      case 'CREDIT_NOTE_DRAFT_ALREADY_CANCELLED':
        return 'El borrador ya fue cancelado.';
      case 'CREDIT_NOTE_DRAFT_NOT_CANCELLABLE':
        return 'La nota de crédito ya no es un borrador cancelable.';
      case 'CREDIT_NOTE_DRAFT_SRI_PROCESS_STARTED':
        return 'El borrador no puede cancelarse porque ya inició un proceso SRI.';
      case 'SALE_NOT_FOUND':
        return 'La factura original no existe o no pertenece al contexto operativo actual.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para cancelar borradores de nota de crédito.';
        }

        return 'No se pudo cancelar el borrador de nota de crédito. Intenta nuevamente.';
    }
  }

  private resolveCreditNoteDetailError(error: HttpErrorResponse): string {
    if (readErrorCode(error) === 'CREDIT_NOTE_NOT_FOUND') {
      return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
    }

    if (error.status === 403) {
      return 'No tienes permiso para consultar el detalle de la nota de crédito.';
    }

    return 'No se pudo cargar el detalle de la nota de crédito.';
  }

  private resolveCreditNoteSriDraftError(error: HttpErrorResponse): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_SRI_DRAFT_CANCELLED':
        return 'No se puede preparar una nota de crédito cancelada.';
      case 'CREDIT_NOTE_SRI_DRAFT_NOT_ALLOWED':
        return 'La nota de crédito ya no está en estado borrador.';
      case 'CREDIT_NOTE_SRI_PROCESS_ALREADY_STARTED':
        return 'La nota de crédito ya inició otro proceso SRI.';
      case 'CREDIT_NOTE_SRI_DRAFT_INCONSISTENT':
        return 'La nota tiene datos SRI parciales y requiere revisión antes de continuar.';
      case 'INVALID_SRI_DOCUMENT_CONTEXT':
        return 'La numeración o el contexto fiscal de la nota no son válidos.';
      case 'INVALID_ISSUER_RUC':
        return 'El RUC del emisor no es válido para generar la clave de acceso.';
      case 'SRI_BUYER_IDENTIFICATION_TYPE_REQUIRED':
        return 'Falta el tipo de identificación fiscal del comprador.';
      case 'INVALID_SRI_CUSTOMER_IDENTIFICATION':
        return 'La identificación fiscal del comprador no es válida.';
      case 'SRI_CREDIT_NOTE_ORIGINAL_DOCUMENT_REQUIRED':
        return 'Faltan datos de autorización de la factura original.';
      case 'SRI_CREDIT_NOTE_XML_REQUIRED_FIELD_MISSING':
        return 'Faltan datos fiscales requeridos para generar el XML.';
      case 'SRI_ACCESS_KEY_GENERATION_FAILED':
        return 'No se pudo generar la clave de acceso de la nota de crédito.';
      case 'SRI_CREDIT_NOTE_XML_DRAFT_GENERATION_FAILED':
        return 'No se pudo generar el XML de la nota de crédito.';
      case 'SRI_CREDIT_NOTE_XML_SCHEMA_VALIDATION_FAILED':
        return 'El XML generado no cumple la estructura requerida por el SRI.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para preparar el XML de la nota de crédito.';
        }

        return 'No se pudo preparar el XML de la nota de crédito.';
    }
  }

  private resolveCreditNoteSriXmlDownloadError(error: HttpErrorResponse): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_SRI_XML_DRAFT_NOT_FOUND':
        return 'La nota de crédito todavía no tiene un XML draft disponible.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para descargar el XML de la nota de crédito.';
        }

        return 'No se pudo descargar el XML draft de la nota de crédito.';
    }
  }

  private resolveCreditNoteSriSigningError(error: HttpErrorResponse): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_SRI_XML_DRAFT_NOT_FOUND':
        return 'La nota de crédito todavía no tiene un XML draft disponible.';
      case 'CREDIT_NOTE_SRI_ACCESS_KEY_REQUIRED':
        return 'La nota de crédito no tiene una clave de acceso para firmar.';
      case 'CREDIT_NOTE_SRI_SIGN_CANCELLED':
        return 'No se puede firmar una nota de crédito cancelada.';
      case 'CREDIT_NOTE_SRI_SIGN_NOT_ALLOWED':
        return 'La nota de crédito ya no está en estado borrador.';
      case 'CREDIT_NOTE_SRI_DRAFT_INCONSISTENT':
        return 'El XML draft de la nota está incompleto y requiere revisión.';
      case 'CREDIT_NOTE_SRI_SIGNATURE_INCONSISTENT':
        return 'La nota tiene datos parciales de firma y requiere revisión.';
      case 'CREDIT_NOTE_SRI_PROCESS_ALREADY_STARTED':
        return 'La nota de crédito ya inició otro proceso SRI.';
      case 'CREDIT_NOTE_SRI_XML_ACCESS_KEY_MISMATCH':
        return 'La clave de acceso del XML no coincide con la nota de crédito.';
      case 'CERTIFICATE_NOT_FOUND':
        return 'La compañía no tiene un certificado de firma activo.';
      case 'CERTIFICATE_EXPIRED':
        return 'El certificado de firma activo está vencido.';
      case 'CERTIFICATE_WITHOUT_PRIVATE_KEY':
        return 'El certificado activo no contiene una clave privada utilizable.';
      case 'CERTIFICATE_LOAD_FAILED':
        return 'No se pudo cargar el certificado activo.';
      case 'CERTIFICATE_UNPROTECT_FAILED':
        return 'No se pudo acceder de forma segura al certificado activo.';
      case 'SRI_CREDIT_NOTE_XML_SCHEMA_VALIDATION_FAILED':
        return 'El XML draft no cumple la estructura requerida por el SRI.';
      case 'SRI_SIGNATURE_VALIDATION_FAILED':
        return 'La firma generada no superó la validación criptográfica.';
      case 'SRI_XML_SIGNING_FAILED':
        return 'Ocurrió un error al generar la firma electrónica.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para firmar el XML de la nota de crédito.';
        }

        return 'No se pudo firmar el XML de la nota de crédito.';
    }
  }

  private resolveCreditNoteSriSubmissionError(error: HttpErrorResponse): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_SRI_ACCESS_KEY_REQUIRED':
        return 'La nota de crédito no tiene una clave de acceso para enviarse.';
      case 'CREDIT_NOTE_SRI_SIGNED_XML_REQUIRED':
        return 'La nota de crédito todavía no tiene un XML firmado disponible.';
      case 'CREDIT_NOTE_SRI_SUBMISSION_CANCELLED':
        return 'No se puede enviar al SRI una nota de crédito cancelada.';
      case 'CREDIT_NOTE_SRI_ALREADY_AUTHORIZED':
        return 'La nota de crédito ya está autorizada por el SRI.';
      case 'CREDIT_NOTE_SRI_REJECTED_NOT_RESUBMITTABLE':
        return 'La nota de crédito fue rechazada y no puede volver a enviarse.';
      case 'CREDIT_NOTE_SRI_SUBMISSION_NOT_ALLOWED':
        return 'La nota de crédito ya no está disponible para envío al SRI.';
      case 'CREDIT_NOTE_SRI_SIGNATURE_INCONSISTENT':
        return 'La nota tiene datos parciales de firma y requiere revisión.';
      case 'CREDIT_NOTE_SRI_RECEPTION_REJECTED':
        return 'El SRI devolvió la nota de crédito. Revisa el detalle del intento.';
      case 'SRI_SETTINGS_DISABLED':
        return 'La emisión de documentos SRI está deshabilitada para la compañía.';
      case 'SRI_PRODUCTION_SUBMISSION_DISABLED':
        return 'El envío al ambiente de producción está bloqueado en la configuración actual.';
      case 'SRI_RECEPTION_ENDPOINT_NOT_CONFIGURED':
        return 'El endpoint de recepción del SRI no está configurado.';
      case 'SRI_RECEPTION_COMMUNICATION_FAILED':
        return 'No fue posible comunicarse con el servicio de recepción del SRI.';
      case 'SRI_CREDIT_NOTE_XML_SCHEMA_VALIDATION_FAILED':
        return 'El XML de la nota no cumple la estructura requerida por el SRI.';
      case 'INVALID_SRI_ENVIRONMENT':
        return 'El ambiente SRI configurado no es válido.';
      case 'INVALID_SRI_EMISSION_TYPE':
        return 'El tipo de emisión SRI configurado no es válido.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para enviar la nota de crédito al SRI.';
        }

        return 'No se pudo enviar la nota de crédito al SRI.';
    }
  }

  private resolveCreditNoteSriAuthorizationError(
    error: HttpErrorResponse,
    operation: 'check' | 'download' = 'check'
  ): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_SRI_ACCESS_KEY_REQUIRED':
        return 'La nota de crédito no tiene una clave de acceso para consultar.';
      case 'CREDIT_NOTE_SRI_SIGNED_XML_REQUIRED':
        return 'La nota de crédito todavía no tiene un XML firmado disponible.';
      case 'CREDIT_NOTE_SRI_AUTHORIZATION_CANCELLED':
        return 'No se puede consultar una nota de crédito cancelada.';
      case 'CREDIT_NOTE_SRI_AUTHORIZATION_REJECTED':
        return 'La nota de crédito no fue autorizada por el SRI. Revisa el detalle del intento.';
      case 'CREDIT_NOTE_SRI_AUTHORIZATION_NOT_ALLOWED':
        return 'La nota de crédito no está pendiente de autorización.';
      case 'CREDIT_NOTE_SRI_RECEPTION_NOT_CONFIRMED':
        return 'La recepción de la nota de crédito todavía no fue confirmada por el SRI.';
      case 'CREDIT_NOTE_SRI_SIGNATURE_INCONSISTENT':
        return 'La nota tiene datos SRI parciales y requiere revisión.';
      case 'CREDIT_NOTE_SRI_AUTHORIZATION_PENDING':
        return 'La autorización continúa pendiente en el SRI. Intenta nuevamente más tarde.';
      case 'CREDIT_NOTE_SRI_AUTHORIZATION_INVALID_RESPONSE':
        return 'El SRI respondió como autorizado, pero el comprobante recibido no es válido para esta nota.';
      case 'CREDIT_NOTE_SRI_AUTHORIZED_XML_NOT_AUTHORIZED':
        return 'La nota de crédito todavía no está autorizada para descargar su XML.';
      case 'CREDIT_NOTE_SRI_AUTHORIZED_XML_NOT_FOUND':
        return 'No se encontró el XML autorizado de la nota de crédito.';
      case 'CREDIT_NOTE_SRI_AUTHORIZED_XML_INVALID_RESPONSE':
        return 'La respuesta autorizada guardada no contiene un XML válido para esta nota.';
      case 'SRI_SETTINGS_DISABLED':
        return 'La emisión de documentos SRI está deshabilitada para la compañía.';
      case 'SRI_PRODUCTION_SUBMISSION_DISABLED':
        return 'La consulta en producción está bloqueada en la configuración actual.';
      case 'SRI_AUTHORIZATION_ENDPOINT_NOT_CONFIGURED':
        return 'El endpoint de autorización del SRI no está configurado.';
      case 'SRI_AUTHORIZATION_COMMUNICATION_FAILED':
        return 'No fue posible comunicarse con el servicio de autorización del SRI.';
      case 'INVALID_SRI_ENVIRONMENT':
        return 'El ambiente SRI configurado no es válido.';
      case 'INVALID_SRI_EMISSION_TYPE':
        return 'El tipo de emisión SRI configurado no es válido.';
      default:
        if (error.status === 403) {
          return operation === 'download'
            ? 'No tienes permiso para descargar el XML autorizado.'
            : 'No tienes permiso para consultar la autorización de la nota de crédito.';
        }

        return operation === 'download'
          ? 'No se pudo descargar el XML autorizado de la nota de crédito.'
          : 'No se pudo consultar la autorización de la nota de crédito.';
    }
  }

  private resolveCreditNoteSriRideError(
    error: HttpErrorResponse,
    operation: 'view' | 'pdf'
  ): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_SRI_RIDE_ONLY_AUTHORIZED':
        return 'El RIDE solo está disponible para una nota de crédito autorizada.';
      case 'CREDIT_NOTE_SRI_RIDE_NOT_FOUND':
        return 'No se encontró el XML autorizado necesario para generar el RIDE.';
      case 'CREDIT_NOTE_SRI_RIDE_INVALID_AUTHORIZED_XML':
        return 'El XML autorizado guardado no contiene un comprobante válido para esta nota de crédito.';
      case 'CREDIT_NOTE_SRI_RIDE_PDF_GENERATION_FAILED':
        return 'No se pudo generar el RIDE PDF de la nota de crédito.';
      default:
        if (error.status === 403) {
          return operation === 'pdf'
            ? 'No tienes permiso para descargar el RIDE PDF de la nota de crédito.'
            : 'No tienes permiso para consultar el RIDE de la nota de crédito.';
        }

        return operation === 'pdf'
          ? 'No se pudo descargar el RIDE PDF de la nota de crédito.'
          : 'No se pudo generar el RIDE de la nota de crédito.';
    }
  }

  private resolveCreditNoteSriAttemptsError(error: HttpErrorResponse): string {
    if (readErrorCode(error) === 'CREDIT_NOTE_NOT_FOUND') {
      return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
    }

    if (error.status === 403) {
      return 'No tienes permiso para consultar los intentos SRI de la nota de crédito.';
    }

    return 'No se pudieron cargar los intentos SRI de la nota de crédito.';
  }

  private resolveCreditNoteSriSignedXmlDownloadError(
    error: HttpErrorResponse
  ): string {
    switch (readErrorCode(error)) {
      case 'CREDIT_NOTE_NOT_FOUND':
        return 'La nota de crédito no existe o no pertenece al contexto operativo actual.';
      case 'CREDIT_NOTE_SRI_SIGNED_XML_NOT_FOUND':
        return 'La nota de crédito todavía no tiene un XML firmado disponible.';
      default:
        if (error.status === 403) {
          return 'No tienes permiso para descargar el XML firmado de la nota de crédito.';
        }

        return 'No se pudo descargar el XML firmado de la nota de crédito.';
    }
  }
}
