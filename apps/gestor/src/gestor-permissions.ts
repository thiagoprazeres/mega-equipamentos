export type GestorRole = 'admin' | 'vendedor' | 'operador' | 'financeiro';

export const GESTOR_PERMISSIONS = [
  'catalog.read',
  'catalog.write',
  'customers.read',
  'customers.write',
  'leads.read',
  'leads.write',
  'quotes.read',
  'quotes.write',
  'contracts.read',
  'contracts.write',
  'finance.read',
  'finance.write',
  'staff.read',
  'staff.write',
  'company.read',
  'company.write',
] as const;

export type GestorPermission = (typeof GESTOR_PERMISSIONS)[number];

const BASE_READ_PERMISSIONS: GestorPermission[] = [
  'catalog.read',
  'staff.read',
  'company.read',
];

export const ROLE_PERMISSIONS: Record<GestorRole, readonly GestorPermission[]> = {
  admin: GESTOR_PERMISSIONS,
  vendedor: [
    ...BASE_READ_PERMISSIONS,
    'customers.read',
    'customers.write',
    'leads.read',
    'leads.write',
    'quotes.read',
    'quotes.write',
    'contracts.read',
    'contracts.write',
  ],
  operador: [
    ...BASE_READ_PERMISSIONS,
    'catalog.write',
    'customers.read',
    'contracts.read',
    'contracts.write',
  ],
  financeiro: [
    ...BASE_READ_PERMISSIONS,
    'customers.read',
    'contracts.read',
    'finance.read',
    'finance.write',
  ],
};

const RESOURCE_PERMISSIONS: Record<string, { read: GestorPermission; write: GestorPermission }> = {
  categories: { read: 'catalog.read', write: 'catalog.write' },
  equipments: { read: 'catalog.read', write: 'catalog.write' },
  customers: { read: 'customers.read', write: 'customers.write' },
  leads: { read: 'leads.read', write: 'leads.write' },
  'staff-users': { read: 'staff.read', write: 'staff.write' },
  'company-profile': { read: 'company.read', write: 'company.write' },
  'rental-contracts': { read: 'contracts.read', write: 'contracts.write' },
  'rental-quotes': { read: 'quotes.read', write: 'quotes.write' },
  'invoice-charges': { read: 'finance.read', write: 'finance.write' },
  'financial-transactions': { read: 'finance.read', write: 'finance.write' },
  receivables: { read: 'finance.read', write: 'finance.write' },
  'financial-categories': { read: 'finance.read', write: 'finance.write' },
};

export function permissionsForRole(role: GestorRole): readonly GestorPermission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function roleCan(role: GestorRole, permission: GestorPermission): boolean {
  return permissionsForRole(role).includes(permission);
}

export function permissionForRequest(
  resource: string,
  httpMethod: string
): GestorPermission | null {
  const permissions = RESOURCE_PERMISSIONS[resource];

  if (!permissions) {
    return null;
  }

  return httpMethod === 'GET' || httpMethod === 'HEAD' ? permissions.read : permissions.write;
}

export function homeRouteForRole(role: GestorRole): string {
  switch (role) {
    case 'vendedor':
      return '/leads';
    case 'operador':
      return '/contratos';
    case 'financeiro':
    case 'admin':
      return '/';
  }
}
