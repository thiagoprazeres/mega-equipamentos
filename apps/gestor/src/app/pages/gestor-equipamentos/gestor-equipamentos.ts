import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';

import type { CatalogStatus, Equipamento } from '../../../../../../packages/catalogo/equipamento';
import type { EquipamentoCategoria } from '../../../../../../packages/catalogo/equipamento-categoria';
import {
  formatCurrencyCents,
  hasAnyRentalPrice,
  RENTAL_PRICE_FIELDS,
} from '../../../../../../packages/catalogo/prices';
import { EquipamentosTabs } from '../../components/equipamentos-tabs/equipamentos-tabs';
import { CatalogService } from '../../services/catalog.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { matchesSearchQuery } from '../../utils/search';

const CATALOG_LOAD_TIMEOUT_MS = 4500;
type StatusFilter = CatalogStatus | 'all';

/** Linha da tabela: o equipamento e os valores usados para ordenar cada coluna. */
export interface EquipmentRow {
  id: number;
  equipment: Equipamento;
  code: string;
  name: string;
  category: string;
  priceLabel: string;
  priceCents: number;
  assetValueCents: number;
  totalInvestedCents: number;
  stock: number;
  archived: boolean;
  createdAt: number;
}

export function equipmentRow(equipment: Equipamento): EquipmentRow {
  const precos = equipment.precos;
  const firstPrice = hasAnyRentalPrice(precos)
    ? RENTAL_PRICE_FIELDS.find(({ key }) => (precos?.[key] ?? 0) > 0)
    : undefined;
  const createdAt = equipment.createdAt ? Date.parse(equipment.createdAt) : Number.NaN;

  return {
    id: equipment.id,
    equipment,
    code: equipment.codigoInterno || '',
    name: equipment.nome,
    category: `${equipment.equipamentoCategoria.codigo} - ${equipment.equipamentoCategoria.nome}`,
    priceLabel: firstPrice
      ? `${firstPrice.label}: ${formatCurrencyCents(precos?.[firstPrice.key] ?? 0)}`
      : 'Sob consulta',
    priceCents: precos?.monthlyPriceCents || precos?.dailyPriceCents || 0,
    assetValueCents: equipment.assetValueCents ?? 0,
    totalInvestedCents: equipment.totalInvestedCents ?? 0,
    stock: equipment.stockQuantity ?? 0,
    archived: equipment.status === 'archived',
    createdAt: Number.isFinite(createdAt) ? createdAt + equipment.id / 1_000_000 : equipment.id,
  };
}

/** Filtra por situação, categoria e busca livre; os mais novos primeiro. */
export function filterEquipments(
  equipments: Equipamento[],
  filter: { status: StatusFilter; category: string; query: string },
): EquipmentRow[] {
  return equipments
    .filter((equipment) =>
      (filter.status === 'all' || (equipment.status ?? 'active') === filter.status)
      && (!filter.category || equipment.equipamentoCategoria.slug === filter.category)
      && matchesSearchQuery(filter.query, [
        equipment.id,
        equipment.codigoInterno,
        equipment.codigo,
        equipment.equipamentoCategoria.codigo,
        equipment.equipamentoCategoria.nome,
        equipment.nome,
        equipment.nomeTecnico,
        equipment.slug,
        equipment.stockQuantity,
      ]))
    .map(equipmentRow)
    .sort((left, right) => right.createdAt - left.createdAt);
}

@Component({
  selector: 'app-gestor-equipamentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, Dialog, Message, Select, SelectButton, Skeleton, TableModule, Tag,
    Tooltip, EquipamentosTabs],
  templateUrl: './gestor-equipamentos.html',
  styleUrl: './gestor-equipamentos.css',
})
export class GestorEquipamentosPage implements OnInit {
  private readonly catalogService = inject(CatalogService);
  protected readonly access = inject(StaffAccessService);
  protected readonly formatCurrency = formatCurrencyCents;

  protected readonly categories = signal<EquipamentoCategoria[]>([]);
  protected readonly equipments = signal<Equipamento[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly query = signal('');
  protected readonly category = signal('');
  protected readonly status = signal<StatusFilter>('active');
  protected readonly archiving = signal<EquipmentRow | null>(null);
  protected readonly busyId = signal<number | null>(null);

  protected readonly categoryOptions = computed(() => [
    { value: '', label: 'Todas as categorias' },
    ...this.categories().map((category) => ({ value: category.slug, label: `${category.codigo} - ${category.nome}` })),
  ]);
  protected readonly statusOptions = computed(() => {
    const all = this.equipments();
    const archived = all.filter((equipment) => equipment.status === 'archived').length;
    return [
      { value: 'active', label: `Ativos (${all.length - archived})` },
      { value: 'archived', label: `Arquivados (${archived})` },
      { value: 'all', label: `Todos (${all.length})` },
    ];
  });
  protected readonly rows = computed(() => filterEquipments(this.equipments(), {
    status: this.status(), category: this.category(), query: this.query(),
  }));

  ngOnInit() {
    if (typeof window !== 'undefined') void this.load();
  }

  protected setStatus(status: StatusFilter | null) {
    if (status) this.status.set(status);
  }

  protected async archive() {
    const row = this.archiving();
    if (!row) return;
    await this.run(row, () => this.catalogService.archiveEquipment(row.id), `${row.name} arquivado.`);
    this.archiving.set(null);
  }

  protected async restore(row: EquipmentRow) {
    await this.run(row, () => this.catalogService.restoreEquipment(row.id), `${row.name} restaurado.`);
  }

  private async run(row: EquipmentRow, action: () => Promise<unknown>, done: string) {
    this.busyId.set(row.id);
    this.error.set('');
    this.notice.set('');
    try {
      await action();
      this.notice.set(done);
      await this.load();
    } catch (err) {
      this.error.set(err instanceof Error && err.message ? err.message : 'Não foi possível atualizar o equipamento.');
    } finally {
      this.busyId.set(null);
    }
  }

  private async load() {
    try {
      const [categories, equipments] = await withTimeout(Promise.all([
        this.catalogService.listCategories({ includeArchived: true }),
        this.catalogService.listEquipments({ includeArchived: true }),
      ]), CATALOG_LOAD_TIMEOUT_MS);
      if (!equipments.length) throw new Error('EMPTY_CATALOG');
      this.categories.set([...categories].sort(compareCategoryByCode));
      this.equipments.set(equipments);
    } catch (err) {
      console.error('catalog manager load failed', err);
      this.categories.set([...this.catalogService.getLocalCategories({ includeArchived: true })].sort(compareCategoryByCode));
      this.equipments.set(this.catalogService.getLocalEquipments({ includeArchived: true }));
      this.error.set('O Supabase demorou para responder. Mostrando o catálogo local.');
    } finally {
      this.loading.set(false);
    }
  }
}

function compareCategoryByCode(left: EquipamentoCategoria, right: EquipamentoCategoria): number {
  return (left.codigo || left.nome).localeCompare(right.codigo || right.nome, 'pt-BR', {
    numeric: true,
    sensitivity: 'base',
  });
}

function withTimeout<Result>(promise: Promise<Result>, timeoutMs: number): Promise<Result> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error('CATALOG_LOAD_TIMEOUT')), timeoutMs);
    promise.then(
      (result) => { clearTimeout(timeoutId); resolve(result); },
      (error) => { clearTimeout(timeoutId); reject(error); },
    );
  });
}
