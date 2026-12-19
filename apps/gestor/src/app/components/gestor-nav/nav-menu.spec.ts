import { navMenuForRole } from './nav-menu';

const paths = (role: Parameters<typeof navMenuForRole>[0]) =>
  navMenuForRole(role).groups.flatMap(group => group.links.map(item => item.path));

describe('menu por perfil', () => {
  it('mostra ao operador só Logística, Devoluções e Equipamentos, sem grupos', () => {
    const menu = navMenuForRole('operador');
    expect(menu.home).toBeNull();
    expect(menu.groups.map(group => group.label)).toEqual([null]);
    expect(paths('operador')).toEqual(['/logistica', '/contratos/devolucoes-atrasadas', '/equipamentos']);
  });

  it('põe Contratos no Comercial do vendedor', () => {
    expect(navMenuForRole('vendedor').groups.map(group => group.label)).toEqual(['Comercial', 'Operacional']);
    expect(paths('vendedor')).toContain('/contratos');
    expect(paths('vendedor')).not.toContain('/financeiro');
  });

  it('dá ao financeiro Dashboard, Financeiro e consulta de contratos e clientes', () => {
    const menu = navMenuForRole('financeiro');
    expect(menu.home?.path).toBe('/');
    expect(menu.groups.map(group => group.label)).toEqual(['Financeiro', 'Consulta']);
    expect(paths('financeiro')).not.toContain('/logistica');
  });

  it('mostra tudo ao admin e nada sem perfil', () => {
    expect(paths('admin')).toContain('/contratos/devolucoes-atrasadas');
    expect(paths('admin')).toContain('/configuracoes');
    expect(navMenuForRole(null)).toEqual({ home: null, groups: [] });
  });
});
