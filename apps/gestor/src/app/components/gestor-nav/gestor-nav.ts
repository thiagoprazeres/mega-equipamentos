import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PanelMenu } from 'primeng/panelmenu';
import { MenuItem } from 'primeng/api';
import { LucideDynamicIcon, LucideBanknote, LucideChevronDown, LucideClipboardList,
  LucideFileText, LucideHandCoins, LucideLayoutDashboard, LucidePackage, LucideSettings,
  LucideUserRound, LucideUsersRound, LucideReceipt, LucideTags, LucideList,
  LucideListChecks, type LucideIcon } from '@lucide/angular';
import { AuthService } from '../../services/auth.service';
import { ReviewCount } from '../../services/review-count';

declare const MEGA_VERSION: string;
const link = (label:string, routerLink:string, symbol:LucideIcon) => ({label,routerLink,symbol});

@Component({
  selector:'app-gestor-nav',
  imports:[RouterLink,RouterLinkActive,PanelMenu,LucideDynamicIcon],
  template: `
    <nav aria-label="Menu da área gestora" class="flex h-dvh flex-col bg-white border-r border-slate-200 is-drawer-close:w-16 is-drawer-open:w-64">
      <div class="flex items-center gap-3 p-3 border-b border-slate-200">
        <img width="40" height="40" src="/mega-gestor-symbol.png" alt="Mega Gestor Rental"/>
        <strong class="is-drawer-close:hidden text-sm text-slate-900">Mega Gestor Rental</strong>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto p-2">
        <a class="entry" routerLink="/" routerLinkActive="current" [routerLinkActiveOptions]="{exact:true}" title="Dashboard">
          <svg [lucideIcon]="dashboard"></svg><span class="is-drawer-close:hidden">Dashboard</span>
        </a>
        <p-panelmenu class="is-drawer-close:hidden" [model]="groups" [multiple]="true">
          <ng-template #item let-item>
            @if (item.items) {
              <span class="heading">{{item.label}}<svg [lucideIcon]="arrow" [class.rotate-180]="item.expanded"></svg></span>
            } @else {
              <a class="entry" [routerLink]="item.routerLink" routerLinkActive="current" ariaCurrentWhenActive="page"
                [routerLinkActiveOptions]="{exact:item.routerLink==='/financeiro'}">
                <svg [lucideIcon]="item.symbol"></svg>{{item.label}}
                @if (item.routerLink==='/financeiro/contas-a-receber' && reviews.count()) {
                  <span class="ml-auto bg-amber-100 text-amber-900 rounded-full px-2 text-xs" title="Parcelas em revisão">{{reviews.count()}}</span>
                }
              </a>
            }
          </ng-template>
        </p-panelmenu>
        <div class="is-drawer-open:hidden">
          @for (item of shortcuts; track item.routerLink) {
            <a class="entry" [routerLink]="item.routerLink" [title]="item.label" [attr.aria-label]="item.label" routerLinkActive="current"
              [routerLinkActiveOptions]="{exact:item.routerLink==='/financeiro'}"><svg [lucideIcon]="item['symbol']"></svg></a>
          }
        </div>
      </div>
      <footer class="border-t border-slate-200 p-2">
        <a routerLink="/perfil" routerLinkActive="current" class="entry" title="Meu perfil">
          <span class="avatar">{{name().slice(0,1).toUpperCase()}}</span>
          <span class="min-w-0 is-drawer-close:hidden"><strong class="block truncate">{{name()}}</strong>Meu perfil</span>
        </a>
        <small class="block px-3 text-slate-500 is-drawer-close:hidden">{{version}}</small>
      </footer>
    </nav>`,
  styles:[`
    :host {display:block}
    nav {--p-panelmenu-panel-border-width:0;--p-panelmenu-panel-padding:0;--p-panelmenu-submenu-indent:0;--p-panelmenu-gap:0}
    .entry,.heading {display:flex;align-items:center;gap:10px;width:100%;padding:8px 12px;font-size:14px;color:#344558;border-radius:6px;min-height:37px}
    .entry:hover {background:#edf5f6}
    .entry.current {background:#006f80;color:white}
    .heading {justify-content:space-between;text-transform:uppercase;font-size:11px;color:#596a7b;font-weight:700;cursor:pointer}
    svg {width:18px;height:18px;flex:none}
    .avatar {display:grid;place-items:center;width:24px;height:24px;background:#cdf6f4;color:#075b65;border-radius:50%;flex:none}
  `]
})
export class GestorNavComponent {
  protected readonly dashboard=LucideLayoutDashboard;
  protected readonly arrow=LucideChevronDown;
  protected readonly reviews=inject(ReviewCount);
  protected readonly name=signal('Usuário');
  protected readonly version=typeof MEGA_VERSION==='string' ? 'v'+MEGA_VERSION : '';
  protected readonly groups:MenuItem[]=[
    this.group('Comercial',[link('Leads','/leads',LucideUserRound),link('Clientes','/clientes',LucideUsersRound),link('Orçamentos','/orcamentos',LucideClipboardList)]),
    this.group('Operacional',[link('Contratos','/contratos',LucideFileText),link('Estoque','/equipamentos',LucidePackage)]),
    this.group('Financeiro',[link('Visão geral','/financeiro',LucideBanknote),link('Contas a receber','/financeiro/contas-a-receber',LucideHandCoins),
      link('Contas a pagar','/financeiro/contas-a-pagar',LucideReceipt),link('Lançamentos','/financeiro/lancamentos',LucideList),
      link('Categorias','/financeiro/categorias',LucideTags),link('Conciliação','/recebimentos',LucideListChecks)]),
    this.group('Administração',[link('Usuários','/usuarios',LucideUsersRound),link('Configurações','/configuracoes',LucideSettings)])
  ];
  protected readonly shortcuts=this.groups.flatMap(g=>g.items ?? []);
  constructor(){
    void inject(AuthService).getSession().then(session=>{
      const user=session?.user;
      this.name.set(user?.user_metadata?.['full_name'] || user?.email || 'Usuário');
    }).catch(()=>{});
    this.reviews.refresh();
  }
  private group(label:string,items:MenuItem[]):MenuItem {
    const key='mega.nav.'+label;
    let expanded=true;
    try { expanded=localStorage.getItem(key)!=='false'; } catch {}
    return {label,items,expanded,command:({item})=>{
      try { localStorage.setItem(key,String(!item?.expanded)); } catch {}
    }};
  }
}
