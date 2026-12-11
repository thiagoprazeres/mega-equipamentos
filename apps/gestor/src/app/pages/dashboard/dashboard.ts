import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect,
  ElementRef, inject, signal, viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowDownLeft, LucideArrowUpRight, LucideBanknote, LucideDynamicIcon,
} from '@lucide/angular';
import { BarChart, type BarSeriesOption } from 'echarts/charts';
import {
  GridComponent, LegendComponent, TooltipComponent,
  type GridComponentOption, type LegendComponentOption, type TooltipComponentOption,
} from 'echarts/components';
import { init, use, type ComposeOption } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import type { FinancialEntry } from '../../interfaces/financial-entry';
import { FinancialTransactionService } from '../../services/financial-transaction.service';
import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';

use([BarChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

type ChartOption = ComposeOption<BarSeriesOption | GridComponentOption | LegendComponentOption | TooltipComponentOption>;

export function summarizeMonths(entries: FinancialEntry[], monthKeys: string[]) {
  const totals = new Map(monthKeys.map(key => [key, { key, income: 0, expense: 0 }]));
  for (const entry of entries) {
    if (entry.status !== 'confirmed') continue;
    const month = totals.get(entry.movementDate.slice(0, 7));
    if (month) month[entry.type] += entry.amountCents;
  }
  return [...totals.values()];
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, LucideDynamicIcon],
  templateUrl: './dashboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly financial = inject(FinancialTransactionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly plot = viewChild<ElementRef<HTMLDivElement>>('plot');
  private readonly entries = signal<FinancialEntry[]>([]);
  private readonly today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Recife' }).format();
  private readonly monthKeys = Array.from({ length: 6 }, (_, i) => {
    const [year, month] = this.today.split('-').map(Number);
    return new Date(Date.UTC(year, month - 6 + i, 1)).toISOString().slice(0, 7);
  });
  private readonly monthFormat = new Intl.DateTimeFormat('pt-BR', {
    month: 'short', year: '2-digit', timeZone: 'UTC',
  });
  protected readonly money = formatCurrencyCents;
  protected readonly monthLabel = (key: string) => this.monthFormat.format(new Date(key + '-01T00:00:00Z'));
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly months = computed(() => summarizeMonths(this.entries(), this.monthKeys));
  protected readonly cards = computed(() => {
    const { income, expense, key } = this.months()[5];
    return [
      { label: 'Recebido', value: income, icon: LucideArrowDownLeft, color: 'text-emerald-700' },
      { label: 'Despesas pagas', value: expense, icon: LucideArrowUpRight, color: 'text-rose-700' },
      { label: 'Saldo do mês', value: income - expense, icon: LucideBanknote, color: 'text-primary' },
    ].map(card => ({ ...card, period: this.monthLabel(key) }));
  });

  constructor() {
    afterNextRender(() => void this.load());
    effect(cleanup => {
      const el = this.plot()?.nativeElement;
      if (!el) return;
      const chart = init(el, undefined, { renderer: 'svg' });
      const months = this.months();
      const option: ChartOption = {
        animation: false,
        color: ['#087f68', '#b54556'],
        grid: { left: 12, right: 12, top: 34, bottom: 12, outerBoundsMode: 'same' },
        legend: { top: 0 },
        tooltip: { trigger: 'axis', valueFormatter: value => this.money(Math.round(Number(value) * 100)) },
        xAxis: { type: 'category', data: months.map(month => this.monthLabel(month.key)) },
        yAxis: { type: 'value', axisLabel: { formatter: value => 'R$ ' + Number(value).toLocaleString('pt-BR') } },
        series: [
          { name: 'Entradas', type: 'bar', data: months.map(month => month.income / 100) },
          { name: 'Saídas', type: 'bar', data: months.map(month => month.expense / 100) },
        ],
      };
      chart.setOption(option);
      const resize = new ResizeObserver(() => chart.resize());
      resize.observe(el);
      cleanup(() => {
        resize.disconnect();
        chart.dispose();
      });
    });
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(false);
    try {
      const entries = await this.financial.listEntries({
        status: 'confirmed', dateFrom: this.monthKeys[0] + '-01', dateTo: this.today,
      });
      if (!this.destroyRef.destroyed) this.entries.set(entries);
    } catch {
      if (!this.destroyRef.destroyed) this.error.set(true);
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }
}
