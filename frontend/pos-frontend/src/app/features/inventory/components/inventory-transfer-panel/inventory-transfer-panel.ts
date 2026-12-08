import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject, signal } from '@angular/core';
import { EMPTY, Subscription, forkJoin, switchMap, timer } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import type { AutoCompletePassThrough } from 'primeng/types/autocomplete';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { AuthStore } from '../../../../core/stores/auth.store';
import { OperationIntent, definitiveOperationRejection, operationActor, operationScope } from '../../../../core/utils/operation-intent';
import { formatBusinessDateTime } from '../../../../core/utils/business-date-format';
import { InventoryTransferProduct } from '../../models/inventory-stock.model';
import {
  InventoryTransferCreateRequest,
  InventoryTransferDestination,
  InventoryTransferDetail,
  InventoryTransferListItem,
} from '../../models/inventory-transfer.model';
import { InventoryService } from '../../services/inventory.service';
import { inventoryTablePresentation } from '../../inventory-table-presentation';

interface TransferLine {
  id: number;
  productId: number | null;
  quantity: number | null;
}

function productSearchState(id: number) {
  const presentation: AutoCompletePassThrough = {
    pcInputText: { root: { 'aria-describedby': `transfer-selected-code-${id}` } },
    list: { 'aria-label': 'Productos con stock en origen' },
    option: options => {
      const product = (options as { context?: { option?: InventoryTransferProduct } }).context?.option;
      return product ? { 'aria-labelledby': `transfer-option-${id}-${product.productId}` } : {};
    },
  };
  return {
    text: signal(''),
    results: signal<InventoryTransferProduct[]>([]),
    status: signal(''),
    request: Subscription.EMPTY,
    scope: '',
    presentation,
  };
}

@Component({
  selector: 'app-inventory-transfer-panel',
  standalone: true,
  imports: [
    CommonModule, FormsModule, AutoCompleteModule, ButtonModule, DialogModule, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, TableModule, TextareaModule,
  ],
  templateUrl: './inventory-transfer-panel.html',
  styleUrl: './inventory-transfer-panel.scss',
})
export class InventoryTransferPanel implements OnInit, OnChanges, OnDestroy {
  readonly selectedProducts = signal<InventoryTransferProduct[]>([]);
  private readonly searches = new Map<number, ReturnType<typeof productSearchState>>();
  private stockRefresh?: Subscription;
  readonly stockRefreshError = signal('');
  readonly historyTable = inventoryTablePresentation('Historial de transferencias');
  readonly detailTable = inventoryTablePresentation('Productos transferidos');
  @Input() canWrite = false;
  @Input() stockRevision = 0;
  @Input() originLabel = 'No disponible';
  @Output() transferred = new EventEmitter<void>();
  private initialized = false;

  private readonly inventory = inject(InventoryService);
  readonly auth = inject(AuthStore);
  private readonly intent = new OperationIntent<InventoryTransferCreateRequest>('transfer', operationActor(this.auth));
  readonly intentLocked = signal(this.intent.pending);
  private destroyed = false;
  readonly destinations = signal<InventoryTransferDestination[]>([]);
  readonly destinationsLoading = signal(false);
  readonly destinationsError = signal('');
  readonly transfers = signal<InventoryTransferListItem[]>([]);
  readonly totalItems = signal(0);
  readonly historyLoading = signal(false);
  readonly historyError = signal('');
  readonly submitLoading = signal(false);
  readonly submitError = signal('');
  readonly submitSuccess = signal('');
  readonly detail = signal<InventoryTransferDetail | null>(null);
  readonly detailError = signal('');
  readonly detailLoading = signal(false);

  destinationId: number | null = null;
  reference = '';
  notes = '';
  lines: TransferLine[] = [{ id: 1, productId: null, quantity: null }];
  private nextLineId = 2;
  private historySequence = 0;
  private detailSequence = 0;
  requestId: string = crypto.randomUUID();
  pageSize = 25;
  first = 0;
  from = '';
  to = '';
  search = '';
  detailVisible = false;

