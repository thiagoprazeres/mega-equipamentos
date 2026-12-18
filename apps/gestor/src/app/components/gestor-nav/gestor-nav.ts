import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Badge } from 'primeng/badge';
import { Tooltip } from 'primeng/tooltip';
import { LucideDynamicIcon, LucideBanknote, LucideChevronDown, LucideClipboardList,
  LucideFileText, LucideTruck, LucideHandCoins, LucideLayoutDashboard, LucidePackage, LucideSettings,
  LucideMessagesSquare, LucideUsersRound, LucideReceipt, LucideTags, LucideList,
  LucideListChecks, LucidePanelLeftClose, LucideExternalLink, type LucideIcon } from '@lucide/angular';
import { AuthService } from '../../services/auth.service';
import { LeadAttentionCount, ReviewCount } from '../../services/review-count';
import { StaffAccessService } from '../../services/staff-access.service';
import type { GestorPermission } from '../../../gestor-permissions';

declare const MEGA_VERSION: string;

interface NavLink { label: string; path: string; icon: LucideIcon; permission: GestorPermission; exact?: boolean }
interface NavGroup { label: string; links: NavLink[] }

const link = (label: string, path: string, icon: LucideIcon, permission: GestorPermission, exact = false): NavLink =>
  ({ label, path, icon, permission, exact });
const STORAGE = 'mega.nav.closed';

@Component({
  selector: 'app-gestor-nav',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, Tooltip, Badge, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.collapsed]': 'collapsed()' },
  template: `
    <nav aria-label="Menu da área gestora">
      <a class="brand" routerLink="/" (click)="navigate.emit()">
        <img width="36" height="36" src="/mega-gestor-symbol.svg" alt="" />
        <span class="nav-text"><strong>Mega Gestor</strong><small>Rental</small></span>
      </a>
      <button type="button" class="rail-toggle" aria-controls="gestor-menu" [attr.aria-expanded]="!collapsed()"
        [attr.aria-label]="collapsed() ? 'Expandir menu' : 'Recolher menu'" (click)="toggle.emit()">
        <svg [lucideIcon]="panel" [class.flipped]="collapsed()"></svg>
      </button>

      <div class="scroll">
        @if (canSeeDashboard()) {
          <ng-container *ngTemplateOutlet="entry; context: { $implicit: home }" />
        }
        @for (group of groups(); track group.label) {
          <section>
            <button type="button" class="heading" [attr.aria-expanded]="isOpen(group)" (click)="toggleGroup(group)">
              <span class="nav-text">{{ group.label }}</span>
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
          @if (avatar() && !avatarFailed()) {
            <img class="nav-avatar" [src]="avatar()" width="28" height="28" alt="" referrerpolicy="no-referrer" (error)="avatarFailed.set(true)" />
          } @else {
            <span class="nav-avatar" aria-hidden="true">{{ initials() }}</span>
          }
          <span class="nav-text profile"><strong>{{ name() }}</strong><small>Meu perfil</small></span>
        </a>
        <a class="entry" href="https://megaequip.com.br/" target="_blank" rel="noopener"
          pTooltip="Site público" tooltipPosition="right" [tooltipDisabled]="!collapsed()" [attr.aria-label]="collapsed() ? 'Site público' : null">
          <svg [lucideIcon]="external"></svg><span class="nav-text">Site público</span>
        </a>
        @if (version) { <small class="version nav-text">{{ version }}</small> }
      </footer>
    </nav>

    <ng-template #entry let-item>
      <a class="entry" [routerLink]="item.path" routerLinkActive="current" ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: item.exact }" (click)="navigate.emit()"
        [attr.aria-label]="collapsed() ? item.label : null"
        [pTooltip]="item.label" tooltipPosition="right" [tooltipDisabled]="!collapsed()">
        <svg [lucideIcon]="item.icon"></svg>
        <span class="nav-text">{{ item.label }}</span>
        @if (item.path === '/financeiro/contas-a-receber' && reviews.count()) {
          <p-badge class="nav-badge" severity="warn" [value]="reviews.count()" title="Parcelas em revisão" />
        }
        @if (item.path === '/atendimentos' && leads.count()) {
          <p-badge class="nav-badge" severity="warn" [value]="leads.count()" title="Atendimentos para hoje" />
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
  protected readonly avatarFailed = signal(false);
  protected readonly initials = computed(() => {
    const name = this.name().trim();
    const parts = name.split(/[\s@.]+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '?') + (parts.length > 1 && !name.includes('@') ? parts[parts.length - 1][0] : '')).toUpperCase();
  });
  protected readonly version = typeof MEGA_VERSION === 'string' ? 'v' + MEGA_VERSION : '';
  protected readonly home = link('Dashboard', '/', LucideLayoutDashboard, 'finance.read', true);
  private readonly allGroups: NavGroup[] = [
    { label: 'Comercial', links: [link('Atendimentos', '/atendimentos', LucideMessagesSquare, 'leads.read'), link('Clientes', '/clientes', LucideUsersRound, 'customers.read'),
      link('Orçamentos', '/orcamentos', LucideClipboardList, 'quotes.read')] },
    { label: 'Operacional', links: [link('Logística', '/logistica', LucideTruck, 'contracts.read'), link('Contratos', '/contratos', LucideFileText, 'contracts.read', true), link('Equipamentos', '/equipamentos', LucidePackage, 'catalog.read')] },
    { label: 'Financeiro', links: [link('Visão geral', '/financeiro', LucideBanknote, 'finance.read', true),
      link('Contas a receber', '/financeiro/contas-a-receber', LucideHandCoins, 'finance.read'),
      link('Contas a pagar', '/financeiro/contas-a-pagar', LucideReceipt, 'finance.read'), link('Lançamentos', '/financeiro/lancamentos', LucideList, 'finance.read'),
      link('Categorias', '/financeiro/categorias', LucideTags, 'finance.read'), link('Conciliação', '/recebimentos', LucideListChecks, 'finance.read')] },
    { label: 'Administração', links: [link('Usuários', '/usuarios', LucideUsersRound, 'staff.read'), link('Configurações', '/configuracoes', LucideSettings, 'company.write')] }
  ];
  protected readonly access = inject(StaffAccessService);
  protected readonly groups = computed(() => this.allGroups
    .map(group => ({ ...group, links: group.links.filter(item => this.access.can(item.permission)) }))
    .filter(group => group.links.length > 0));
  protected readonly canSeeDashboard = computed(() => this.access.can('finance.read'));
  private readonly closedGroups = signal<string[]>(readClosed());

  constructor() {
    void this.access.load();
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
