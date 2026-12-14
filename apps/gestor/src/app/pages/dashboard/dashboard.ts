import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect,
  ElementRef, inject, signal, viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideAlarmClock, LucideCalendarClock, LucideCircleAlert, LucideClipboardList, LucideDynamicIcon,
  LucideFileSearch, LucidePhoneCall, LucideTruck, type LucideIcon,
} from '@lucide/angular';
import { ButtonModule } from 'primeng/button';
import { Message } from 'primeng/message';
import { ProgressBar } from 'primeng/progressbar';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { BarChart, LineChart, type BarSeriesOption, type LineSeriesOption } from 'echarts/charts';
import {
  GridComponent, LegendComponent, TooltipComponent,
  type GridComponentOption, type LegendComponentOption, type TooltipComponentOption,
} from 'echarts/components';
import { init, use, type ComposeOption } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import type { DashboardMonth, DashboardSummary } from '../../interfaces/dashboard-summary';
import { DashboardService } from '../../services/dashboard.service';
import { whatsappLink } from '../gestor-leads/lead-attention';
import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';

use([BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

type ChartOption = ComposeOption<BarSeriesOption | LineSeriesOption | GridComponentOption | LegendComponentOption | TooltipComponentOption>;
type Severity = 'danger' | 'warn' | 'info';

export interface DashboardAlert { label: string; detail: string; link: string; icon: LucideIcon; severity: Severity }

/** Itens que pedem ação hoje, do mais urgente ao menos urgente; vazios ficam de fora. */
export function buildAlerts(s: DashboardSummary, money: (cents: number) => string): DashboardAlert[] {
  const r = s.receivables, o = s.operations, v = s.sales;
  const endingToday = o.endingSoon.filter(c => c.endDate === s.today).length;
  const alerts: (DashboardAlert | false)[] = [
    r.overdueCount > 0 && { label: plural(r.overdueCount, 'parcela vencida', 'parcelas vencidas'), detail: money(r.overdueCents),
      link: '/financeiro/contas-a-receber', icon: LucideCircleAlert, severity: 'danger' },
    o.lateReturns > 0 && { label: plural(o.lateReturns, 'devolução atrasada', 'devoluções atrasadas'), detail: 'Contratos ativos após o fim',
      link: '/contratos/devolucoes-atrasadas', icon: LucideTruck, severity: 'danger' },
    r.reviewCount > 0 && { label: plural(r.reviewCount, 'parcela em revisão', 'parcelas em revisão'), detail: 'Conferir conciliação',
      link: '/financeiro/contas-a-receber', icon: LucideFileSearch, severity: 'warn' },
    v.followUps > 0 && { label: plural(v.followUps, 'atendimento para retornar', 'atendimentos para retornar'), detail: 'Retorno até hoje',
      link: '/atendimentos', icon: LucidePhoneCall, severity: 'warn' },
    o.endingSoon.length > 0 && { label: endingToday
        ? plural(endingToday, 'contrato termina hoje', 'contratos terminam hoje')
        : plural(o.endingSoon.length, 'contrato termina', 'contratos terminam'),
      detail: endingToday ? `${o.endingSoon.length} até domingo` : 'Até domingo',
      link: '/contratos', icon: LucideCalendarClock, severity: 'info' },
    v.sentQuotes > 0 && { label: plural(v.sentQuotes, 'orçamento aguardando', 'orçamentos aguardando'), detail: money(v.sentQuotesCents),
      link: '/orcamentos', icon: LucideClipboardList, severity: 'info' },
  ];
  return alerts.filter((a): a is DashboardAlert => a !== false);
}

/** Variação percentual entre dois valores; null quando não há base de comparação. */
export function percentChange(current: number, previous: number): number | null {
  return previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, LucideDynamicIcon, ButtonModule, Message, ProgressBar, Skeleton, Tag],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly service = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly plot = viewChild<ElementRef<HTMLDivElement>>('plot');
  private readonly monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  private readonly dayFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' });

  protected readonly money = formatCurrencyCents;
  protected readonly clock = LucideAlarmClock;
  protected readonly summary = signal<DashboardSummary | null>(null);
  protected readonly whatsapp = whatsappLink;
  private readonly weekdayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  /** Contratos da semana agrupados pelo dia em que encerram. */
  protected readonly endingDays = computed(() => {
    const days = new Map<string, DashboardSummary['operations']['endingSoon']>();
    for (const c of this.summary()?.operations.endingSoon ?? []) days.set(c.endDate, [...(days.get(c.endDate) ?? []), c]);
    return [...days].map(([date, items]) => ({ date, items }));
  });
  protected readonly loading = signal(true);
  protected readonly error = signal(false);

  protected readonly alerts = computed(() => {
    const s = this.summary();
    return s ? buildAlerts(s, this.money) : [];
  });
  private readonly current = computed(() => this.summary()?.months.find(m => m.key === this.summary()?.today.slice(0, 7)));
  private readonly previous = computed(() => {
    const s = this.summary(), cur = this.current();
    return s && cur ? s.months[s.months.indexOf(cur) - 1] : undefined;
  });
  protected readonly kpis = computed(() => {
    const s = this.summary(), cur = this.current(), prev = this.previous();
    if (!s) return [];
    const occupancy = s.operations.totalUnits ? Math.round((s.operations.rentedUnits / s.operations.totalUnits) * 100) : 0;
    return [
      { label: 'Recebido no mês', value: this.money(cur?.income ?? 0), change: percentChange(cur?.income ?? 0, prev?.income ?? 0),
        hint: prev ? `${this.money(prev.income)} em ${this.monthLabel(prev.key)}` : '' },
      { label: 'A receber em 30 dias', value: this.money(s.receivables.next30Cents), change: null,
        hint: `${this.money(s.receivables.openCents)} em aberto no total` },
      { label: 'Contratos ativos', value: String(s.operations.activeContracts), change: null,
        hint: `${s.sales.openLeads} atendimentos em andamento` },
      { label: 'Ocupação do estoque', value: occupancy + '%', change: null, occupancy,
        hint: `${s.operations.rentedUnits} de ${s.operations.totalUnits} unidades locadas` },
    ];
  });
  protected readonly hasMovement = computed(() => (this.summary()?.months ?? []).some(m => m.income || m.expense || m.expected));

  constructor() {
    afterNextRender(() => void this.load());
    effect(cleanup => {
      const el = this.plot()?.nativeElement;
      const s = this.summary();
      if (!el || !s) return;
      const chart = init(el, undefined, { renderer: 'svg' });
      chart.setOption(this.chartOption(s.months, s.today.slice(0, 7)));
      const resize = new ResizeObserver(() => chart.resize());
      resize.observe(el);
      cleanup(() => { resize.disconnect(); chart.dispose(); });
    });
  }

  protected monthLabel(key: string) {
    return this.monthFormat.format(new Date(key + '-01T00:00:00Z')).replace('.', '');
  }

  protected weekdayLabel(date: string, today: string) {
    const label = this.weekdayFormat.format(new Date(date + 'T00:00:00Z'));
    const diff = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
    return diff === 0 ? `Hoje · ${label}` : diff === 1 ? `Amanhã · ${label}` : label.charAt(0).toUpperCase() + label.slice(1);
  }

  protected dayLabel(date: string) {
    return this.dayFormat.format(new Date(date + 'T00:00:00Z')).replace('.', '');
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(false);
    try {
      const summary = await this.service.summary();
      if (!this.destroyRef.destroyed) this.summary.set(summary);
    } catch {
      if (!this.destroyRef.destroyed) this.error.set(true);
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  private chartOption(months: DashboardMonth[], currentKey: string): ChartOption {
    const reais = (cents: number) => cents / 100;
    const past = (m: DashboardMonth) => m.key <= currentKey;
    const style = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    const muted = token('--p-text-muted-color', '#64748b');
    const line = token('--p-content-border-color', '#e2e8f0');
    return {
      animation: false,
      color: ['#0f8a6c', '#c2410c', token('--p-primary-color', '#004aad')],
      textStyle: { fontFamily: 'Geist Variable, system-ui, sans-serif' },
      grid: { left: 8, right: 8, top: 40, bottom: 4, outerBoundsMode: 'same' },
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 12, textStyle: { color: muted } },
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'shadow' },
        valueFormatter: value => (value === null || value === undefined ? '—' : this.money(Math.round(Number(value) * 100))),
      },
      xAxis: {
        type: 'category', data: months.map(m => this.monthLabel(m.key)),
        axisTick: { show: false }, axisLine: { lineStyle: { color: line } }, axisLabel: { color: muted },
      },
      yAxis: {
        type: 'value', splitLine: { lineStyle: { color: line } },
        axisLabel: { color: muted, formatter: (v: number) => (v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR')} mil` : `R$ ${v}`) },
      },
      series: [
        { name: 'Entradas', type: 'bar', barMaxWidth: 22, itemStyle: { borderRadius: [4, 4, 0, 0] },
          data: months.map(m => (past(m) ? reais(m.income) : null)) },
        { name: 'Saídas', type: 'bar', barMaxWidth: 22, itemStyle: { borderRadius: [4, 4, 0, 0] },
          data: months.map(m => (past(m) ? reais(m.expense) : null)) },
        { name: 'Previsto a receber', type: 'line', symbolSize: 7, lineStyle: { type: 'dashed', width: 2 },
          data: months.map(m => (m.key >= currentKey ? reais(m.expected) : null)) },
      ],
    };
  }
}
