import { inject, provideEnvironmentInitializer } from '@angular/core';
import type { Routes } from '@angular/router';
import { PrimeNG } from 'primeng/config';

import { megaPrimeTheme, megaPrimeTranslation } from '../../mega-primeng-theme';

export const leadsRoutes: Routes = [{
  path: '',
  providers: [
    provideEnvironmentInitializer(() => {
      inject(PrimeNG).setConfig({
        translation: megaPrimeTranslation,
        theme: { preset: megaPrimeTheme, options: { darkModeSelector: false } },
      });
    }),
  ],
  children: [
    { path: '', pathMatch: 'full', loadComponent: () => import('./gestor-leads').then(m => m.GestorLeadsPage) },
    { path: 'relatorio', title: 'Relatório de atendimentos | Mega Gestor Rental', loadComponent: () => import('../gestor-atendimentos-relatorio/gestor-atendimentos-relatorio').then(m => m.GestorAtendimentosRelatorioPage) },
    { path: 'novo', title: 'Novo atendimento | Mega Gestor Rental', loadComponent: () => import('../gestor-lead-form/gestor-lead-form').then(m => m.GestorLeadFormPage) },
    { path: ':id/editar', title: 'Editar atendimento | Mega Gestor Rental', loadComponent: () => import('../gestor-lead-form/gestor-lead-form').then(m => m.GestorLeadFormPage) },
  ],
}];
