import { Injectable, inject } from '@angular/core';

import { equipamentosCategoriasData } from '../data/equipamentos-categorias-data';
import { equipamentosData } from '../data/equipamentos-data';
import type {
  CatalogStatus,
  Equipamento,
  EquipamentoPreco,
} from '../../../../../packages/catalogo/equipamento';
import type { EquipamentoCategoria } from '../../../../../packages/catalogo/equipamento-categoria';
import { emptyEquipmentPrices } from '../../../../../packages/catalogo/prices';
import { SupabaseConfigService } from './supabase-config.service';


interface CategoryRow {
  id: number;
  category_code?: string | null;
  nome: string;
  slug: string;
  name: string;
  icone: string;
  avatar: string;
  avatar_hero: string | null;
  avatar_card: string | null;
  video: string | null;
  objetivo: string;
  status: CatalogStatus;
  sort_order: number;
}

interface EquipmentRow {
  id: number;
  category_id: number;
  nome: string;
  technical_name?: string | null;
  slug: string;
  avatar: string | null;
  video: string | null;
  descricao: string;
  aplicacao: string;
  tipo_de_servico: string;
  periodo_de_locacao: string;
  diferenciais: string;
  equipment_code?: string | null;
  asset_value_cents?: number | null;
  total_invested_cents?: number | null;
  notes?: string | null;
  stock_quantity?: number | null;
  status: CatalogStatus;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

interface EquipmentPriceRow {
  equipment_id: number;
  daily_price_cents: number;
  weekly_price_cents: number;
  fortnightly_price_cents: number;
  monthly_price_cents: number;
  currency: 'BRL';
}

export interface CatalogListOptions {
  categorySlug?: string;
  search?: string;
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly supabaseConfig = inject(SupabaseConfigService);

  getLocalCategories() {
    return fallbackCategories();
  }

  getLocalEquipments(options: CatalogListOptions = {}) {
    return fallbackEquipments(options);
  }

  async listCategories() {
    try {
      const rows = await this.fetchPublicRows<CategoryRow>('categories', {
        select: '*',
        status: 'eq.active',
        order: 'sort_order.asc,nome.asc',
      });

      if (rows) return rows.map(mapCategoryRow);
    } catch (error) {
      console.warn('catalog categories fallback', error);
    }

    return fallbackCategories();
  }

  async listEquipments(options: CatalogListOptions = {}) {
    const categories = await this.listCategories();
    const categoryById = new Map(categories.map((category) => [category.id, category]));
    const selectedCategory = options.categorySlug
      ? categories.find((category) => category.slug === options.categorySlug)
      : null;

    if (options.categorySlug && !selectedCategory) return [];

    try {
      const params: Record<string, string> = {
        select: '*',
        status: 'eq.active',
        order: 'category_id.asc,sort_order.asc,nome.asc',
      };
      if (selectedCategory) params['category_id'] = `eq.${selectedCategory.id}`;
      if (options.search?.trim()) params['nome'] = `ilike.*${options.search.trim()}*`;

      const rows = await this.fetchPublicRows<EquipmentRow>('equipments', params);
      if (rows) {
        const prices = await this.getPricesByEquipmentId(rows.map((row) => row.id));
        return rows
          .map((row) => mapEquipmentRow(row, categoryById.get(row.category_id), prices.get(row.id)))
          .filter((item): item is Equipamento => item !== null);
      }
    } catch (error) {
      console.warn('catalog equipments fallback', error);
    }

    return fallbackEquipments(options);
  }

  async getCategoryBySlug(slug: string) {
    const categories = await this.listCategories();
    return categories.find((category) => category.slug === slug);
  }

  async getEquipmentBySlug(slug: string, categorySlug?: string) {
    const equipments = await this.listEquipments({ categorySlug });
    return equipments.find((equipment) => equipment.slug === slug);
  }

  private async getPricesByEquipmentId(equipmentIds: number[]) {
    const prices = new Map<number, EquipamentoPreco>();
    if (!equipmentIds.length) return prices;

    try {
      const rows = await this.fetchPublicRows<EquipmentPriceRow>('equipment_prices', {
        select: '*',
        equipment_id: `in.(${equipmentIds.join(',')})`,
      });
      for (const row of rows ?? []) prices.set(row.equipment_id, mapPriceRow(row));
    } catch (error) {
      console.warn('catalog prices unavailable', error);
    }

    return prices;
  }

