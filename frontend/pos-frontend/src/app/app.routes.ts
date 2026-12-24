import { Routes } from '@angular/router';
import { initialDataAccessGuard } from './core/guards/initial-data-access.guard';
import { platformGuard } from './modules/platform/platform.guard';
import { AuthGuard } from './core/guards/auth.guard';
import { administrationAccessGuard } from './core/guards/administration-access.guard';
import { cashSessionsAccessGuard } from './core/guards/cash-sessions-access.guard';
import { catalogAccessGuard } from './core/guards/catalog-access.guard';
import { customersAccessGuard } from './core/guards/customers-access.guard';
import { electronicDocumentsAccessGuard } from './core/guards/electronic-documents-access.guard';
import { inventoryAccessGuard } from './core/guards/inventory-access.guard';
import { fiscalSettingsAccessGuard } from './core/guards/fiscal-settings-access.guard';
import { operationalStructureAccessGuard } from './core/guards/operational-structure-access.guard';
import { posAccessGuard } from './core/guards/pos-access.guard';
import { purchaseReceiptsAccessGuard } from './core/guards/purchase-receipts-access.guard';
import { salesReportsAccessGuard } from './core/guards/sales-reports-access.guard';
import { suppliersAccessGuard } from './core/guards/suppliers-access.guard';

export const routes: Routes = [
  { path: 'matriculacion', loadComponent: () => import('./features/privacy/privacy-enrollment').then(m => m.PrivacyEnrollment) },
  { path: 'aviso-privacidad/:id', loadComponent: () => import('./features/privacy/privacy-buyers').then(m => m.PrivacyBuyers) },
  { path: 'politica-privacidad', data: { platform: true }, loadComponent: () => import('./features/privacy/privacy-buyers').then(m => m.PrivacyBuyers) },
  { path: 'privacy', canActivate: [AuthGuard], loadComponent: () => import('./features/privacy/privacy-page').then(m => m.PrivacyPage) },
  { path: 'recover-access', loadComponent: () => import('./modules/auth/recovery/recover-access').then(m => m.RecoverAccess) },
  { path: 'recover-access/complete', loadComponent: () => import('./modules/auth/recovery/password-page').then(m => m.PasswordPage) },
  { path: 'recover-access/', loadComponent: () => import('./modules/auth/recovery/recover-access').then(m => m.RecoverAccess) },
  { path: 'recover-access/complete/', loadComponent: () => import('./modules/auth/recovery/password-page').then(m => m.PasswordPage) },
  { path: 'login/', loadComponent: () => import('./modules/auth/login/login').then(m => m.Login) },
  { path: 'account/password', canActivate: [AuthGuard], data: { self: true }, loadComponent: () => import('./modules/auth/recovery/password-page').then(m => m.PasswordPage) },
  { path: 'platform/recover-access/complete', data: { platform: true }, loadComponent: () => import('./modules/auth/recovery/password-page').then(m => m.PasswordPage) },
  { path: 'platform/account/password', canActivate: [platformGuard], data: { platform: true, self: true }, loadComponent: () => import('./modules/auth/recovery/password-page').then(m => m.PasswordPage) },
  { path: 'platform/accounts', canActivate: [platformGuard], loadComponent: () => import('./modules/platform/platform-accounts').then(m => m.PlatformAccounts) },
  { path: 'initial-data', canActivate: [AuthGuard, initialDataAccessGuard],
    loadComponent: () => import('./features/initial-data/initial-data-page').then(m => m.InitialDataPage) },
  { path: 'platform/login', loadComponent: () => import('./modules/platform/platform-login').then(m => m.PlatformLogin) },
  { path: 'platform/tenants', canActivate: [platformGuard], loadComponent: () => import('./modules/platform/platform-tenants').then(m => m.PlatformTenants) },
  { path: 'platform/privacy', canActivate: [platformGuard], loadComponent: () => import('./features/privacy/platform-privacy').then(m => m.PlatformPrivacy) },
  { path: 'platform/tenants/:id/privacy', canActivate: [platformGuard], loadComponent: () => import('./features/privacy/platform-privacy').then(m => m.PlatformPrivacy) },
  {
    path: 'login',
    loadComponent: () => import('./modules/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'dashboard',
    canActivate: [AuthGuard],
    loadComponent: () => import('./modules/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'catalog',
    canActivate: [AuthGuard, catalogAccessGuard],
    loadComponent: () => import('./features/catalog/pages/catalog-page/catalog-page').then((m) => m.CatalogPage),
  },
  {
    path: 'operational-structure',
    canActivate: [AuthGuard, operationalStructureAccessGuard],
    loadComponent: () =>
      import('./features/operational-structure/pages/operational-structure-page/operational-structure-page').then(
        (m) => m.OperationalStructurePage
      ),
  },
  {
    path: 'administration',
    canActivate: [AuthGuard, administrationAccessGuard],
    loadComponent: () =>
      import('./features/administration/pages/administration-page/administration-page').then((m) => m.AdministrationPage),
  },
  {
    path: 'fiscal-settings',
    canActivate: [AuthGuard, fiscalSettingsAccessGuard],
    loadComponent: () =>
      import('./features/fiscal-settings/pages/fiscal-settings-page/fiscal-settings-page').then((m) => m.FiscalSettingsPage),
  },
  {
    path: 'pos',
    canActivate: [AuthGuard, posAccessGuard],
    loadComponent: () => import('./features/pos-workstation/pages/pos-workstation-page/pos-workstation-page').then((m) => m.PosWorkstationPage),
  },
  {
    path: 'sales-reports',
    canActivate: [AuthGuard, salesReportsAccessGuard],
    loadComponent: () =>
      import('./features/sales-reports/pages/sales-report-page/sales-report-page').then((m) => m.SalesReportPage),
  },
  {
    path: 'electronic-documents',
    canActivate: [AuthGuard, electronicDocumentsAccessGuard],
    loadComponent: () =>
      import('./features/electronic-documents/pages/electronic-documents-page/electronic-documents-page').then(
        (m) => m.ElectronicDocumentsPage
      ),
  },
  {
    path: 'inventory',
    canActivate: [AuthGuard, inventoryAccessGuard],
    loadComponent: () => import('./features/inventory/pages/inventory-page/inventory-page').then((m) => m.InventoryPage),
  },
  {
    path: 'suppliers',
    canActivate: [AuthGuard, suppliersAccessGuard],
    loadComponent: () => import('./features/suppliers/pages/suppliers-page/suppliers-page').then((m) => m.SuppliersPage),
  },
  {
    path: 'customers',
    canActivate: [AuthGuard, customersAccessGuard],
    loadComponent: () => import('./features/customers/pages/customers-page/customers-page').then((m) => m.CustomersPage),
  },
  {
    path: 'purchase-receipts',
    canActivate: [AuthGuard, purchaseReceiptsAccessGuard],
    loadComponent: () =>
      import('./features/purchase-receipts/pages/purchase-receipts-page/purchase-receipts-page').then(
        (m) => m.PurchaseReceiptsPage
      ),
  },
  {
    path: 'cash-sessions',
    canActivate: [AuthGuard, cashSessionsAccessGuard],
    loadComponent: () =>
      import('./features/cash-sessions/pages/cash-sessions-page/cash-sessions-page').then((m) => m.CashSessionsPage),
  },
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
