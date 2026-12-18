import {
  GESTOR_PERMISSIONS,
  homeRouteForRole,
  permissionForRequest,
  permissionsForRole,
  roleCan,
} from './gestor-permissions';

describe('permissões do Gestor', () => {
  it('aplica a matriz de cada papel', () => {
    expect(permissionsForRole('admin')).toEqual(GESTOR_PERMISSIONS);
    expect(roleCan('vendedor', 'leads.write')).toBeTrue();
    expect(roleCan('vendedor', 'finance.read')).toBeFalse();
    expect(roleCan('vendedor', 'staff.write')).toBeFalse();
    expect(roleCan('operador', 'logistics.write')).toBeTrue();
    expect(roleCan('operador', 'catalog.read')).toBeTrue();
    expect(roleCan('operador', 'catalog.write')).toBeFalse();
    expect(roleCan('operador', 'contracts.read')).toBeFalse();
    expect(roleCan('operador', 'customers.read')).toBeFalse();
    expect(roleCan('operador', 'leads.read')).toBeFalse();
    expect(roleCan('financeiro', 'logistics.read')).toBeTrue();
    expect(roleCan('financeiro', 'logistics.write')).toBeFalse();
    expect(roleCan('vendedor', 'logistics.write')).toBeTrue();
    expect(roleCan('operador', 'finance.read')).toBeFalse();
    expect(roleCan('financeiro', 'finance.write')).toBeTrue();
    expect(roleCan('financeiro', 'contracts.write')).toBeFalse();
    expect(roleCan('financeiro', 'company.write')).toBeFalse();
  });

  it('mapeia cada recurso da API para leitura ou escrita', () => {
    expect(permissionForRequest('categories', 'GET')).toBe('catalog.read');
    expect(permissionForRequest('equipments', 'POST')).toBe('catalog.write');
    expect(permissionForRequest('customers', 'GET')).toBe('customers.read');
    expect(permissionForRequest('leads', 'PATCH')).toBe('leads.write');
    expect(permissionForRequest('staff-users', 'GET')).toBe('staff.read');
    expect(permissionForRequest('staff-users', 'POST')).toBe('staff.write');
    expect(permissionForRequest('rental-contracts', 'GET')).toBe('contracts.read');
    expect(permissionForRequest('rental-quotes', 'POST')).toBe('quotes.write');
    expect(permissionForRequest('invoice-charges', 'PATCH')).toBe('finance.write');
    expect(permissionForRequest('financial-transactions', 'GET')).toBe('finance.read');
    expect(permissionForRequest('receivables', 'POST')).toBe('finance.write');
    expect(permissionForRequest('desconhecido', 'GET')).toBeNull();
    expect(permissionForRequest('today', 'GET')).toBe('logistics.read');
  });

  it('trata entrega, coleta e devoluções atrasadas como Logística', () => {
    expect(permissionForRequest('rental-contracts', 'POST', '12', 'delivered')).toBe('logistics.write');
    expect(permissionForRequest('rental-contracts', 'GET', 'late')).toBe('logistics.read');
    expect(permissionForRequest('rental-contracts', 'POST', 'late', 'resolve')).toBe('logistics.write');
    expect(permissionForRequest('rental-contracts', 'GET', '12')).toBe('contracts.read');
    expect(permissionForRequest('rental-contracts', 'POST', '12', 'units')).toBe('contracts.write');
  });

  it('define a rota inicial de cada papel', () => {
    expect(homeRouteForRole('vendedor')).toBe('/leads');
    expect(homeRouteForRole('operador')).toBe('/logistica');
    expect(homeRouteForRole('financeiro')).toBe('/');
    expect(homeRouteForRole('admin')).toBe('/');
  });
});