  private async fetchPublicRows<Row>(
    table: 'categories' | 'equipments' | 'equipment_prices',
    params: Record<string, string>
  ): Promise<Row[] | null> {
    const config = await this.supabaseConfig.getConfig();

    if (!config) {
      return null;
    }

    const url = new URL(`/rest/v1/${table}`, config.supabaseUrl);

    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          apikey: config.supabaseAnonKey,
          Authorization: `Bearer ${config.supabaseAnonKey}`,
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Supabase REST ${table} respondeu ${response.status}.`);
      }

      return (await response.json()) as Row[];
    } finally {
      clearTimeout(timeout);
    }
  }
}

function mapCategoryRow(row: CategoryRow): EquipamentoCategoria {
  return {
    id: row.id,
    codigo: row.category_code || String(row.id),
    nome: row.nome,
    slug: row.slug,
    name: row.name,
    icone: row.icone,
    avatar: row.avatar,
    avatarHero: row.avatar_hero ?? undefined,
    avatarCard: row.avatar_card ?? undefined,
    video: row.video ?? undefined,
    objetivo: row.objetivo,
    status: row.status,
    sortOrder: row.sort_order,
  };
}

function mapEquipmentRow(
  row: EquipmentRow,
  category?: EquipamentoCategoria,
  prices?: EquipamentoPreco
): Equipamento | null {
  if (!category) {
    return null;
  }

  return {
    id: row.id,
    nome: row.nome,
    nomeTecnico: row.technical_name ?? '',
    slug: row.slug,
    avatar: row.avatar ?? undefined,
    video: row.video ?? undefined,
    descricao: row.descricao,
    aplicacao: row.aplicacao,
    tipoDeServico: row.tipo_de_servico,
    periodoDeLocacao: row.periodo_de_locacao,
    diferenciais: row.diferenciais,
    equipamentoCategoria: category,
    precos: prices ?? emptyEquipmentPrices(),
    codigo: row.equipment_code ?? '',
    codigoInterno: formatInternalCode(category.codigo, row.equipment_code ?? ''),
    assetValueCents: normalizeCents(row.asset_value_cents),
    totalInvestedCents: normalizeCents(row.total_invested_cents),
    notes: row.notes ?? '',
    stockQuantity: normalizeStockQuantity(row.stock_quantity),
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPriceRow(row: EquipmentPriceRow): EquipamentoPreco {
  return {
    dailyPriceCents: row.daily_price_cents,
    weeklyPriceCents: row.weekly_price_cents,
    fortnightlyPriceCents: row.fortnightly_price_cents,
    monthlyPriceCents: row.monthly_price_cents,
    currency: row.currency,
  };
}

function fallbackCategories(): EquipamentoCategoria[] {
  return equipamentosCategoriasData
    .map((category, index) => ({
      ...category,
      status: category.status ?? 'active',
      codigo: category.codigo || String(category.id),
      sortOrder: category.sortOrder ?? index + 1,
    }))
    .filter((category) => category.status === 'active');
}

function fallbackEquipments(options: CatalogListOptions): Equipamento[] {
  const search = normalizeSearch(options.search);

  return equipamentosData
    .map((equipment, index) => ({
      ...equipment,
      nomeTecnico: equipment.nomeTecnico ?? '',
      precos: equipment.precos ?? emptyEquipmentPrices(),
      codigo: equipment.codigo ?? '',
      codigoInterno: equipment.codigoInterno || formatInternalCode(
        equipment.equipamentoCategoria.codigo,
        equipment.codigo ?? ''
      ),
      assetValueCents: normalizeCents(equipment.assetValueCents),
      totalInvestedCents: normalizeCents(equipment.totalInvestedCents),
      notes: equipment.notes ?? '',
      stockQuantity: normalizeStockQuantity(equipment.stockQuantity),
      status: equipment.status ?? 'active',
      sortOrder: equipment.sortOrder ?? index + 1,
    }))
    .filter((equipment) => equipment.status === 'active')
    .filter((equipment) => !options.categorySlug || equipment.equipamentoCategoria.slug === options.categorySlug)
    .filter((equipment) => !search || normalizeSearch(equipment.nome).includes(search));
}

function normalizeSearch(value?: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeStockQuantity(value?: number | null): number {
  const quantity = Number(value);
  return Number.isFinite(quantity) ? Math.max(0, Math.trunc(quantity)) : 0;
}

function normalizeCents(value?: number | null): number {
  const cents = Number(value);
  return Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : 0;
}

function normalizeCode(value?: string | null): string {
  return value?.trim() ?? '';
}

function formatInternalCode(categoryCode?: string, equipmentCode?: string): string {
  const normalizedCategoryCode = normalizeCode(categoryCode);
  const normalizedEquipmentCode = normalizeCode(equipmentCode);

  if (!normalizedCategoryCode) {
    return normalizedEquipmentCode;
  }

  if (!normalizedEquipmentCode) {
    return normalizedCategoryCode;
  }

  if (normalizedEquipmentCode.includes('/')) {
    return normalizedEquipmentCode
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => `${normalizedCategoryCode}.${part}`)
      .join(' / ');
  }

  return `${normalizedCategoryCode}.${normalizedEquipmentCode}`;
}
