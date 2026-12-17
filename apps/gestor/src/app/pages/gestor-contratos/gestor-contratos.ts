import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';

import type { RentalContract } from '../../interfaces/rental-contract';
import { RentalContractService } from '../../services/rental-contract.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { ContractTable } from './contract-table';
import { VIEW_LABELS, downloadCsv, inView, matchesQuery, todayIso, type ContractView } from './contract-view';

const VIEWS = Object.keys(VIEW_LABELS) as ContractView[];

/** Lista principal: visões rápidas e busca simples. Filtros detalhados ficam na Busca avançada. */
@Component({
  selector: 'app-gestor-contratos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, InputText, Message, SelectButton, ContractTable],
  templateUrl: './gestor-contratos.html',
  styleUrl: './gestor-contratos.css',
})
export class GestorContratosPage implements OnInit {
  private readonly service = inject(RentalContractService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly access = inject(StaffAccessService);

  protected readonly contracts = signal<RentalContract[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly view = signal<ContractView>('active');
  protected readonly query = signal('');

  private readonly today = todayIso();
  protected readonly counts = computed(() => {
    const all = this.contracts();
    return Object.fromEntries(VIEWS.map((v) => [v, all.filter((c) => inView(c, v, this.today)).length])) as Record<ContractView, number>;
  });
  protected readonly viewOptions = computed(() =>
    VIEWS.map((value) => ({ value, label: `${VIEW_LABELS[value]} (${this.counts()[value]})` })));
  protected readonly visible = computed(() => {
    const view = this.view();
    const query = this.query();
    return this.contracts().filter((c) => inView(c, view, this.today) && matchesQuery(c, query));
  });

  ngOnInit() {
    const params = this.route.snapshot.queryParamMap;
    const view = params.get('visao') as ContractView | null;
    if (view && VIEWS.includes(view)) this.view.set(view);
    this.query.set(params.get('q') ?? '');
    void this.load();
  }

  protected setView(view: ContractView) {
    this.view.set(view);
    this.syncUrl();
  }

  protected setQuery(query: string) {
    this.query.set(query);
    this.syncUrl();
  }

  protected replace(updated: RentalContract) {
    this.contracts.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
  }

  protected exportCsv() {
    downloadCsv(this.visible(), `contratos-${this.today}.csv`);
  }

  private syncUrl() {
    void this.router.navigate([], {
      replaceUrl: true,
      queryParams: { visao: this.view() === 'active' ? null : this.view(), q: this.query() || null },
    });
  }

  private async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.contracts.set(await this.service.listContracts());
    } catch (e) {
      console.error('contracts load failed', e);
      this.error.set('Não foi possível carregar os contratos.');
    } finally {
      this.loading.set(false);
    }
  }
}
