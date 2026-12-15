import type { CatalogStatus } from '../../../../../packages/catalogo/equipamento';
import type { GestorRole } from '../../gestor-permissions';

export type StaffUserRole = GestorRole;

export interface StaffUser {
  id: number;
  authUserId?: string;
  avatarUrl?: string;
  nome: string;
  role: StaffUserRole;
  document?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  notes?: string;
  status?: CatalogStatus;
  createdAt?: string;
  updatedAt?: string;
}
