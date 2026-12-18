import { inject } from '@angular/core';
import { Router, type Routes, type UrlMatcher } from '@angular/router';

import type { GestorPermission } from '../gestor-permissions';
import { gestorAuthGuard } from './services/gestor-auth.guard';

const legacyGestorPath: UrlMatcher = (segments) =>
  segments[0]?.path === 'gestor' ? { consumed: segments } : null;

const allow = (permission: GestorPermission) => ({ permission });

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [gestorAuthGuard],
    data: allow('finance.read'),
    loadComponent: () => import('./pages/dashboard/dashboard').then(m => m.DashboardPage),
    title: 'Dashboard | Mega Gestor Rental',
  },
  { path: 'area-restrita', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', loadComponent: () => import('./pages/gestor-login/gestor-login').then(m => m.GestorLoginPage), title: 'Entrar | Mega Gestor Rental' },
  {
    matcher: legacyGestorPath,
    redirectTo: ({ url, queryParams, fragment }) => {
      const target = url.slice(1).map((segment) => segment.path);
      if (target[0] === 'produtos') target[0] = 'equipamentos';
      return inject(Router).createUrlTree(['/', ...target], {
        queryParams,
        fragment: fragment ?? undefined,
      });
    },
  },
  {
    path: 'equipamentos',
    canActivate: [gestorAuthGuard],
    data: allow('catalog.read'),
    loadComponent: () => import('./pages/gestor-equipamentos/gestor-equipamentos').then(m => m.GestorEquipamentosPage),
    title: 'Equipamentos | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/unidades',
    canActivate: [gestorAuthGuard],
    data: allow('catalog.read'),
    loadComponent: () => import('./pages/gestor-unidades/gestor-unidades').then(m => m.GestorUnidadesPage),
    title: 'Unidades | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/disponibilidade',
    canActivate: [gestorAuthGuard],
    data: allow('catalog.read'),
    loadComponent: () => import('./pages/gestor-disponibilidade/gestor-disponibilidade').then(m => m.GestorDisponibilidadePage),
    title: 'Disponibilidade | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/novo',
    canActivate: [gestorAuthGuard],
    data: allow('catalog.write'),
    loadComponent: () => import('./pages/gestor-equipamento-form/gestor-equipamento-form').then(m => m.GestorEquipamentoFormPage),
    title: 'Novo Equipamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/:id/editar',
    canActivate: [gestorAuthGuard],
    data: allow('catalog.write'),
    loadComponent: () => import('./pages/gestor-equipamento-form/gestor-equipamento-form').then(m => m.GestorEquipamentoFormPage),
    title: 'Editar Equipamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/:id',
    canActivate: [gestorAuthGuard],
    data: allow('catalog.read'),
    loadComponent: () => import('./pages/gestor-equipamento-detalhe/gestor-equipamento-detalhe').then(m => m.GestorEquipamentoDetalhePage),
    title: 'Detalhes do Equipamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'clientes',
    canActivate: [gestorAuthGuard],
    data: allow('customers.read'),
    loadComponent: () => import('./pages/gestor-clientes/gestor-clientes').then(m => m.GestorClientesPage),
    title: 'Clientes | Área Gestora Mega Equipamentos',
  },
  {
    path: 'atendimentos',
    canActivate: [gestorAuthGuard],
    data: allow('leads.read'),
    loadChildren: () => import('./pages/gestor-leads/gestor-leads.routes').then(m => m.leadsRoutes),
    title: 'Atendimentos | Área Gestora Mega Equipamentos',
  },
  // Endereços antigos continuam funcionando.
  { path: 'leads', redirectTo: 'atendimentos', pathMatch: 'full' },
  { path: 'leads/novo', redirectTo: 'atendimentos/novo' },
  { path: 'leads/:id/editar', redirectTo: 'atendimentos/:id/editar' },
  { path: 'leads/:id', redirectTo: 'atendimentos/:id' },

  {
    path: 'atendimentos/:id',
    canActivate: [gestorAuthGuard],
    data: allow('leads.read'),
    loadComponent: () => import('./pages/gestor-lead-detalhe/gestor-lead-detalhe').then(m => m.GestorLeadDetalhePage),
    title: 'Atendimento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'clientes/:id',
    canActivate: [gestorAuthGuard],
    data: allow('customers.read'),
    loadComponent: () => import('./pages/gestor-cliente-detalhe/gestor-cliente-detalhe').then(m => m.GestorClienteDetalhePage),
    title: 'Detalhes do Cliente | Área Gestora Mega Equipamentos',
  },
  {
    path: 'usuarios',
    canActivate: [gestorAuthGuard],
    data: allow('staff.read'),
    loadComponent: () => import('./pages/gestor-usuarios/gestor-usuarios').then(m => m.GestorUsuariosPage),
    title: 'Usuários | Área Gestora Mega Equipamentos',
  },
  {
    path: 'usuarios/novo',
    canActivate: [gestorAuthGuard],
    data: allow('staff.write'),
    loadComponent: () => import('./pages/gestor-usuario-form/gestor-usuario-form').then(m => m.GestorUsuarioFormPage),
    title: 'Novo Usuário | Área Gestora Mega Equipamentos',
  },
  {
    path: 'usuarios/:id/editar',
    canActivate: [gestorAuthGuard],
    data: allow('staff.write'),
    loadComponent: () => import('./pages/gestor-usuario-form/gestor-usuario-form').then(m => m.GestorUsuarioFormPage),
    title: 'Editar Usuário | Área Gestora Mega Equipamentos',
  },
  {
    path: 'usuarios/:id',
    canActivate: [gestorAuthGuard],
    data: allow('staff.read'),
    loadComponent: () => import('./pages/gestor-usuario-detalhe/gestor-usuario-detalhe').then(m => m.GestorUsuarioDetalhePage),
    title: 'Detalhes do Usuário | Área Gestora Mega Equipamentos',
  },
  {
    path: 'orcamentos',
    canActivate: [gestorAuthGuard],
    data: allow('quotes.read'),
    loadComponent: () => import('./pages/gestor-orcamentos/gestor-orcamentos').then(m => m.GestorOrcamentosPage),
    title: 'Orçamentos | Área Gestora Mega Equipamentos',
  },
  {
    path: 'orcamentos/novo',
    canActivate: [gestorAuthGuard],
    data: allow('quotes.write'),
    loadComponent: () => import('./pages/gestor-orcamento-form/gestor-orcamento-form').then(m => m.GestorOrcamentoFormPage),
    title: 'Novo Orçamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'orcamentos/:id/editar',
    canActivate: [gestorAuthGuard],
    data: allow('quotes.write'),
    loadComponent: () => import('./pages/gestor-orcamento-form/gestor-orcamento-form').then(m => m.GestorOrcamentoFormPage),
    title: 'Editar Orçamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'orcamentos/:id',
    canActivate: [gestorAuthGuard],
    data: allow('quotes.read'),
    loadComponent: () => import('./pages/gestor-orcamento-detalhe/gestor-orcamento-detalhe').then(m => m.GestorOrcamentoDetalhePage),
    title: 'Detalhes do Orçamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'contratos',
    canActivate: [gestorAuthGuard],
    data: allow('contracts.read'),
    loadComponent: () => import('./pages/gestor-contratos/gestor-contratos').then(m => m.GestorContratosPage),
    title: 'Contratos | Área Gestora Mega Equipamentos',
  },
  {
    path: 'contratos/busca',
    canActivate: [gestorAuthGuard],
    data: allow('contracts.read'),
    loadComponent: () => import('./pages/gestor-contratos/contract-search').then(m => m.ContractSearchPage),
    title: 'Busca de contratos | Área Gestora Mega Equipamentos',
  },
  { path: 'hoje', redirectTo: 'logistica' },
  {
    path: 'logistica',
    canActivate: [gestorAuthGuard],
    data: allow('logistics.read'),
    loadComponent: () => import('./pages/gestor-hoje/gestor-hoje').then(m => m.GestorHojePage),
    title: 'Logística | Área Gestora Mega Equipamentos',
  },
  {
    path: 'contratos/devolucoes-atrasadas',
    canActivate: [gestorAuthGuard],
    data: allow('logistics.read'),
    loadComponent: () => import('./pages/gestor-devolucoes/gestor-devolucoes').then(m => m.GestorDevolucoesPage),
    title: 'Devoluções atrasadas | Área Gestora Mega Equipamentos',
  },
  {
    path: 'contratos/novo',
    canActivate: [gestorAuthGuard],
    data: allow('contracts.write'),
    loadComponent: () => import('./pages/gestor-contrato-form/gestor-contrato-form').then(m => m.GestorContratoFormPage),
    title: 'Novo Contrato | Área Gestora Mega Equipamentos',
  },
  {
    path: 'contratos/:id/editar',
    canActivate: [gestorAuthGuard],
    data: allow('contracts.write'),
    loadComponent: () => import('./pages/gestor-contrato-form/gestor-contrato-form').then(m => m.GestorContratoFormPage),
    title: 'Editar Contrato | Área Gestora Mega Equipamentos',
  },
  {
    path: 'contratos/:id',
    canActivate: [gestorAuthGuard],
    data: allow('contracts.read'),
    loadComponent: () => import('./pages/gestor-contrato-detalhe/gestor-contrato-detalhe').then(m => m.GestorContratoDetalhePage),
    title: 'Detalhes do Contrato | Área Gestora Mega Equipamentos',
  },
  {
    path: 'recebimentos',
    canActivate: [gestorAuthGuard],
    data: allow('finance.read'),
    loadComponent: () => import('./pages/gestor-recebimentos/gestor-recebimentos').then(m => m.GestorRecebimentosPage),
    title: 'Recebimentos | Área Gestora Mega Equipamentos',
  },
  {
    path: 'perfil',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-perfil/gestor-perfil').then(m => m.GestorPerfilPage),
    title: 'Meu Perfil | Área Gestora Mega Equipamentos',
  },
  {
    path: 'financeiro/contas-a-receber',
    canActivate: [gestorAuthGuard],
    data: allow('finance.read'),
    loadComponent: () => import('./pages/gestor-financeiro/receivables').then(m => m.ReceivablesPage),
    title: 'Contas a receber | Financeiro',
  },
  {
    path: 'financeiro',
    canActivate: [gestorAuthGuard],
    data: allow('finance.read'),
    loadComponent: () => import('./pages/gestor-financeiro/gestor-financeiro').then(m => m.GestorFinanceiroPage),
    title: 'Financeiro | Área Gestora Mega Equipamentos',
  },
  ...['contas-a-pagar','lancamentos','categorias'].map(section => ({
    path: 'financeiro/' + section,
    canActivate: [gestorAuthGuard],
    data: allow('finance.read'),
    loadComponent: () => import('./pages/gestor-financeiro/gestor-financeiro').then(m => m.GestorFinanceiroPage),
    title: 'Financeiro | Área Gestora Mega Equipamentos',
  })),
  {
    path: 'empresa', redirectTo: 'configuracoes', pathMatch: 'full',
  },
  {
    path: 'configuracoes',
    canActivate: [gestorAuthGuard],
    data: allow('company.write'),
    loadComponent: () => import('./pages/gestor-empresa/gestor-empresa').then(m => m.GestorEmpresaPage),
    title: 'Configurações | Área Gestora Mega Equipamentos',
  },
  { path: '**', redirectTo: '/' },
];
