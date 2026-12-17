import type {
  RentalBillingPeriod,
  RentalContract,
  RentalContractStatus,
  RentalFinancialStatus,
  RentalOperationalCode,
} from '../../interfaces/rental-contract';
import type { RentalContractDateMode } from '../../services/rental-contract.service';
import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';
import { matchesSearchQuery } from '../../utils/search';

/** Rótulos, regras e filtros dos contratos, compartilhados pela lista, pela busca avançada e pelo detalhe. */

export const STATUS_LABELS: Record<RentalContractStatus, string> = {
  draft: 'Rascunho', active: 'Ativo', closed: 'Encerrado', returned: 'Devolvido', cancelled: 'Cancelado',
};
export const FINANCIAL_LABELS: Record<RentalFinancialStatus, string> = {
  pending: 'Pendente', paid: 'Pago', overdue: 'Atrasado', partial: 'Parcial', cancelled: 'Cancelado',
};
export const PERIOD_LABELS: Record<RentalBillingPeriod, string> = {
  daily: 'Diária', weekly: 'Semanal', fortnightly: 'Quinzenal', monthly: 'Mensal',
};
export const OPERATIONAL_LABELS: Record<RentalOperationalCode, string> = {
  CR: 'Contrato renovado', SR: 'Sem renovação', 'SR/C': 'Sem renovação/coletado',
};
export const DATE_MODE_LABELS: Record<RentalContractDateMode, string> = {
  overlap: 'Em andamento no período', start: 'Início no período', end: 'Fim no período',
};

export type TagSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';
export const STATUS_SEVERITY: Record<RentalContractStatus, TagSeverity> = {
  draft: 'secondary', active: 'info', closed: 'success', returned: 'success', cancelled: 'contrast',
};

export function options<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

/** Data de hoje (AAAA-MM-DD) no fuso da empresa. */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Recife' }).format(now);
}

export function addDaysIso(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const [y, m, d] = value.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : value;
}

export function durationLabel(c: Pick<RentalContract, 'billingPeriod' | 'rentalPeriodCount'>): string {
  const n = Number.isFinite(Number(c.rentalPeriodCount)) ? Math.max(1, Math.trunc(Number(c.rentalPeriodCount))) : 1;
  const units: Record<RentalBillingPeriod, [string, string]> = {
    daily: ['diária', 'diárias'], weekly: ['semana', 'semanas'],
    fortnightly: ['quinzena', 'quinzenas'], monthly: ['mês', 'meses'],
  };
  const [one, many] = units[c.billingPeriod] ?? units.daily;
  return `${n} ${n === 1 ? one : many}`;
}

export function categories(c: RentalContract): string[] {
  const names = c.items.map((i) => i.equipmentCategoryName || i.equipmentCategoryCode || '').filter(Boolean);
  return names.length ? [...new Set(names)] : ['Sem categoria'];
}

export function itemsLabel(c: RentalContract): string {
  return c.items.map((i) => `${i.quantity}× ${i.equipmentName}`).join(', ');
}

export function effectiveFinancial(c: RentalContract, today = todayIso()): RentalFinancialStatus {
  return c.financialStatus === 'pending' && !!c.dueDate && c.dueDate < today ? 'overdue' : c.financialStatus;
}

/** Contrato ativo que passou da data de fim sem baixa de devolução ou renovação. */
export function isLate(c: RentalContract, today = todayIso()): boolean {
  return c.status === 'active' && !!c.endDate && c.endDate < today;
}

/** Contrato ativo que termina de hoje até daqui a `days` dias. */
export function endsWithin(c: RentalContract, days: number, today = todayIso()): boolean {
  return c.status === 'active' && !!c.endDate && c.endDate >= today && c.endDate <= addDaysIso(today, days);
}

/** Visões rápidas da lista principal. */
export type ContractView = 'active' | 'ending' | 'late' | 'draft' | 'all';
export const VIEW_LABELS: Record<ContractView, string> = {
  active: 'Ativos', ending: 'Terminam em 7 dias', late: 'Atrasados', draft: 'Rascunhos', all: 'Todos',
};

export function inView(c: RentalContract, view: ContractView, today = todayIso()): boolean {
  switch (view) {
    case 'active': return c.status === 'active';
    case 'ending': return endsWithin(c, 7, today);
    case 'late': return isLate(c, today);
    case 'draft': return c.status === 'draft';
    default: return true;
  }
}

/** Texto em que a busca simples procura. */
export function searchFields(c: RentalContract): Array<string | number | undefined> {
  return [
    c.contractNumber, c.previousContractNumber, c.customerName, c.customerDocument, c.customerPhone,
    c.customerEmail, c.sellerName, c.deliveryAddress, c.worksiteAddress, c.customerCity,
    ...c.items.flatMap((i) => [i.equipmentName, i.equipmentCode, i.equipmentCategoryName]),
  ];
}

export function matchesQuery(c: RentalContract, query: string): boolean {
  return matchesSearchQuery(query, searchFields(c));
}

/** Filtros da busca avançada. Listas vazias não filtram. */
export interface ContractFilters {
  text: string;
  customer: string;
  number: string;
  equipment: string;
  status: RentalContractStatus[];
  financial: RentalFinancialStatus[];
  period: RentalBillingPeriod[];
  operational: RentalOperationalCode[];
  category: string[];
  dateMode: RentalContractDateMode;
  dateFrom: string;
  dateTo: string;
  minCents: number | null;
  maxCents: number | null;
  onlyLate: boolean;
}

