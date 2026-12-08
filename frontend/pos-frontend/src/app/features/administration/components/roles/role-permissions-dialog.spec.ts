import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { of } from 'rxjs';
import { RolePermission } from '../../models/role-permission.model';
import { Role } from '../../models/role.model';
import { RoleService } from '../../services/role.service';
import { RolePermissionsDialog } from './role-permissions-dialog';

const permissions: RolePermission[] = [
  { permissionId: 1, code: 'ADMIN_ROLES_READ', description: 'Read roles', assigned: false },
  { permissionId: 2, code: 'ADMIN_ROLES_WRITE', description: 'Write roles', assigned: false },
  { permissionId: 3, code: 'ADMIN_USERS_READ', description: 'Read users', assigned: true },
];

const adminRole: Role = { id: 8, code: 'ADMIN', name: 'Admin', isActive: true, permissionsCount: 1 };
const otherRole: Role = { id: 9, code: 'CASHIER', name: 'Cashier', isActive: true, permissionsCount: 1 };

describe('RolePermissionsDialog ADMIN recoverability', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [RolePermissionsDialog],
    providers: [
      providePrimeNG({ unstyled: false }),
      { provide: RoleService, useValue: { getPermissions: () => of(permissions.map((item) => ({ ...item }))) } },
    ],
  }));

  it('keeps both ADMIN role permissions checked, disabled, and in the submitted set', async () => {
    const fixture = TestBed.createComponent(RolePermissionsDialog);
    fixture.componentRef.setInput('role', adminRole);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('ADMIN debe conservar');
    expect(element.textContent).toContain('ADMIN_ROLES_READ');
    expect(element.textContent).toContain('Consultar roles y permisos');
    expect(element.textContent).toContain('Obligatorio para ADMIN');
    expect((element.querySelector('#perm-1') as HTMLInputElement).disabled).toBe(true);
    expect((element.querySelector('#perm-2') as HTMLInputElement).disabled).toBe(true);
    expect((element.querySelector('#perm-1') as HTMLInputElement).checked).toBe(true);
    expect((element.querySelector('#perm-2') as HTMLInputElement).checked).toBe(true);
    for (const id of [1, 2]) {
      const checkbox = element.querySelector(`#perm-${id}`)?.closest('p-checkbox');
      expect(checkbox?.closest('.permission-item--required')).not.toBeNull();
      expect(checkbox?.classList.contains('p-checkbox-checked')).toBe(true);
      expect(checkbox?.classList.contains('p-disabled')).toBe(true);
      const box = checkbox?.querySelector('.p-checkbox-box');
      const icon = box?.querySelector('.p-checkbox-icon');
      expect(box).not.toBeNull();
      expect(icon).not.toBeNull();
    }
    component.togglePermission(1, false);
    const emitted: number[][] = [];
    component.submitForm.subscribe((event) => emitted.push(event.permissionIds));
    component.save();
    expect(emitted[0]).toEqual([1, 2, 3]);
  });

  it('allows another role to toggle the same permission codes', async () => {
    const fixture = TestBed.createComponent(RolePermissionsDialog);
    fixture.componentRef.setInput('role', otherRole);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect((element.querySelector('#perm-1') as HTMLInputElement).disabled).toBe(false);
    expect((element.querySelector('#perm-2') as HTMLInputElement).disabled).toBe(false);
    expect(element.querySelector('#perm-1')?.closest('.permission-item--required')).toBeNull();
    expect(element.querySelector('#perm-2')?.closest('.permission-item--required')).toBeNull();
    const component = fixture.componentInstance;
    component.togglePermission(1, true);
    component.togglePermission(2, true);
    component.togglePermission(3, false);
    const emitted: number[][] = [];
    component.submitForm.subscribe((event) => emitted.push(event.permissionIds));
    component.save();
    expect(emitted[0]).toEqual([1, 2]);
  });

  it('puts human labels before exact codes and keeps code-only fallbacks', async () => {
    const fixture = TestBed.createComponent(RolePermissionsDialog);
    fixture.componentRef.setInput('role', otherRole);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    fixture.componentInstance.permissions.set([
      { permissionId: 4, code: 'CASH_SESSIONS_READ', description: 'CASH_SESSIONS_READ', assigned: false },
      { permissionId: 5, code: 'CUSTOM_READ', description: '  Consultar configuración local  ', assigned: false },
      { permissionId: 6, code: 'CUSTOM_EMPTY', description: '   ', assigned: false },
      { permissionId: 7, code: 'CUSTOM_LEGACY', description: 'CUSTOM_LEGACY', assigned: false },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const text = (id: number) => Array.from(
      element.querySelectorAll(`label[for="perm-${id}"] strong, label[for="perm-${id}"] small`),
      node => node.textContent.trim(),
    );
    expect(text(4)).toEqual(['Consultar sesiones de caja', 'CASH_SESSIONS_READ']);
    expect(text(5)).toEqual(['Consultar configuración local', 'CUSTOM_READ']);
    expect(text(6)).toEqual(['CUSTOM_EMPTY']);
    expect(text(7)).toEqual(['CUSTOM_LEGACY']);
  });
});
