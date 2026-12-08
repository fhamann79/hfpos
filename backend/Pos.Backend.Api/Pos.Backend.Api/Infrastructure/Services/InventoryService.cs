using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Enums;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;

namespace Pos.Backend.Api.Infrastructure.Services;

public class InventoryService : IInventoryService
{
    private readonly PosDbContext _context;
    private readonly ILogger<InventoryService> _logger;
    private readonly IOperationalContextAccessor _operationalContextAccessor;
    private readonly IBusinessClockService _businessClock;
    private readonly TenantAdministrationGuard _administrationGuard;

    public InventoryService(
        PosDbContext context,
        ILogger<InventoryService> logger,
        IOperationalContextAccessor operationalContextAccessor,
        IBusinessClockService businessClock,
        TenantAdministrationGuard administrationGuard)
    {
        _context = context;
        _logger = logger;
        _operationalContextAccessor = operationalContextAccessor;
        _businessClock = businessClock;
        _administrationGuard = administrationGuard;
    }

    public async Task<InventoryStockPageDto> GetStocksAsync(string? search, int? productId, bool onlyPositive, int page = 1, int pageSize = 30)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 200);
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();

        var query = _context.Products
            .AsNoTracking()
            .Where(p => p.CompanyId == operationalContext.CompanyId)
            .Select(p => new
            {
                Product = p,
                CategoryName = p.Category.Name,
                Quantity = _context.ProductStocks
                    .Where(s => s.ProductId == p.Id
                        && s.CompanyId == operationalContext.CompanyId
                        && s.EstablishmentId == operationalContext.EstablishmentId)
                    .Select(s => (decimal?)s.Quantity)
                    .FirstOrDefault() ?? 0m
            });

        query = query.Where(x => x.Product.TracksInventory || x.Quantity != 0m);

        if (productId.HasValue)
        {
            query = query.Where(x => x.Product.Id == productId.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(x => x.Product.Name.ToLower().Contains(term)
                || x.CategoryName.ToLower().Contains(term)
                || (x.Product.InternalCode != null && x.Product.InternalCode.ToLower().Contains(term))
                || (x.Product.Barcode != null && x.Product.Barcode.ToLower().Contains(term)));
        }

        if (onlyPositive)
        {
            query = query.Where(x => x.Quantity > 0m);
        }

        var summary = await query.GroupBy(x => 1).Select(group => new InventoryStockSummaryDto
        {
            TotalProducts = group.Count(),
            OutOfStockProducts = group.Count(x => x.Quantity <= 0m),
            LowStockProducts = group.Count(x => x.Quantity > 0m && x.Product.MinimumStock > 0m && x.Quantity <= x.Product.MinimumStock),
            InactiveProducts = group.Count(x => !x.Product.IsActive),
            TotalInventoryUnits = group.Sum(x => x.Quantity),
            TotalInventoryValue = group.Sum(x => x.Quantity * x.Product.Cost)
        }).SingleOrDefaultAsync() ?? new InventoryStockSummaryDto();

        var totalItems = await query.CountAsync();
        var stocks = await query
            .OrderBy(x => x.Product.Name)
            .ThenBy(x => x.Product.Id)
            .Skip((int)Math.Min((long)(page - 1) * pageSize, int.MaxValue))
            .Take(pageSize)
            .Select(x => new InventoryStockListItemDto
            {
                ProductId = x.Product.Id,
                ProductName = x.Product.Name,
                CategoryId = x.Product.CategoryId,
                CategoryName = x.CategoryName,
                Quantity = x.Quantity,
                MinimumStock = x.Product.MinimumStock,
                UnitCost = x.Product.Cost,
                InventoryValue = x.Quantity * x.Product.Cost,
                IsActive = x.Product.IsActive
            })
            .ToListAsync();

        foreach (var stock in stocks)
        {
            stock.StockStatus = ResolveStockStatus(stock.Quantity, stock.MinimumStock);
        }

        return new InventoryStockPageDto
        {
            Items = stocks,
            Page = page,
            PageSize = pageSize,
            TotalItems = totalItems,
            TotalPages = (int)Math.Ceiling(totalItems / (double)pageSize),
            Summary = summary
        };
    }

    public async Task<IReadOnlyList<InventoryTransferProductDto>> GetTransferLookupAsync(string? search, int take = 30)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();
        var query = _context.Products.AsNoTracking()
            .Where(p => p.CompanyId == operationalContext.CompanyId)
            .Select(p => new InventoryTransferProductDto
            {
                ProductId = p.Id,
                ProductName = p.Name,
                IsActive = p.IsActive,
                Barcode = p.Barcode,
                InternalCode = p.InternalCode,
                Quantity = _context.ProductStocks
                    .Where(s => s.ProductId == p.Id && s.CompanyId == operationalContext.CompanyId
                        && s.EstablishmentId == operationalContext.EstablishmentId)
                    .Select(s => (decimal?)s.Quantity).FirstOrDefault() ?? 0m
            })
            .Where(p => p.Quantity > 0m);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(p => p.ProductName.ToLower().Contains(term)
                || (p.Barcode != null && p.Barcode.ToLower().Contains(term))
                || (p.InternalCode != null && p.InternalCode.ToLower().Contains(term)));
        }

        return await query.OrderBy(p => p.ProductName).ThenBy(p => p.ProductId)
            .Take(Math.Clamp(take, 1, 100)).ToListAsync();
    }

    public async Task<InventoryStockDto?> GetProductStockAsync(int productId)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();

        var product = await GetProductInCompanyAsync(productId, operationalContext.CompanyId);

        // One statement gives quantity and movement watermark from the same MVCC snapshot.
        return await _context.Products.AsNoTracking()
            .Where(p => p.Id == product.Id && p.CompanyId == operationalContext.CompanyId)
            .Select(p => new InventoryStockDto
            {
                ProductId = p.Id,
                ProductName = p.Name,
                Quantity = _context.ProductStocks.Where(s => s.ProductId == p.Id
                    && s.CompanyId == operationalContext.CompanyId
                    && s.EstablishmentId == operationalContext.EstablishmentId)
                    .Select(s => (decimal?)s.Quantity).FirstOrDefault() ?? 0m,
                MovementWatermark = _context.InventoryMovements.Where(m => m.ProductId == p.Id
                    && m.CompanyId == operationalContext.CompanyId
                    && m.EstablishmentId == operationalContext.EstablishmentId)
                    .Max(m => (int?)m.Id) ?? 0,
                CompanyId = operationalContext.CompanyId,
                EstablishmentId = operationalContext.EstablishmentId
            }).SingleAsync();
    }

    public async Task<IReadOnlyList<InventoryMovementDto>> GetProductMovementsAsync(int productId)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();

        var product = await GetProductInCompanyAsync(productId, operationalContext.CompanyId);

        return await BuildMovementQuery(operationalContext.CompanyId, operationalContext.EstablishmentId)
            .AsNoTracking()
            .Where(m => m.ProductId == product.Id)
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Select(m => new InventoryMovementDto
            {
                Id = m.Id,
                RequestId = m.RequestId,
                ProductId = m.ProductId,
                ProductName = m.Product.Name,
                Type = m.Type,
                SourceType = m.SourceType,
                SourceId = m.SourceId,
                SourceLineId = m.SourceLineId,
                Quantity = m.Quantity,
                StockBefore = m.StockBefore,
                StockAfter = m.StockAfter,
                Reference = m.Reference,
                Notes = m.Notes,
                UserId = m.UserId,
                BusinessDate = m.BusinessDate,
                TimeZoneIdSnapshot = m.TimeZoneIdSnapshot,
                CreatedAt = m.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<PagedResultDto<InventoryMovementDto>> GetMovementsAsync(InventoryMovementQueryDto query)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();

        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, 200);

        var movements = BuildMovementQuery(operationalContext.CompanyId, operationalContext.EstablishmentId)
            .AsNoTracking();

        if (query.ProductId.HasValue)
        {
            await GetProductInCompanyAsync(query.ProductId.Value, operationalContext.CompanyId);
            movements = movements.Where(m => m.ProductId == query.ProductId.Value);
        }

        if (query.Type.HasValue)
        {
            movements = movements.Where(m => m.Type == query.Type.Value);
        }

        if (query.SourceType.HasValue)
        {
            movements = movements.Where(m => m.SourceType == query.SourceType.Value);
        }

        if (query.SourceId.HasValue)
        {
            movements = movements.Where(m => m.SourceId == query.SourceId.Value);
        }

        if (query.From.HasValue)
        {
            var fromDate = DateOnly.FromDateTime(query.From.Value);
            movements = movements.Where(m => m.BusinessDate >= fromDate);
        }

        if (query.To.HasValue)
        {
            var toDate = DateOnly.FromDateTime(query.To.Value);
            movements = movements.Where(m => m.BusinessDate <= toDate);
        }

        if (query.UserId.HasValue)
        {
            movements = movements.Where(m => m.UserId == query.UserId.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLower();
            movements = movements.Where(m =>
                m.Product.Name.ToLower().Contains(term)
                || (m.Reference != null && m.Reference.ToLower().Contains(term))
                || (m.Notes != null && m.Notes.ToLower().Contains(term)));
        }

        var totalItems = await movements.CountAsync();
        var items = await movements
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(m => new InventoryMovementDto
            {
                Id = m.Id,
                RequestId = m.RequestId,
                ProductId = m.ProductId,
                ProductName = m.Product.Name,
                Type = m.Type,
                SourceType = m.SourceType,
                SourceId = m.SourceId,
                SourceLineId = m.SourceLineId,
                Quantity = m.Quantity,
                StockBefore = m.StockBefore,
                StockAfter = m.StockAfter,
                Reference = m.Reference,
                Notes = m.Notes,
                UserId = m.UserId,
                BusinessDate = m.BusinessDate,
                TimeZoneIdSnapshot = m.TimeZoneIdSnapshot,
                CreatedAt = m.CreatedAt
            })
            .ToListAsync();

        return new PagedResultDto<InventoryMovementDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalItems = totalItems,
            TotalPages = totalItems == 0 ? 0 : (int)Math.Ceiling(totalItems / (double)pageSize)
        };
    }

    public async Task<InventoryMovementDto?> GetMovementByIdAsync(int id)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();

        return await BuildMovementQuery(operationalContext.CompanyId, operationalContext.EstablishmentId)
            .AsNoTracking()
            .Where(m => m.Id == id)
            .Select(m => new InventoryMovementDto
            {
                Id = m.Id,
                RequestId = m.RequestId,
                ProductId = m.ProductId,
                ProductName = m.Product.Name,
                Type = m.Type,
                SourceType = m.SourceType,
                SourceId = m.SourceId,
                SourceLineId = m.SourceLineId,
                Quantity = m.Quantity,
                StockBefore = m.StockBefore,
                StockAfter = m.StockAfter,
                Reference = m.Reference,
                Notes = m.Notes,
                UserId = m.UserId,
                BusinessDate = m.BusinessDate,
                TimeZoneIdSnapshot = m.TimeZoneIdSnapshot,
                CreatedAt = m.CreatedAt
            })
            .FirstOrDefaultAsync();
    }

    public Task<InventoryMovementDto> RegisterEntryAsync(InventoryEntryDto dto)
    {
        CriticalOperationRequest.RequireId(dto.RequestId);
        if (dto.Quantity <= 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        return RegisterMovementAsync(
            dto.ProductId,
            InventoryMovementType.Entry,
            InventoryMovementSourceType.ManualEntry,
            dto.Quantity,
            dto.Reference,
            dto.Notes,
            null,
            null,
            requireActiveProduct: false, requestId: dto.RequestId);
    }

    public Task<InventoryMovementDto> RegisterExitAsync(InventoryExitDto dto)
    {
        CriticalOperationRequest.RequireId(dto.RequestId);
        if (dto.Quantity <= 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        return RegisterMovementAsync(
            dto.ProductId,
            InventoryMovementType.Exit,
            InventoryMovementSourceType.ManualExit,
            dto.Quantity,
            dto.Reference,
            dto.Notes,
            null,
            null,
            requireActiveProduct: false, requestId: dto.RequestId);
    }

    public Task<InventoryMovementDto> RegisterAdjustmentAsync(InventoryAdjustDto dto)
    {
        CriticalOperationRequest.RequireId(dto.RequestId);
        if (dto.ExpectedMovementWatermark is null || dto.ExpectedQuantity is null
            || dto.ExpectedCompanyId is null || dto.ExpectedEstablishmentId is null)
            throw new InvalidOperationException("INVENTORY_SNAPSHOT_REQUIRED");
        if (dto.Quantity < 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        return RegisterMovementAsync(
            dto.ProductId,
            InventoryMovementType.Adjustment,
            InventoryMovementSourceType.ManualAdjustment,
            dto.Quantity,
            dto.Reference,
            dto.Notes,
            null,
            null,
            requireActiveProduct: false,
            snapshot: dto, requestId: dto.RequestId);
    }

    public Task<InventoryMovementDto> RegisterOpeningAsync(int productId, decimal quantity, int batchId, int rowNumber)
    {
        if (quantity < 0m) throw new InvalidOperationException("INVALID_QUANTITY");
        return RegisterMovementAsync(productId, InventoryMovementType.Adjustment,
            InventoryMovementSourceType.OpeningInventory, quantity, $"OPENING-{batchId}",
            null, batchId, rowNumber, openingOnly: true);
    }

    public Task<InventoryMovementDto> RegisterSaleAsync(int productId, decimal quantity, int saleId, int saleItemId, string? notes)
    {
        if (quantity <= 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        return RegisterMovementAsync(
            productId,
            InventoryMovementType.Sale,
            InventoryMovementSourceType.Sale,
            quantity,
            $"SALE-{saleId}",
            notes,
            saleId,
            saleItemId);
    }

    public Task<InventoryMovementDto> RegisterVoidAsync(int productId, decimal quantity, int saleId, int saleItemId, string? notes)
    {
        if (quantity <= 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        return RegisterMovementAsync(
            productId,
            InventoryMovementType.Void,
            InventoryMovementSourceType.SaleVoid,
            quantity,
            $"VOID-SALE-{saleId}",
            notes,
            saleId,
            saleItemId,
            requireActiveProduct: false);
    }

    public Task<InventoryMovementDto> RegisterPurchaseReceiptAsync(
        int productId,
        decimal quantity,
        int purchaseReceiptId,
        int purchaseReceiptItemId,
        string? notes)
    {
        if (quantity <= 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        return RegisterMovementAsync(
            productId,
            InventoryMovementType.Entry,
            InventoryMovementSourceType.PurchaseReceipt,
            quantity,
            $"PURCHASE-RECEIPT-{purchaseReceiptId}",
            notes,
            purchaseReceiptId,
            purchaseReceiptItemId);
    }

    public Task<InventoryMovementDto> RegisterPurchaseReceiptCancelAsync(
        int productId,
        decimal quantity,
        int purchaseReceiptId,
        int purchaseReceiptItemId,
        string? notes)
    {
        if (quantity <= 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        return RegisterMovementAsync(
            productId,
            InventoryMovementType.Exit,
            InventoryMovementSourceType.PurchaseReceiptCancel,
            quantity,
            $"CANCEL-PURCHASE-RECEIPT-{purchaseReceiptId}",
            notes,
            purchaseReceiptId,
            purchaseReceiptItemId,
            requireActiveProduct: false);
    }

    public Task<InventoryMovementDto> RegisterCreditNoteReturnAsync(
        int productId,
        decimal quantity,
        int creditNoteId,
        int creditNoteItemId,
        string? notes)
    {
        if (quantity <= 0m)
        {
            throw new InvalidOperationException("INVALID_QUANTITY");
        }

        if (creditNoteId <= 0)
        {
            throw new KeyNotFoundException("CREDIT_NOTE_NOT_FOUND");
        }

        if (creditNoteItemId <= 0)
        {
            throw new InvalidOperationException("CREDIT_NOTE_ITEM_NOT_FOUND");
        }

        return RegisterMovementAsync(
            productId,
            InventoryMovementType.Return,
            InventoryMovementSourceType.CreditNoteReturn,
            quantity,
            $"CREDIT-NOTE-RETURN-{creditNoteId}",
            notes,
            creditNoteId,
            creditNoteItemId,
            requireActiveProduct: false);
    }

    private async Task<InventoryMovementDto> RegisterMovementAsync(
        int productId,
        InventoryMovementType type,
        InventoryMovementSourceType sourceType,
        decimal quantity,
        string? reference,
        string? notes,
        int? sourceId,
        int? sourceLineId,
        bool requireActiveProduct = true,
        InventoryAdjustDto? snapshot = null,
        bool openingOnly = false,
        Guid? requestId = null)
    {
        var operationalContext = await _operationalContextAccessor.GetRequiredContextAsync();

        try
        {
            var hasAmbientTransaction = _context.Database.CurrentTransaction is not null;
            await using var transaction = hasAmbientTransaction
                ? null
                : await _context.Database.BeginTransactionAsync();

            // Counts/opening also serialize absent stock rows before creating them.
            if (snapshot is not null || openingOnly || requestId.HasValue)
                await _administrationGuard.LockExclusiveOperationalWriteAsync(operationalContext);
            else
                await _administrationGuard.LockOperationalWriteAsync(operationalContext);
            string? hash = null;
            if (requestId.HasValue)
            {
                quantity = CriticalOperationRequest.Amount(quantity);
                reference = CriticalOperationRequest.Text(reference);
                notes = CriticalOperationRequest.Text(notes);
                if (quantity < 0m || (type != InventoryMovementType.Adjustment && quantity == 0m))
                    throw new InvalidOperationException("INVALID_QUANTITY");
                hash = CriticalOperationRequest.Hash(new
                {
                    Version = 1, sourceType, productId, quantity, reference, notes,
                    snapshot?.ExpectedCompanyId, snapshot?.ExpectedEstablishmentId,
                    snapshot?.ExpectedMovementWatermark, snapshot?.ExpectedQuantity
                });
                var existing = await _context.InventoryMovements.AsNoTracking().SingleOrDefaultAsync(m =>
                    m.CompanyId == operationalContext.CompanyId && m.RequestId == requestId);
                if (existing is not null)
                {
                    if (existing.RequestHash != hash || existing.UserId != operationalContext.UserId
                        || existing.EstablishmentId != operationalContext.EstablishmentId
                        || existing.RequestEmissionPointId != operationalContext.EmissionPointId)
                        throw new InvalidOperationException("REQUEST_CONFLICT");
                    var replay = await GetMovementByIdAsync(existing.Id)
                        ?? throw new KeyNotFoundException("INVENTORY_MOVEMENT_NOT_FOUND");
                    if (transaction is not null) await transaction.CommitAsync();
                    return replay;
                }
            }
            var product = requireActiveProduct
                ? await GetValidProductAsync(productId, operationalContext.CompanyId)
                : await GetProductInCompanyAsync(productId, operationalContext.CompanyId);

            if (sourceType is InventoryMovementSourceType.SaleVoid or InventoryMovementSourceType.CreditNoteReturn
                or InventoryMovementSourceType.PurchaseReceiptCancel)
            {
                if (!await HasPhysicalHistoricalSourceAsync(operationalContext, productId, sourceType,
                    sourceId, sourceLineId, quantity))
                    throw new InvalidOperationException("INVENTORY_HISTORICAL_SOURCE_INVALID");
            }
            else if (!product.TracksInventory)
                throw new InvalidOperationException("PRODUCT_DOES_NOT_TRACK_INVENTORY");

            var productStock = await GetLockedProductStockAsync(
                product.Id,
                operationalContext.CompanyId,
                operationalContext.EstablishmentId);

            var canCreateStock = type == InventoryMovementType.Entry
                || type == InventoryMovementType.Adjustment
                || type == InventoryMovementType.Void
                || type == InventoryMovementType.Return;

            if (productStock is null && canCreateStock)
            {
                productStock = await CreateAndLockProductStockAsync(
                    product.Id,
                    operationalContext.CompanyId,
                    operationalContext.EstablishmentId);
            }

            var stockBefore = productStock?.Quantity ?? 0m;
            if (snapshot is not null || openingOnly)
            {
                var watermark = await BuildMovementQuery(operationalContext.CompanyId, operationalContext.EstablishmentId)
                    .Where(m => m.ProductId == product.Id).MaxAsync(m => (int?)m.Id) ?? 0;
                if (openingOnly && (watermark != 0 || stockBefore != 0m))
                    throw new InvalidOperationException("OPENING_INVENTORY_ALREADY_USED");
                if (snapshot is not null && (snapshot.ExpectedCompanyId != operationalContext.CompanyId
                    || snapshot.ExpectedEstablishmentId != operationalContext.EstablishmentId
                    || snapshot.ExpectedMovementWatermark != watermark || snapshot.ExpectedQuantity != stockBefore))
                    throw new InvalidOperationException("INVENTORY_SNAPSHOT_STALE");
            }
            decimal stockAfter;

            switch (type)
            {
                case InventoryMovementType.Entry:
                    stockAfter = stockBefore + quantity;
                    break;
                case InventoryMovementType.Exit:
                    if (stockBefore < quantity)
                    {
                        _logger.LogWarning(
                            "Insufficient stock for inventory exit. ProductId {ProductId} UserId {UserId} CompanyId {CompanyId} EstablishmentId {EstablishmentId} StockBefore {StockBefore} RequestedQuantity {RequestedQuantity}",
                            product.Id,
                            operationalContext.UserId,
                            operationalContext.CompanyId,
                            operationalContext.EstablishmentId,
                            stockBefore,
                            quantity);
                        throw new InvalidOperationException("INSUFFICIENT_STOCK");
                    }
                    stockAfter = stockBefore - quantity;
                    break;
                case InventoryMovementType.Sale:
                    if (stockBefore < quantity)
                    {
                        _logger.LogWarning(
                            "Insufficient stock for sale movement. ProductId {ProductId} UserId {UserId} CompanyId {CompanyId} EstablishmentId {EstablishmentId} StockBefore {StockBefore} RequestedQuantity {RequestedQuantity}",
                            product.Id,
                            operationalContext.UserId,
                            operationalContext.CompanyId,
                            operationalContext.EstablishmentId,
                            stockBefore,
                            quantity);
                        throw new InvalidOperationException("INSUFFICIENT_STOCK");
                    }
                    stockAfter = stockBefore - quantity;
                    break;
                case InventoryMovementType.Void:
                    stockAfter = stockBefore + quantity;
                    break;
                case InventoryMovementType.Return:
                    stockAfter = stockBefore + quantity;
                    break;
                case InventoryMovementType.Adjustment:
                    stockAfter = quantity;
                    break;
                default:
                    throw new InvalidOperationException("INVALID_MOVEMENT_TYPE");
            }

            if (productStock is null)
            {
                throw new InvalidOperationException("INVENTORY_CONCURRENCY_CONFLICT");
            }

            var now = _businessClock.UtcNow;
            var businessDate = _businessClock.GetBusinessDate(now, operationalContext.CompanyTimeZoneId);
            productStock.Quantity = stockAfter;
            productStock.UpdatedAt = now;

            var movement = new InventoryMovement
            {
                RequestId = requestId,
                RequestHash = hash,
                RequestEmissionPointId = requestId.HasValue ? operationalContext.EmissionPointId : null,
                ProductId = product.Id,
                CompanyId = operationalContext.CompanyId,
                EstablishmentId = operationalContext.EstablishmentId,
                Type = type,
                SourceType = sourceType,
                SourceId = sourceId,
                SourceLineId = sourceLineId,
                Quantity = quantity,
                StockBefore = stockBefore,
                StockAfter = stockAfter,
                Reference = reference?.Trim(),
                Notes = notes?.Trim(),
                UserId = operationalContext.UserId,
                BusinessDate = businessDate,
                TimeZoneIdSnapshot = operationalContext.CompanyTimeZoneId,
                CreatedAt = now
            };

            _context.InventoryMovements.Add(movement);

            await _context.SaveChangesAsync();
            if (transaction is not null)
            {
                await transaction.CommitAsync();
            }

            return new InventoryMovementDto
            {
                Id = movement.Id,
                RequestId = movement.RequestId,
                ProductId = product.Id,
                ProductName = product.Name,
                Type = movement.Type,
                SourceType = movement.SourceType,
                SourceId = movement.SourceId,
                SourceLineId = movement.SourceLineId,
                Quantity = movement.Quantity,
                StockBefore = movement.StockBefore,
                StockAfter = movement.StockAfter,
                Reference = movement.Reference,
                Notes = movement.Notes,
                UserId = movement.UserId,
                BusinessDate = movement.BusinessDate,
                TimeZoneIdSnapshot = movement.TimeZoneIdSnapshot,
                CreatedAt = movement.CreatedAt
            };
        }
        catch (Exception ex) when (IsConcurrencyFailure(ex))
        {
            if (requestId.HasValue) _context.ChangeTracker.Clear();
            _logger.LogWarning(
                ex,
                "Inventory concurrency conflict. ProductId {ProductId} MovementType {MovementType} Quantity {Quantity}",
                productId,
                type,
                quantity);
            throw new InvalidOperationException("INVENTORY_CONCURRENCY_CONFLICT", ex);
        }
        catch
        {
            if (requestId.HasValue) _context.ChangeTracker.Clear();
            throw;
        }
    }

    private async Task<bool> HasPhysicalHistoricalSourceAsync(OperationalContext operational, int productId,
        InventoryMovementSourceType sourceType, int? sourceId, int? sourceLineId, decimal quantity)
    {
        if (sourceType == InventoryMovementSourceType.PurchaseReceiptCancel)
            return await _context.PurchaseReceiptItems.AsNoTracking().AnyAsync(i => i.Id == sourceLineId
                && i.PurchaseReceiptId == sourceId && i.ProductId == productId && i.Quantity == quantity
                && i.PurchaseReceipt.CompanyId == operational.CompanyId
                && i.PurchaseReceipt.EstablishmentId == operational.EstablishmentId
                && _context.InventoryMovements.Any(m => m.CompanyId == operational.CompanyId
                    && m.EstablishmentId == operational.EstablishmentId && m.ProductId == productId
                    && m.SourceType == InventoryMovementSourceType.PurchaseReceipt
                    && m.SourceId == sourceId && m.SourceLineId == sourceLineId && m.Quantity == quantity));
        if (sourceType == InventoryMovementSourceType.SaleVoid)
            return await _context.SaleItems.AsNoTracking().AnyAsync(i => i.Id == sourceLineId
                && i.SaleId == sourceId && i.ProductId == productId && i.Quantity == quantity
                && i.TracksInventorySnapshot && i.Sale.CompanyId == operational.CompanyId
                && i.Sale.EstablishmentId == operational.EstablishmentId
                && i.Sale.EmissionPointId == operational.EmissionPointId);

        return await _context.CreditNoteItems.AsNoTracking().AnyAsync(i => i.Id == sourceLineId
            && i.CreditNoteId == sourceId && i.ProductId == productId && i.Quantity == quantity
            && i.TracksInventorySnapshot && i.CreditNote.CompanyId == operational.CompanyId
            && i.CreditNote.EstablishmentId == operational.EstablishmentId
            && i.CreditNote.EmissionPointId == operational.EmissionPointId
            && i.SaleItem != null && i.SaleItem.TracksInventorySnapshot
            && i.SaleItem.SaleId == i.CreditNote.OriginalSaleId
            && i.SaleItem.ProductId == productId && i.SaleItem.Quantity >= quantity
            && i.SaleItem.Sale.CompanyId == operational.CompanyId);
    }

    private async Task<Product> GetValidProductAsync(int productId, int companyId)
    {
        var product = await GetProductInCompanyAsync(productId, companyId);

        if (!product.IsActive)
        {
            throw new InvalidOperationException("PRODUCT_INACTIVE");
        }

        return product;
    }

    private async Task<Product> GetProductInCompanyAsync(int productId, int companyId)
    {
        var product = await _context.Products
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId && p.CompanyId == companyId);

        if (product is null)
        {
            throw new KeyNotFoundException("PRODUCT_NOT_FOUND");
        }

        return product;
    }

    private IQueryable<InventoryMovement> BuildMovementQuery(int companyId, int establishmentId)
    {
        return _context.InventoryMovements
            .Where(m => m.CompanyId == companyId
                && m.EstablishmentId == establishmentId);
    }

    private Task<ProductStock?> GetLockedProductStockAsync(int productId, int companyId, int establishmentId)
    {
        return _context.ProductStocks
            .FromSqlInterpolated($@"
                SELECT *
                FROM ""ProductStocks""
                WHERE ""ProductId"" = {productId}
                  AND ""CompanyId"" = {companyId}
                  AND ""EstablishmentId"" = {establishmentId}
                FOR UPDATE")
            .SingleOrDefaultAsync();
    }

    private async Task<ProductStock> CreateAndLockProductStockAsync(int productId, int companyId, int establishmentId)
    {
        var productStock = new ProductStock
        {
            ProductId = productId,
            CompanyId = companyId,
            EstablishmentId = establishmentId,
            Quantity = 0m,
            UpdatedAt = DateTime.UtcNow
        };

        _context.ProductStocks.Add(productStock);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            _context.Entry(productStock).State = EntityState.Detached;
        }

        var lockedProductStock = await GetLockedProductStockAsync(productId, companyId, establishmentId);
        return lockedProductStock ?? throw new InvalidOperationException("INVENTORY_CONCURRENCY_CONFLICT");
    }

    private static bool IsUniqueViolation(DbUpdateException exception)
    {
        return exception.InnerException is PostgresException postgresException
            && postgresException.SqlState == PostgresErrorCodes.UniqueViolation;
    }

    private static bool IsConcurrencyFailure(Exception exception)
    {
        return exception switch
        {
            DbUpdateException dbUpdateException when dbUpdateException.InnerException is PostgresException postgresException
                && (postgresException.SqlState == PostgresErrorCodes.UniqueViolation
                    || postgresException.SqlState == PostgresErrorCodes.DeadlockDetected
                    || postgresException.SqlState == PostgresErrorCodes.SerializationFailure
                    || postgresException.SqlState == PostgresErrorCodes.LockNotAvailable) => true,
            PostgresException postgresException when postgresException.SqlState == PostgresErrorCodes.DeadlockDetected
                || postgresException.SqlState == PostgresErrorCodes.SerializationFailure
                || postgresException.SqlState == PostgresErrorCodes.LockNotAvailable => true,
            _ => false
        };
    }

    private static StockStatus ResolveStockStatus(decimal quantity, decimal minimumStock)
    {
        if (quantity <= 0m)
        {
            return StockStatus.OutOfStock;
        }

        return minimumStock > 0m && quantity <= minimumStock
            ? StockStatus.LowStock
            : StockStatus.Ok;
    }
}
