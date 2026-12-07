export interface UserPageQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean | null;
  roleId?: number | null;
}

export interface User {
  id: number;
  username: string;
  email: string;
  isActive: boolean;
  roleId: number;
  roleCode: string;
  roleName: string;
  companyId: number;
  establishmentId: number;
  emissionPointId: number;
  companyName?: string | null;
  companyRuc?: string | null;
  establishmentCode?: string | null;
  establishmentName?: string | null;
  emissionPointCode?: string | null;
  emissionPointName?: string | null;
}

export interface CreateUserRequest {
  username: string;
  email: string;
  password: string;
  roleId: number;
  establishmentId: number;
  emissionPointId: number;
}

export interface UpdateUserRequest {
  email: string;
  roleId: number;
  establishmentId: number;
  emissionPointId: number;
  isActive: boolean;
}

export interface ChangeUserPasswordRequest {
  newPassword: string;
}
