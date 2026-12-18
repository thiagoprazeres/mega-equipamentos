import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { EquipamentosTabs } from '../../components/equipamentos-tabs/equipamentos-tabs';
import { GestorApiService } from '../../services/gestor-api.service';

export interface AvailabilityItem {
  id: number; nome: string; category: string; tracking?: 'quantity' | 'unit'; total: number; maintenance: number;
  inUse: number; inUseContracts: number; late: number; lateContracts: number; available: number;
  missingPrice: boolean; missingAsset: boolean; suspectTotal: boolean;
}
export interface AvailabilityDay { date: string; today: string; suspectStock: number; items: AvailabilityItem[] }

/** O que precisa de atenção num equipamento, na ordem em que aparece. */
export function availabilityIssues(item: AvailabilityItem): string[] {
  const issues: string[] = [];
  if (item.suspectTotal) issues.push('Total a conferir');
  if (item.available < 0) issues.push('Faltam peças');
  if (item.late) issues.push('Atrasado sem baixa');
  if (item.missingPrice) issues.push('Sem preço');
  if (item.missingAsset) issues.push('Sem valor patrimonial');
  return issues;
}

type Filter = 'all' | 'issues' | 'available' | 'short';

@Component({
  selector: 'app-gestor-disponibilidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EquipamentosTabs, FormsModule, RouterLink, ButtonModule, InputNumber, Message, Select, Skeleton, TableModule, Tag],
  templateUrl: './gestor-disponibilidade.html',
  styleUrl: './gestor-disponibilidade.css',
})
export class GestorDisponibilidadePage implements OnInit {
  private readonly api = inject(GestorApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly issuesOf = availabilityIssues;

  protected readonly data = signal<AvailabilityDay | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly saved = signal('');
  protected readonly editing = signal<{ id: number; total: number; maintenance: number } | null>(null);
  protected readonly saving = signal(false);
  protected readonly query = signal('');
  protected readonly category = signal('');
  protected readonly filter = signal<Filter>('all');

  protected readonly filters: { label: string; value: Filter }[] = [
    { label: 'Todos', value: 'all' }, { label: 'Precisam de atenção', value: 'issues' },
    { label: 'Com disponível', value: 'available' }, { label: 'Sem disponível', value: 'short' },
  ];
  protected readonly categories = computed(() =>
    [{ label: 'Todas as categorias', value: '' }, ...[...new Set((this.data()?.items ?? []).map(i => i.category).filter(Boolean))]
      .map(c => ({ label: c, value: c }))]);
  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    return (this.data()?.items ?? []).filter(i =>
      (!q || i.nome.toLowerCase().includes(q)) && (!this.category() || i.category === this.category()) &&
      (this.filter() === 'all' || (this.filter() === 'issues' && availabilityIssues(i).length > 0)
        || (this.filter() === 'available' && i.available > 0) || (this.filter() === 'short' && i.available <= 0)));
  });
  protected readonly summary = computed(() => {
    const items = this.data()?.items ?? [];
    return {
      inUse: items.reduce((a, i) => a + i.inUse, 0),
      short: items.filter(i => i.available <= 0).length,
      suspect: items.filter(i => i.suspectTotal).length,
      lateContracts: new Set(items.flatMap(i => (i.late ? [i.id] : []))).size,
      noPrice: items.filter(i => i.missingPrice).length,
    };
  });
  protected readonly isToday = computed(() => { const d = this.data(); return !d || d.date === d.today; });

  ngOnInit() {
    this.route.queryParamMap.subscribe(p => void this.load(p.get('data') ?? ''));
  }

  protected changeDate(value: string) {
    const d = this.data();
    void this.router.navigate([], { queryParams: { data: value && value !== d?.today ? value : null } });
  }

  protected edit(item: AvailabilityItem) {
    this.saved.set('');
    this.editing.set({ id: item.id, total: item.total, maintenance: item.maintenance });
  }

  protected async save() {
    const e = this.editing();
    if (!e) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.api.request(`/equipments/${e.id}/stock`, {
        method: 'PATCH', body: { stockQuantity: e.total, maintenanceQuantity: e.maintenance },
      });
      const d = this.data();
      if (d) this.data.set({ ...d, items: d.items.map(i => i.id !== e.id ? i : {
        ...i, total: e.total, maintenance: e.maintenance, available: e.total - i.inUse - e.maintenance,
        suspectTotal: e.total >= d.suspectStock || e.total === 0 }) });
      this.saved.set('Quantidades salvas.');
      this.editing.set(null);
    } catch (err) {
      this.error.set(err instanceof Error && err.message ? err.message : 'Não foi possível salvar.');
    } finally {
      this.saving.set(false);
    }
  }

  private async load(date: string) {
    this.loading.set(true);
    this.error.set('');
    try {
      const q = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `?date=${date}` : '';
      this.data.set(await this.api.request<AvailabilityDay>(`/equipments/availability${q}`));
    } catch (err) {
      this.error.set(err instanceof Error && err.message ? err.message : 'Não foi possível carregar a disponibilidade.');
    } finally {
      this.loading.set(false);
    }
  }
}
