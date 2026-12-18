import { LucideBanknote, LucideCalendarClock, LucideClipboardList, LucideFileText, LucideHandCoins,
  LucideLayoutDashboard, LucideList, LucideListChecks, LucideMessagesSquare, LucidePackage, LucideReceipt,
  LucideSettings, LucideTags, LucideTruck, LucideUsersRound, type LucideIcon } from '@lucide/angular';
import { roleCan, type GestorPermission, type GestorRole } from '../../../gestor-permissions';

export interface NavLink { label: string; path: string; icon: LucideIcon; permission: GestorPermission; exact?: boolean }
/** Grupo sem rótulo aparece sem cabeçalho (menu curto do operador). */
export interface NavGroup { label: string | null; links: NavLink[] }
export interface NavMenu { home: NavLink | null; groups: NavGroup[] }

const link = (label: string, path: string, icon: LucideIcon, permission: GestorPermission, exact = false): NavLink =>
  ({ label, path, icon, permission, exact });

const dashboard = link('Dashboard', '/', LucideLayoutDashboard, 'finance.read', true);
const atendimentos = link('Atendimentos', '/atendimentos', LucideMessagesSquare, 'leads.read');
const clientes = link('Clientes', '/clientes', LucideUsersRound, 'customers.read');
const orcamentos = link('Orçamentos', '/orcamentos', LucideClipboardList, 'quotes.read');
const contratos = link('Contratos', '/contratos', LucideFileText, 'contracts.read', true);
const logistica = link('Logística', '/logistica', LucideTruck, 'logistics.read');
const devolucoes = link('Devoluções atrasadas', '/contratos/devolucoes-atrasadas', LucideCalendarClock, 'logistics.read');
const equipamentos = link('Equipamentos', '/equipamentos', LucidePackage, 'catalog.read');
const financeiro: NavGroup = { label: 'Financeiro', links: [
  link('Visão geral', '/financeiro', LucideBanknote, 'finance.read', true),
  link('Contas a receber', '/financeiro/contas-a-receber', LucideHandCoins, 'finance.read'),
  link('Contas a pagar', '/financeiro/contas-a-pagar', LucideReceipt, 'finance.read'),
  link('Lançamentos', '/financeiro/lancamentos', LucideList, 'finance.read'),
  link('Categorias', '/financeiro/categorias', LucideTags, 'finance.read'),
  link('Conciliação', '/recebimentos', LucideListChecks, 'finance.read'),
] };

/** O menu de cada perfil mostra só o que ele usa no dia a dia. */
const MENUS: Record<GestorRole, NavMenu> = {
  admin: { home: dashboard, groups: [
    { label: 'Comercial', links: [atendimentos, clientes, orcamentos, contratos] },
    { label: 'Operacional', links: [logistica, devolucoes, equipamentos] },
    financeiro,
    { label: 'Administração', links: [
      link('Usuários', '/usuarios', LucideUsersRound, 'staff.read'),
      link('Configurações', '/configuracoes', LucideSettings, 'company.write'),
    ] },
  ] },
  vendedor: { home: null, groups: [
    { label: 'Comercial', links: [atendimentos, clientes, orcamentos, contratos] },
    { label: 'Operacional', links: [logistica, equipamentos] },
  ] },
  operador: { home: null, groups: [{ label: null, links: [logistica, devolucoes, equipamentos] }] },
  financeiro: { home: dashboard, groups: [
    financeiro,
    { label: 'Consulta', links: [contratos, clientes] },
  ] },
};

/** Menu do perfil, sem nenhum link que o perfil não possa abrir. */
export function navMenuForRole(role: GestorRole | null): NavMenu {
  if (!role) return { home: null, groups: [] };
  const allowed = (item: NavLink) => roleCan(role, item.permission);
  const menu = MENUS[role];
  return {
    home: menu.home && allowed(menu.home) ? menu.home : null,
    groups: menu.groups
      .map(group => ({ ...group, links: group.links.filter(allowed) }))
      .filter(group => group.links.length > 0),
  };
}
