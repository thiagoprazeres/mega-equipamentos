import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Abas do item de menu Equipamentos: Catálogo, Unidades e Disponibilidade. */
@Component({
  selector: 'app-equipamentos-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="tabs" aria-label="Equipamentos">
      @for (t of tabs; track t.path) {
        <a [routerLink]="t.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page">{{ t.label }}</a>
      }
    </nav>
  `,
  styles: `
    .tabs { display: flex; gap: .25rem; border-bottom: 1px solid #e2e8f0; overflow-x: auto; }
    a { padding: .625rem 1rem; font-weight: 600; font-size: .9375rem; color: #475569; border-bottom: 2px solid transparent;
      margin-bottom: -1px; white-space: nowrap; }
    a:hover { color: #004aad; }
    a.on { color: #004aad; border-bottom-color: #004aad; }
  `,
})
export class EquipamentosTabs {
  protected readonly tabs = [
    { label: 'Catálogo', path: '/equipamentos' },
    { label: 'Unidades', path: '/equipamentos/unidades' },
    { label: 'Disponibilidade', path: '/equipamentos/disponibilidade' },
  ];
}