  ngOnInit(): void {
    if (this.intent.pending) {
      try {
        const pending = this.intent.retry(operationScope(this.auth));
        this.destinationId = pending.destinationEstablishmentId;
        this.reference = pending.reference ?? '';
        this.notes = pending.notes ?? '';
        this.requestId = pending.requestId;
        this.lines = pending.items.map(item => ({ ...item, id: this.nextLineId++ }));
      } catch (error) { this.submitError.set(error instanceof Error ? error.message : 'Operación pendiente.'); }
    }
    if (this.canWrite) {
      this.loadDestinations();
      this.refreshSelectedStocks();
    }
    this.loadTransfers(1, this.pageSize);
    this.initialized = true;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.initialized && this.canWrite && changes['stockRevision']) {
      this.refreshSelectedStocks();
    }
  }

  get validationMessage(): string | null {
    if (!this.canWrite) return 'No tienes permiso para transferir inventario.';
    if (!this.destinationId || this.destinationId === this.auth.establishmentId()
      || !this.destinations().some(item => item.id === this.destinationId))
      return 'Selecciona otro establecimiento activo como destino.';
    if (!this.lines.length) return 'Agrega al menos un producto.';
    const ids = this.lines.map(line => line.productId);
    if (ids.some(id => !id)) return 'Selecciona un producto en cada línea.';
    if (new Set(ids).size !== ids.length) return 'No repitas productos en la transferencia.';
    for (const line of this.lines) {
      const available = this.stockFor(line.productId);
      if (!line.quantity || !Number.isFinite(line.quantity) || line.quantity <= 0)
        return 'Cada cantidad debe ser mayor a cero.';
      if (line.quantity > available) return 'La cantidad supera el stock disponible en origen.';
    }
    if (this.reference.trim().length > 100 || this.notes.trim().length > 500)
      return 'Revisa la longitud de referencia o notas.';
    return null;
  }

  stockFor(productId: number | null): number {
    return this.selectedProduct(productId)?.quantity ?? 0;
  }

  selectedProduct(productId: number | null): InventoryTransferProduct | undefined {
    return this.selectedProducts().find(stock => stock.productId === productId);
  }

  readonly productLabel = (product: InventoryTransferProduct): string =>
    product.productName + (product.isActive ? '' : ' (Inactivo)');

  searchState(id: number) {
    let state = this.searches.get(id);
    if (!state) {
      state = productSearchState(id);
      this.searches.set(id, state);
    }
    return state;
  }

  changeProduct(line: TransferLine, value: InventoryTransferProduct | string | null): void {
    if (!this.canWrite || this.intentLocked() || this.submitLoading()) return;
    const state = this.searchState(line.id);
    const product = typeof value === 'object' && value !== null
      && state.scope === operationScope(this.auth) && state.results().includes(value)
      ? value : null;
    this.clearProductSearch(line.id);
    state.text.set(typeof value === 'string' ? value : '');
    if (product) {
      this.selectedProducts.update(items => [
        ...items.filter(item => item.productId !== product.productId), { ...product },
      ]);
    }
    if (line.productId !== (product?.productId ?? null)) {
      line.productId = product?.productId ?? null;
      this.pruneSelectedProducts();
      this.onDraftChanged();
    }
  }

  searchProducts(id: number, search: string): void {
    if (!this.canWrite || this.intentLocked() || this.submitLoading() || !this.lines.some(line => line.id === id)) return;
    const state = this.searchState(id);
    const scope = operationScope(this.auth);
    state.scope = scope;
    state.request.unsubscribe();
    state.status.set('Buscando productos…');
    state.request = timer(300).pipe(
      switchMap(() => operationScope(this.auth) === scope
        ? this.inventory.getTransferProducts(search.trim() || null, 30) : EMPTY),
    ).subscribe({
      next: products => {
        if (scope !== operationScope(this.auth)) return;
        state.status.set(products.length === 1 ? '1 resultado disponible' : products.length
          ? `${products.length} resultados disponibles` : 'No se encontraron productos con stock en origen.');
        state.results.set(products);
      },
      error: (error: HttpErrorResponse) => {
        if (scope !== operationScope(this.auth)) return;
        state.status.set(this.inventory.resolveError(error, 'No se pudieron buscar los productos.'));
        state.results.set([]);
      },
    });
  }

  clearProductSearch(id: number): void {
    const state = this.searches.get(id);
    if (state) {
      const shouldClear = !state.request.closed || state.results().length > 0;
      state.request.unsubscribe();
      state.status.set('');
      if (shouldClear) state.results.set([]);
    }
  }

  cancelPendingSearch(id: number): void {
    const state = this.searches.get(id);
    if (state && !state.request.closed && !state.results().length) this.clearProductSearch(id);
  }

  private pruneSelectedProducts(): void {
    const ids = new Set(this.lines.map(line => line.productId));
    this.selectedProducts.update(items => items.filter(item => ids.has(item.productId)));
  }

  private refreshSelectedStocks(): void {
    this.stockRefresh?.unsubscribe();
    for (const id of this.searches.keys()) this.clearProductSearch(id);
    this.stockRefreshError.set('');
    const scope = operationScope(this.auth);
    const ids = [...new Set(this.lines.flatMap(line => line.productId === null ? [] : [line.productId]))];
    if (!ids.length) return;
    const requestedSelections = new Map(this.selectedProducts().map(product => [product.productId, product]));
    this.stockRefresh = forkJoin(ids.map(id => this.inventory.getStocks(null, id, false, 1, 1))).subscribe({
      next: pages => {
        if (scope !== operationScope(this.auth)) return;
        const selected = new Set(this.lines.map(line => line.productId));
        const stocks = new Map(pages.flatMap(page => page.items).map(stock => [stock.productId, stock]));
        this.selectedProducts.update(items => {
          const current = new Map(items.map(item => [item.productId, item]));
          // A fresh selection of the same ID can already carry a newer balance.
          const unchangedIds = ids.filter(id => current.get(id) === requestedSelections.get(id));
          return [
            ...items.filter(item => !unchangedIds.includes(item.productId)),
            ...unchangedIds.flatMap(id => {
              const stock = stocks.get(id);
              const product = current.get(id);
              return selected.has(id) && stock ? [{
                productId: id, productName: stock.productName, quantity: stock.quantity, isActive: stock.isActive,
                barcode: product?.barcode ?? null, internalCode: product?.internalCode ?? null,
              }] : [];
            }),
          ];
        });
      },
      error: (error: HttpErrorResponse) => {
        if (scope === operationScope(this.auth)) {
          this.stockRefreshError.set(this.inventory.resolveError(error, 'No se pudo actualizar el stock de origen.'));
        }
      },
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stockRefresh?.unsubscribe();
    for (const id of this.searches.keys()) this.clearProductSearch(id);
  }

  onDraftChanged(): void {
    if (this.intent.pending || this.submitLoading()) return;
    this.requestId = crypto.randomUUID();
    this.submitError.set('');
    this.submitSuccess.set('');
  }

  addLine(): void {
    if (this.intent.pending || this.submitLoading()) return;
    this.lines = [...this.lines, { id: this.nextLineId++, productId: null, quantity: null }];
    this.onDraftChanged();
  }

  removeLine(id: number): void {
    if (this.intent.pending || this.submitLoading()) return;
    this.lines = this.lines.filter(line => line.id !== id);
    this.clearProductSearch(id);
    this.searches.delete(id);
    this.pruneSelectedProducts();
    this.onDraftChanged();
  }

  resetDraft(): void {
    if (this.intent.pending || this.submitLoading()) return;
    this.destinationId = null;
    this.reference = '';
    this.notes = '';
    for (const id of this.searches.keys()) this.clearProductSearch(id);
    this.searches.clear();
    this.selectedProducts.set([]);
    this.stockRefreshError.set('');
    this.lines = [{ id: this.nextLineId++, productId: null, quantity: null }];
    this.onDraftChanged();
  }

  submit(): void {
    const wasRetry = this.intent.pending;
    if (this.destroyed || !this.canWrite || this.submitLoading() || (!wasRetry && this.validationMessage)) {
      this.submitError.set(this.validationMessage ?? '');
      return;
    }
    const scope = operationScope(this.auth);
    let payload: InventoryTransferCreateRequest;
    try {
      payload = wasRetry ? this.intent.retry(scope) : this.intent.capture(scope, {
      destinationEstablishmentId: this.destinationId!,
      requestId: this.requestId,
      reference: this.reference.trim() || null,
      notes: this.notes.trim() || null,
      items: this.lines.map(line => ({ productId: line.productId!, quantity: line.quantity! })),
      });
    } catch (error) {
      this.submitError.set(error instanceof Error ? error.message : 'Operación pendiente.'); return;
    }
    this.intentLocked.set(true);
    this.submitLoading.set(true);
    this.submitError.set('');
    this.inventory.createTransfer(payload).subscribe({
      next: transfer => {
        if (this.destroyed || scope !== operationScope(this.auth)) return;
        this.intent.clear(); this.intentLocked.set(false);
        this.submitLoading.set(false);
        this.detail.set(transfer);
        this.detailVisible = true;
        this.resetDraft();
        this.submitSuccess.set(transfer.wasAlreadyProcessed
          ? `La petición ya estaba registrada como transferencia #${transfer.id}; no se movió stock otra vez.`
          : `Transferencia #${transfer.id} registrada.`);
        this.transferred.emit();
        this.loadTransfers(1, this.pageSize);
      },
      error: (error: HttpErrorResponse) => {
        if (this.destroyed || scope !== operationScope(this.auth)) return;
        this.submitLoading.set(false);
        if (!wasRetry && definitiveOperationRejection(error)) {
          this.intent.clear(); this.intentLocked.set(false);
        }
        this.submitError.set(this.inventory.resolveError(error, 'No se pudo registrar la transferencia.'));
      },
    });
  }

  loadDestinations(): void {
    const scope = operationScope(this.auth);
    this.destinationsLoading.set(true);
    this.destinationsError.set('');
    this.inventory.getTransferDestinations().subscribe({
      next: destinations => {
        if (this.destroyed || scope !== operationScope(this.auth)) return;
        this.destinations.set(destinations.filter(item => item.id !== this.auth.establishmentId()));
        this.destinationsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.destroyed || scope !== operationScope(this.auth)) return;
        this.destinationsLoading.set(false);
        this.destinationsError.set(this.inventory.resolveError(error, 'No se pudieron cargar los destinos.'));
      },
    });
  }

  loadTransfers(page: number, pageSize: number): void {
    const sequence = ++this.historySequence;
    const scope = operationScope(this.auth);
    this.historyLoading.set(true);
    this.historyError.set('');
    this.inventory.getTransfers({
      page, pageSize, from: this.from || null, to: this.to || null, search: this.search.trim() || null,
    }).subscribe({
      next: result => {
        if (this.destroyed || sequence !== this.historySequence || scope !== operationScope(this.auth)) return;
        this.transfers.set(result.items);
        this.totalItems.set(result.totalItems);
        this.pageSize = result.pageSize;
        this.first = (result.page - 1) * result.pageSize;
        this.historyLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.destroyed || sequence !== this.historySequence || scope !== operationScope(this.auth)) return;
        this.historyLoading.set(false);
        this.historyError.set(this.inventory.resolveError(error, 'No se pudo cargar el historial.'));
      },
    });
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.loadTransfers(Math.floor((event.first ?? 0) / rows) + 1, rows);
  }

  applyFilters(): void {
    this.first = 0;
    this.loadTransfers(1, this.pageSize);
  }

  openDetail(id: number): void {
    const sequence = ++this.detailSequence;
    const scope = operationScope(this.auth);
    this.detailVisible = true;
    this.detail.set(null);
    this.detailError.set('');
    this.detailLoading.set(true);
    this.inventory.getTransferById(id).subscribe({
      next: detail => {
        if (this.destroyed || sequence !== this.detailSequence || scope !== operationScope(this.auth)) return;
        this.detail.set(detail);
        this.detailLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.destroyed || sequence !== this.detailSequence || scope !== operationScope(this.auth)) return;
        this.detailLoading.set(false);
        this.detailError.set(this.inventory.resolveError(error, 'No se pudo cargar la transferencia.'));
      },
    });
  }

  closeDetail(): void {
    this.detailVisible = false;
    ++this.detailSequence;
  }

  formatDate(value: string): string {
    return formatBusinessDateTime(value, this.auth.companyTimeZoneId());
  }
}
