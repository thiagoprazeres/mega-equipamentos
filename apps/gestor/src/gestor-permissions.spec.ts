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
    expect(roleCan('operador', 'catalog.write')).toBeTrue();
    expect(roleCan('operador', 'leads.read')).toBeFalse();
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
  });

  it('define a rota inicial de cada papel', () => {
    expect(homeRouteForRole('vendedor')).toBe('/leads');
    expect(homeRouteForRole('operador')).toBe('/contratos');
    expect(homeRouteForRole('financeiro')).toBe('/');
    expect(homeRouteForRole('admin')).toBe('/');
  });
});
