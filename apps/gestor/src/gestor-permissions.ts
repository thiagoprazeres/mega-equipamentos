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
  'logistics.read',
  'logistics.write',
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
    'logistics.read',
    'logistics.write',
  ],
  // O operador trabalha pela Logística (entregas e coletas), sem contrato,
  // cliente ou valores.
  operador: [
    ...BASE_READ_PERMISSIONS,
    'logistics.read',
    'logistics.write',
  ],
  financeiro: [
    ...BASE_READ_PERMISSIONS,
    'customers.read',
    'contracts.read',
    'logistics.read',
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
  today: { read: 'logistics.read', write: 'logistics.write' },
};

/** Ações de contrato que são da Logística: confirmar entrega, coleta e renovação. */
const LOGISTICS_CONTRACT_ACTIONS = new Set(['late', 'late/resolve', ':id/delivered']);

export function permissionsForRole(role: GestorRole): readonly GestorPermission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function roleCan(role: GestorRole, permission: GestorPermission): boolean {
  return permissionsForRole(role).includes(permission);
}

export function permissionForRequest(
  resource: string,
  httpMethod: string,
  id?: string,
  action?: string
): GestorPermission | null {
  const read = httpMethod === 'GET' || httpMethod === 'HEAD';

  if (resource === 'rental-contracts' && id) {
    const key = /^\d+$/.test(id) ? ':id' : id;
    if (LOGISTICS_CONTRACT_ACTIONS.has(action ? `${key}/${action}` : key)) {
      return read ? 'logistics.read' : 'logistics.write';
    }
  }

  const permissions = RESOURCE_PERMISSIONS[resource];

  if (!permissions) {
    return null;
  }

  return read ? permissions.read : permissions.write;
}

export function homeRouteForRole(role: GestorRole): string {
  switch (role) {
    case 'vendedor':
      return '/leads';
    case 'operador':
      return '/logistica';
    case 'financeiro':
    case 'admin':
      return '/';
  }
}
