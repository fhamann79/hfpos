import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { PERMISSIONS } from '../../../../core/constants/permissions';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-normalizer';
import { RolePermission } from '../../models/role-permission.model';
import { Role } from '../../models/role.model';
import { RoleService } from '../../services/role.service';

export interface RolePermissionsDialogSubmit {
  roleId: number;
  permissionIds: number[];
}

interface PermissionGroup {
  name: string;
  items: RolePermission[];
}

@Component({
  selector: 'app-role-permissions-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, DialogModule, CheckboxModule, ButtonModule, MessageModule],
  templateUrl: './role-permissions-dialog.html',
  styleUrl: './role-permissions-dialog.scss',
})
export class RolePermissionsDialog implements OnChanges {
  private readonly roleService = inject(RoleService);

  @Input({ required: true }) visible = false;
  @Input() role: Role | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() submitForm = new EventEmitter<RolePermissionsDialogSubmit>();

  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly permissions = signal<RolePermission[]>([]);
  readonly groupLabels: Readonly<Record<string, string>> = {
    AUTH_PROBE: 'Comprobación de acceso',
    CATALOG_CATEGORIES: 'Categorías',
    CATALOG_PRODUCTS: 'Productos',
    CATALOG: 'Catálogo',
    OP_STRUCTURE: 'Estructura operativa',
    ADMIN_USERS: 'Usuarios',
    ADMIN_ROLES: 'Roles',
    USERS: 'Recuperación de usuarios',
    CASH: 'Caja',
    CUSTOMERS: 'Clientes',
    FISCAL: 'Configuración fiscal',
    INVENTORY: 'Inventario',
    PURCHASES: 'Compras',
    SRI: 'Documentos electrónicos',
    SUPPLIERS: 'Proveedores',
    POS: 'Punto de venta',
    REPORTS: 'Reportes',
    OTROS: 'Otros',
  };

  private readonly permissionDescriptions: Readonly<Record<string, string>> = {
    AUTH_PROBE_ADMIN: 'Comprobar el acceso de administrador',
    AUTH_PROBE_CASHIER: 'Comprobar el acceso de cajero',
    AUTH_PROBE_SUPERVISOR: 'Comprobar el acceso de supervisor',
    [PERMISSIONS.catalogCategoriesRead]: 'Consultar categorías',
    [PERMISSIONS.catalogCategoriesWrite]: 'Administrar categorías',
    [PERMISSIONS.catalogProductsRead]: 'Consultar productos',
    [PERMISSIONS.catalogProductsWrite]: 'Administrar productos',
    [PERMISSIONS.catalogProductPricesBatch]: 'Actualizar precios del catálogo por lotes',
    [PERMISSIONS.operationalStructureRead]: 'Consultar la estructura operativa',
    [PERMISSIONS.operationalStructureWrite]: 'Administrar la estructura operativa',
    [PERMISSIONS.adminUsersRead]: 'Consultar usuarios',
    [PERMISSIONS.adminUsersWrite]: 'Administrar usuarios',
    [PERMISSIONS.adminRolesRead]: 'Consultar roles y permisos',
    [PERMISSIONS.adminRolesWrite]: 'Administrar roles y permisos',
    [PERMISSIONS.usersRecoveryManage]: 'Gestionar la recuperación asistida de usuarios',
    [PERMISSIONS.cashSessionsRead]: 'Consultar sesiones de caja',
    [PERMISSIONS.cashSessionsWrite]: 'Administrar sesiones de caja',
    [PERMISSIONS.customersRead]: 'Consultar clientes',
    [PERMISSIONS.customersWrite]: 'Administrar clientes',
    [PERMISSIONS.suppliersRead]: 'Consultar proveedores',
    [PERMISSIONS.suppliersWrite]: 'Administrar proveedores',
    [PERMISSIONS.purchasesRead]: 'Consultar recepciones de compra',
    [PERMISSIONS.purchasesWrite]: 'Registrar recepciones de compra',
    [PERMISSIONS.inventoryRead]: 'Consultar inventario',
    [PERMISSIONS.inventoryWrite]: 'Administrar inventario',
    [PERMISSIONS.posSalesCreate]: 'Registrar ventas en el punto de venta',
    [PERMISSIONS.posSalesVoid]: 'Anular ventas en el punto de venta',
    [PERMISSIONS.reportsSalesRead]: 'Consultar reportes de ventas',
    [PERMISSIONS.sriDocumentsSign]: 'Firmar documentos electrónicos',
    [PERMISSIONS.sriDocumentsSubmit]: 'Enviar y consultar documentos electrónicos en el SRI',
    [PERMISSIONS.fiscalSettingsRead]: 'Consultar la configuración fiscal y empresarial',
    [PERMISSIONS.fiscalSettingsWrite]: 'Administrar la configuración fiscal y empresarial',
  };

  permissionTitle(permission: RolePermission): string {
    const description = permission.description?.trim() ?? '';
    return (Object.hasOwn(this.permissionDescriptions, permission.code) ? this.permissionDescriptions[permission.code] : '')
      || (description === permission.code ? '' : description);
  }

  readonly groupedPermissions = computed<PermissionGroup[]>(() => {
    const groups = new Map<string, RolePermission[]>();

    for (const permission of this.permissions()) {
      const group = this.resolveGroup(permission.code);
      const bucket = groups.get(group) ?? [];
      bucket.push(permission);
      groups.set(group, bucket);
    }

    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, items]) => ({ name, items: items.sort((a, b) => a.code.localeCompare(b.code)) }));
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible'] && this.visible && this.role) {
      this.loadPermissions(this.role.id);
    }
  }

  hide(): void {
    this.visibleChange.emit(false);
  }

  togglePermission(permissionId: number, assigned: boolean): void {
    if (this.permissions().some((permission) => permission.permissionId === permissionId && this.isRequiredAdminPermission(permission))) {
      return;
    }
    this.permissions.update((items) =>
      items.map((permission) => (permission.permissionId === permissionId ? { ...permission, assigned } : permission))
    );
  }

  save(): void {
    if (!this.role) {
      return;
    }

    const permissionIds = this.permissions()
      .filter((permission) => permission.assigned || this.isRequiredAdminPermission(permission))
      .map((permission) => permission.permissionId);

    this.submitForm.emit({ roleId: this.role.id, permissionIds });
  }

  isRequiredAdminPermission(permission: RolePermission): boolean {
    return this.role?.code === 'ADMIN'
      && (permission.code === PERMISSIONS.adminRolesRead || permission.code === PERMISSIONS.adminRolesWrite);
  }

  private loadPermissions(roleId: number): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.roleService.getPermissions(roleId).subscribe({
      next: (permissions) => {
        this.permissions.set(permissions);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los permisos.'));
      },
    });
  }

  private resolveGroup(code: string): string {
    const value = code.split('_').slice(0, 2).join('_');

    switch (value) {
      case 'AUTH_PROBE':
      case 'CATALOG_CATEGORIES':
      case 'CATALOG_PRODUCTS':
      case 'CATALOG':
      case 'OP_STRUCTURE':
      case 'ADMIN_USERS':
      case 'ADMIN_ROLES':
      case 'POS':
      case 'REPORTS':
        return value;
      default:
        return code.split('_')[0] || 'OTROS';
    }
  }

}
