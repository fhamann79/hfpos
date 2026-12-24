namespace Pos.Backend.Api.Core.Security;

public static class AppPermissions
{
    public const string AuthProbeAdmin = "AUTH_PROBE_ADMIN";
    public const string AuthProbeSupervisor = "AUTH_PROBE_SUPERVISOR";
    public const string AuthProbeCashier = "AUTH_PROBE_CASHIER";
    public const string CatalogCategoriesRead = "CATALOG_CATEGORIES_READ";
    public const string CatalogCategoriesWrite = "CATALOG_CATEGORIES_WRITE";
    public const string CatalogProductsRead = "CATALOG_PRODUCTS_READ";
    public const string CatalogProductsWrite = "CATALOG_PRODUCTS_WRITE";
    public const string CatalogProductPricesBatch = "CATALOG_PRODUCT_PRICES_BATCH";
    public const string CustomersRead = "CUSTOMERS_READ";
    public const string CustomersWrite = "CUSTOMERS_WRITE";
    public const string SuppliersRead = "SUPPLIERS_READ";
    public const string SuppliersWrite = "SUPPLIERS_WRITE";
    public const string PurchasesRead = "PURCHASES_READ";
    public const string PurchasesWrite = "PURCHASES_WRITE";
    public const string CashSessionsRead = "CASH_SESSIONS_READ";
    public const string CashSessionsWrite = "CASH_SESSIONS_WRITE";
    public const string OpStructureRead = "OP_STRUCTURE_READ";
    public const string OpStructureWrite = "OP_STRUCTURE_WRITE";
    public const string PosSalesCreate = "POS_SALES_CREATE";
    public const string InventoryRead = "INVENTORY_READ";
    public const string InventoryWrite = "INVENTORY_WRITE";
    public const string PosSalesVoid = "POS_SALES_VOID";
    public const string ReportsSalesRead = "REPORTS_SALES_READ";
    public const string SriDocumentsSign = "SRI_DOCUMENTS_SIGN";
    public const string SriDocumentsSubmit = "SRI_DOCUMENTS_SUBMIT";
    public const string FiscalSettingsRead = "FISCAL_SETTINGS_READ";
    public const string FiscalSettingsWrite = "FISCAL_SETTINGS_WRITE";
    public const string AdminUsersRead = "ADMIN_USERS_READ";
    public const string AdminUsersWrite = "ADMIN_USERS_WRITE";
    public const string UsersRecoveryManage = "USERS_RECOVERY_MANAGE";
    public const string AdminRolesRead = "ADMIN_ROLES_READ";
    public const string AdminRolesWrite = "ADMIN_ROLES_WRITE";
    public const string PrivacyNoticeManage = "PRIVACY_NOTICE_MANAGE";
    public const string PrivacyEvidenceRead = "PRIVACY_EVIDENCE_READ";
}