export function emptyFilters(): ContractFilters {
  return {
    text: '', customer: '', number: '', equipment: '', status: [], financial: [], period: [], operational: [],
    category: [], dateMode: 'overlap', dateFrom: '', dateTo: '', minCents: null, maxCents: null, onlyLate: false,
  };
}

export function inDateRange(c: RentalContract, f: Pick<ContractFilters, 'dateMode' | 'dateFrom' | 'dateTo'>): boolean {
  if (!f.dateFrom && !f.dateTo) return true;
  const start = c.startDate;
  const end = c.endDate || c.startDate;
  const within = (v: string) => (!f.dateFrom || v >= f.dateFrom) && (!f.dateTo || v <= f.dateTo);
  if (f.dateMode === 'start') return within(start);
  if (f.dateMode === 'end') return within(end);
  return (!f.dateFrom || end >= f.dateFrom) && (!f.dateTo || start <= f.dateTo);
}

export function matchesFilters(c: RentalContract, f: ContractFilters, today = todayIso()): boolean {
  const has = <T>(list: T[], value: T) => !list.length || list.includes(value);
  return matchesSearchQuery(f.text, searchFields(c))
    && matchesSearchQuery(f.customer, [c.customerName, c.customerDocument, c.customerPhone, c.customerEmail])
    && matchesSearchQuery(f.number, [c.contractNumber, c.previousContractNumber])
    && matchesSearchQuery(f.equipment, c.items.flatMap((i) => [i.equipmentName, i.equipmentCode]))
    && has(f.status, c.status)
    && has(f.financial, effectiveFinancial(c, today))
    && has(f.period, c.billingPeriod)
    && has(f.operational, c.operationalCode)
    && (!f.category.length || categories(c).some((name) => f.category.includes(name)))
    && inDateRange(c, f)
    && (f.minCents == null || c.totalCents >= f.minCents)
    && (f.maxCents == null || c.totalCents <= f.maxCents)
    && (!f.onlyLate || isLate(c, today));
}

/** Quantos filtros estão em uso, para o resumo da busca. */
export function activeFilterCount(f: ContractFilters): number {
  const e = emptyFilters();
  return (Object.keys(e) as (keyof ContractFilters)[])
    .filter((k) => k !== 'dateMode' && JSON.stringify(f[k]) !== JSON.stringify(e[k])).length;
}

/** Converte os filtros para query params (só o que difere do padrão) e de volta. */
export function filtersToParams(f: ContractFilters): Record<string, string> {
  const e = emptyFilters();
  const out: Record<string, string> = {};
  for (const k of Object.keys(e) as (keyof ContractFilters)[]) {
    const v = f[k];
    if (JSON.stringify(v) === JSON.stringify(e[k])) continue;
    out[k] = Array.isArray(v) ? v.join(',') : String(v);
  }
  return out;
}

export function filtersFromParams(get: (key: string) => string | null): ContractFilters {
  const f = emptyFilters();
  const list = <T extends string>(key: string, allowed: readonly T[]) =>
    (get(key) ?? '').split(',').filter((v): v is T => (allowed as readonly string[]).includes(v));
  const cents = (key: string) => {
    const v = get(key);
    return v != null && /^\d+$/.test(v) ? Number(v) : null;
  };
  const date = (key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(get(key) ?? '') ? get(key)! : '');
  const mode = get('dateMode');
  return {
    ...f,
    text: get('text') ?? '', customer: get('customer') ?? '', number: get('number') ?? '', equipment: get('equipment') ?? '',
    status: list('status', Object.keys(STATUS_LABELS) as RentalContractStatus[]),
    financial: list('financial', Object.keys(FINANCIAL_LABELS) as RentalFinancialStatus[]),
    period: list('period', Object.keys(PERIOD_LABELS) as RentalBillingPeriod[]),
    operational: list('operational', Object.keys(OPERATIONAL_LABELS) as RentalOperationalCode[]),
    category: (get('category') ?? '').split(',').filter(Boolean),
    dateMode: mode === 'start' || mode === 'end' ? mode : 'overlap',
    dateFrom: date('dateFrom'), dateTo: date('dateTo'),
    minCents: cents('minCents'), maxCents: cents('maxCents'),
    onlyLate: get('onlyLate') === 'true',
  };
}

/** Número do contrato como número, para ordenar "2.640" depois de "999". */
export function numberSortValue(value: string): number {
  const plain = Number(value.replace(/\./g, ''));
  if (/^\d{1,3}(\.\d{3})*$/.test(value) && Number.isFinite(plain)) return plain;
  const mega = value.match(/^MEGA-\d{4}-(\d+)$/);
  return mega ? Number(mega[1]) : 0;
}

export function toCsv(contracts: RentalContract[], today = todayIso()): string {
  const header = ['Nº do contrato', 'Cliente', 'Documento', 'Itens', 'Categorias', 'Período', 'Início', 'Fim',
    'Valor', 'Pagamento', 'Situação financeira', 'Status', 'Código operacional'];
  const rows = contracts.map((c) => [
    c.contractNumber, c.customerName, c.customerDocument ?? '', itemsLabel(c), categories(c).join(', '),
    durationLabel(c), formatDate(c.startDate), formatDate(c.endDate), formatCurrencyCents(c.totalCents),
    formatDate(c.paymentDate), FINANCIAL_LABELS[effectiveFinancial(c, today)], STATUS_LABELS[c.status], c.operationalCode,
  ]);
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [header, ...rows].map((row) => row.map(cell).join(';')).join('\n');
}

export function downloadCsv(contracts: RentalContract[], name: string) {
  const blob = new Blob([`\uFEFF${toCsv(contracts)}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
