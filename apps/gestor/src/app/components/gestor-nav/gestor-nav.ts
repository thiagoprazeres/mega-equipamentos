import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Tooltip } from 'primeng/tooltip';
import { LucideDynamicIcon, LucideBanknote, LucideChevronDown, LucideClipboardList,
  LucideFileText, LucideTruck, LucideHandCoins, LucideLayoutDashboard, LucidePackage, LucideSettings,
  LucideMessagesSquare, LucideUsersRound, LucideReceipt, LucideTags, LucideList,
  LucideListChecks, LucidePanelLeftClose, LucideExternalLink, type LucideIcon } from '@lucide/angular';
import { UserAvatarComponent } from '../user-avatar/user-avatar';
import { AuthService } from '../../services/auth.service';
import { LeadAttentionCount, ReviewCount } from '../../services/review-count';

declare const MEGA_VERSION: string;

interface NavLink { label: string; path: string; icon: LucideIcon; exact?: boolean }
interface NavGroup { label: string; links: NavLink[] }

const link = (label: string, path: string, icon: LucideIcon, exact = false): NavLink => ({ label, path, icon, exact });
const STORAGE = 'mega.nav.closed';

@Component({
  selector: 'app-gestor-nav',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, Tooltip, LucideDynamicIcon, UserAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.collapsed]': 'collapsed()' },
  template: `
    <nav aria-label="Menu da área gestora">
      <a class="brand" routerLink="/" (click)="navigate.emit()">
        <img width="36" height="36" src="/mega-gestor-symbol.svg" alt="" />
        <span class="label"><strong>Mega Gestor</strong><small>Rental</small></span>
      </a>
      <button type="button" class="rail-toggle" aria-controls="gestor-menu" [attr.aria-expanded]="!collapsed()"
        [attr.aria-label]="collapsed() ? 'Expandir menu' : 'Recolher menu'" (click)="toggle.emit()">
        <svg [lucideIcon]="panel" [class.rotate-180]="collapsed()"></svg>
      </button>

      <div class="scroll">
        <ng-container *ngTemplateOutlet="entry; context: { $implicit: home }" />
        @for (group of groups; track group.label) {
          <section>
            <button type="button" class="heading" [attr.aria-expanded]="isOpen(group)" (click)="toggleGroup(group)">
              <span class="label">{{ group.label }}</span>
              <svg class="chevron" [lucideIcon]="chevron" [class.closed]="!isOpen(group)"></svg>
            </button>
            @if (collapsed() || isOpen(group)) {
              <ul>
                @for (item of group.links; track item.path) {
                  <li><ng-container *ngTemplateOutlet="entry; context: { $implicit: item }" /></li>
                }
              </ul>
            }
          </section>
        }
      </div>

      <footer>
        <a routerLink="/perfil" routerLinkActive="current" class="entry" (click)="navigate.emit()"
          pTooltip="Meu perfil" tooltipPosition="right" [tooltipDisabled]="!collapsed()">
          <app-user-avatar class="avatar" [src]="avatar()" [name]="name()" [size]="28" />
          <span class="label min-w-0"><strong class="block truncate">{{ name() }}</strong><small>Meu perfil</small></span>
        </a>
        <a class="entry" href="https://megaequip.com.br/" target="_blank" rel="noopener"
          pTooltip="Site público" tooltipPosition="right" [tooltipDisabled]="!collapsed()" [attr.aria-label]="collapsed() ? 'Site público' : null">
          <svg [lucideIcon]="external"></svg><span class="label">Site público</span>
        </a>
        @if (version) { <small class="version label">{{ version }}</small> }
      </footer>
    </nav>

    <ng-template #entry let-item>
      <a class="entry" [routerLink]="item.path" routerLinkActive="current" ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: item.exact }" (click)="navigate.emit()"
        [attr.aria-label]="collapsed() ? item.label : null"
        [pTooltip]="item.label" tooltipPosition="right" [tooltipDisabled]="!collapsed()">
        <svg [lucideIcon]="item.icon"></svg>
        <span class="label">{{ item.label }}</span>
        @if (item.path === '/financeiro/contas-a-receber' && reviews.count()) {
          <span class="badge" title="Parcelas em revisão">{{ reviews.count() }}</span>
        }
        @if (item.path === '/atendimentos' && leads.count()) {
          <span class="badge" title="Atendimentos para hoje">{{ leads.count() }}</span>
        }
      </a>
    </ng-template>`,
  styleUrl: './gestor-nav.css'
})
export class GestorNavComponent {
  readonly collapsed = input(false);
  readonly navigate = output<void>();
  readonly toggle = output<void>();

  protected readonly chevron = LucideChevronDown;
  protected readonly panel = LucidePanelLeftClose;
  protected readonly external = LucideExternalLink;
  protected readonly reviews = inject(ReviewCount);
  protected readonly leads = inject(LeadAttentionCount);
  protected readonly name = signal('Usuário');
  protected readonly avatar = signal<string | undefined>(undefined);
  protected readonly version = typeof MEGA_VERSION === 'string' ? 'v' + MEGA_VERSION : '';
  protected readonly home = link('Dashboard', '/', LucideLayoutDashboard, true);
  protected readonly groups: NavGroup[] = [
    { label: 'Comercial', links: [link('Atendimentos', '/atendimentos', LucideMessagesSquare), link('Clientes', '/clientes', LucideUsersRound),
      link('Orçamentos', '/orcamentos', LucideClipboardList)] },
    { label: 'Operacional', links: [link('Contratos', '/contratos', LucideFileText, true), link('Devoluções', '/contratos/devolucoes-atrasadas', LucideTruck), link('Estoque', '/equipamentos', LucidePackage)] },
    { label: 'Financeiro', links: [link('Visão geral', '/financeiro', LucideBanknote, true),
      link('Contas a receber', '/financeiro/contas-a-receber', LucideHandCoins),
      link('Contas a pagar', '/financeiro/contas-a-pagar', LucideReceipt), link('Lançamentos', '/financeiro/lancamentos', LucideList),
      link('Categorias', '/financeiro/categorias', LucideTags), link('Conciliação', '/recebimentos', LucideListChecks)] },
    { label: 'Administração', links: [link('Usuários', '/usuarios', LucideUsersRound), link('Configurações', '/configuracoes', LucideSettings)] }
  ];
  private readonly closedGroups = signal<string[]>(readClosed());

  constructor() {
    void inject(AuthService).getSession().then(session => {
      const user = session?.user;
      const meta = user?.user_metadata;
      this.name.set(meta?.['full_name'] || meta?.['name'] || user?.email || 'Usuário');
      const picture: unknown = meta?.['avatar_url'] ?? meta?.['picture'];
      this.avatar.set(typeof picture === 'string' && picture.startsWith('https://') ? picture : undefined);
    }).catch(() => {});
    this.reviews.refresh();
    this.leads.refresh();
  }

  protected isOpen(group: NavGroup): boolean {
    return !this.closedGroups().includes(group.label);
  }

  protected toggleGroup(group: NavGroup): void {
    this.closedGroups.update(list => list.includes(group.label) ? list.filter(l => l !== group.label) : [...list, group.label]);
    try { localStorage.setItem(STORAGE, JSON.stringify(this.closedGroups())); } catch {}
  }
}

function readClosed(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch { return []; }
}
