import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';


import { gestorAuthGuard } from './services/gestor-auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/dashboard/dashboard').then(m => m.DashboardPage),
    title: 'Dashboard | Mega Gestor Rental',
  },
  { path: 'area-restrita', pathMatch: 'full', redirectTo: 'login' },
  { path: 'gestor', redirectTo: '/', pathMatch: 'full' },
  { path: 'login', loadComponent: () => import('./pages/gestor-login/gestor-login').then(m => m.GestorLoginPage), title: 'Entrar | Mega Gestor Rental' },
  {
    path: 'gestor/login',
    pathMatch: 'full',
    redirectTo: ({ queryParams, fragment }) =>
      inject(Router).createUrlTree(['/login'], { queryParams, fragment: fragment ?? undefined }),
  },
  { path: 'gestor/produtos', redirectTo: '/equipamentos', pathMatch: 'full' },
  { path: 'gestor/equipamentos', redirectTo: '/equipamentos', pathMatch: 'full' },
  { path: 'gestor/equipamentos/novo', redirectTo: '/equipamentos/novo', pathMatch: 'full' },
  { path: 'gestor/equipamentos/:id/editar', redirectTo: '/equipamentos/:id/editar', pathMatch: 'full' },
  { path: 'gestor/equipamentos/:id', redirectTo: '/equipamentos/:id', pathMatch: 'full' },
  {
    path: 'equipamentos',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-equipamentos/gestor-equipamentos').then(m => m.GestorEquipamentosPage),
    title: 'Estoque | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/novo',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-equipamento-form/gestor-equipamento-form').then(m => m.GestorEquipamentoFormPage),
    title: 'Novo Equipamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/:id/editar',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-equipamento-form/gestor-equipamento-form').then(m => m.GestorEquipamentoFormPage),
    title: 'Editar Equipamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'equipamentos/:id',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-equipamento-detalhe/gestor-equipamento-detalhe').then(m => m.GestorEquipamentoDetalhePage),
    title: 'Detalhes do Equipamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/clientes',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-clientes/gestor-clientes').then(m => m.GestorClientesPage),
    title: 'Clientes | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/leads',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-leads/gestor-leads').then(m => m.GestorLeadsPage),
    title: 'Leads | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/leads/novo',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-lead-form/gestor-lead-form').then(m => m.GestorLeadFormPage),
    title: 'Novo Lead | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/leads/:id/editar',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-lead-form/gestor-lead-form').then(m => m.GestorLeadFormPage),
    title: 'Editar Lead | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/leads/:id',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-lead-detalhe/gestor-lead-detalhe').then(m => m.GestorLeadDetalhePage),
    title: 'Detalhes do Lead | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/clientes/:id',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-cliente-detalhe/gestor-cliente-detalhe').then(m => m.GestorClienteDetalhePage),
    title: 'Detalhes do Cliente | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/usuarios',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-usuarios/gestor-usuarios').then(m => m.GestorUsuariosPage),
    title: 'Usuários | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/usuarios/novo',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-usuario-form/gestor-usuario-form').then(m => m.GestorUsuarioFormPage),
    title: 'Novo Usuário | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/usuarios/:id/editar',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-usuario-form/gestor-usuario-form').then(m => m.GestorUsuarioFormPage),
    title: 'Editar Usuário | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/usuarios/:id',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-usuario-detalhe/gestor-usuario-detalhe').then(m => m.GestorUsuarioDetalhePage),
    title: 'Detalhes do Usuário | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/orcamentos',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-orcamentos/gestor-orcamentos').then(m => m.GestorOrcamentosPage),
    title: 'Orçamentos | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/orcamentos/novo',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-orcamento-form/gestor-orcamento-form').then(m => m.GestorOrcamentoFormPage),
    title: 'Novo Orçamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/orcamentos/:id/editar',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-orcamento-form/gestor-orcamento-form').then(m => m.GestorOrcamentoFormPage),
    title: 'Editar Orçamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/orcamentos/:id',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-orcamento-detalhe/gestor-orcamento-detalhe').then(m => m.GestorOrcamentoDetalhePage),
    title: 'Detalhes do Orçamento | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/contratos',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-contratos/gestor-contratos').then(m => m.GestorContratosPage),
    title: 'Contratos | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/contratos/novo',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-contrato-form/gestor-contrato-form').then(m => m.GestorContratoFormPage),
    title: 'Novo Contrato | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/contratos/:id/editar',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-contrato-form/gestor-contrato-form').then(m => m.GestorContratoFormPage),
    title: 'Editar Contrato | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/contratos/:id',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-contrato-detalhe/gestor-contrato-detalhe').then(m => m.GestorContratoDetalhePage),
    title: 'Detalhes do Contrato | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/recebimentos',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-recebimentos/gestor-recebimentos').then(m => m.GestorRecebimentosPage),
    title: 'Recebimentos | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/perfil',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-perfil/gestor-perfil').then(m => m.GestorPerfilPage),
    title: 'Meu Perfil | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/financeiro',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-financeiro/gestor-financeiro').then(m => m.GestorFinanceiroPage),
    title: 'Financeiro | Área Gestora Mega Equipamentos',
  },
  {
    path: 'gestor/empresa',
    canActivate: [gestorAuthGuard],
    loadComponent: () => import('./pages/gestor-empresa/gestor-empresa').then(m => m.GestorEmpresaPage),
    title: 'Dados da Empresa | Área Gestora Mega Equipamentos',
  },
  { path: '**', redirectTo: '/' },
];
