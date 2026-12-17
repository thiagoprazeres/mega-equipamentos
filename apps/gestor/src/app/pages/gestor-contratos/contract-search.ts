import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { MultiSelect } from 'primeng/multiselect';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';

import type { RentalContract } from '../../interfaces/rental-contract';
import { RentalContractService } from '../../services/rental-contract.service';
import { ContractTable } from './contract-table';
import {
  DATE_MODE_LABELS, FINANCIAL_LABELS, OPERATIONAL_LABELS, PERIOD_LABELS, STATUS_LABELS, activeFilterCount, categories,
  downloadCsv, emptyFilters, filtersFromParams, filtersToParams, matchesFilters, options, todayIso, type ContractFilters,
} from './contract-view';

/** Busca avançada de contratos: todos os filtros, refletidos na URL para compartilhar a consulta. */
@Component({
  selector: 'app-contract-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, RouterLink, ButtonModule, InputNumber, InputText, Message, MultiSelect, Select,
    ToggleSwitch, ContractTable],
  templateUrl: './contract-search.html',
  styleUrl: './contract-search.css',
})
export class ContractSearchPage implements OnInit {
  private readonly service = inject(RentalContractService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly contracts = signal<RentalContract[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly filters = signal<ContractFilters>(emptyFilters());

  protected readonly statusOptions = options(STATUS_LABELS);
  protected readonly financialOptions = options(FINANCIAL_LABELS);
  protected readonly periodOptions = options(PERIOD_LABELS);
  protected readonly operationalOptions = options(OPERATIONAL_LABELS);
  protected readonly dateModeOptions = options(DATE_MODE_LABELS);
  protected readonly categoryOptions = computed(() =>
    [...new Set(this.contracts().flatMap(categories))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map((value) => ({ value, label: value })));

  private readonly today = todayIso();
  protected readonly results = computed(() => {
    const f = this.filters();
    return this.contracts().filter((c) => matchesFilters(c, f, this.today));
  });
  protected readonly totalCents = computed(() => this.results().reduce((sum, c) => sum + c.totalCents, 0));
  protected readonly filterCount = computed(() => activeFilterCount(this.filters()));

  ngOnInit() {
    const params = this.route.snapshot.queryParamMap;
    this.filters.set(filtersFromParams((key) => params.get(key)));
    void this.load();
  }

  protected set<K extends keyof ContractFilters>(key: K, value: ContractFilters[K]) {
    this.filters.update((f) => ({ ...f, [key]: value }));
    this.syncUrl();
  }

  /** O campo de valor trabalha em reais; os filtros guardam centavos. */
  protected setMoney(key: 'minCents' | 'maxCents', value: number | null) {
    this.set(key, value == null ? null : Math.round(value * 100));
  }

  protected money(cents: number | null): number | null {
    return cents == null ? null : cents / 100;
  }

  protected clear() {
    this.filters.set(emptyFilters());
    this.syncUrl();
  }

  protected replace(updated: RentalContract) {
    this.contracts.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
  }

  protected exportCsv() {
    downloadCsv(this.results(), `contratos-busca-${this.today}.csv`);
  }

  private syncUrl() {
    void this.router.navigate([], { replaceUrl: true, queryParams: filtersToParams(this.filters()) });
  }

  private async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.contracts.set(await this.service.listContracts());
    } catch (e) {
      console.error('contracts search load failed', e);
      this.error.set('Não foi possível carregar os contratos.');
    } finally {
      this.loading.set(false);
    }
  }
}
