import { afterNextRender, computed, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import type { Equipamento } from '../../../../../../packages/catalogo/equipamento';
import {
  Carrinho,
  CARRINHO_LIMITS,
  CARRINHO_VAZIO,
  clampInt,
  ItemCarrinho,
  resumoCarrinho,
} from './pedido';

const STORAGE_KEY = 'mega-orcamento-v1';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Carrinho de orçamento salvo no navegador (localStorage). */
@Injectable({ providedIn: 'root' })
export class CarrinhoService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  // Começa vazio igual ao HTML do servidor e lê o navegador depois da hidratação.
  private readonly state = signal<Carrinho>({ ...CARRINHO_VAZIO });
  private readonly loaded = signal(false);

  readonly carrinho = this.state.asReadonly();
  readonly items = computed(() => this.state().items);
  readonly count = computed(() => this.state().items.length);
  readonly resumo = computed(() => resumoCarrinho(this.state()));
  /** O carrinho já foi lido do navegador. */
  readonly ready = this.loaded.asReadonly();
  readonly full = computed(() => this.count() >= CARRINHO_LIMITS.items);

  constructor() {
    if (!this.browser) return;
    afterNextRender(() => {
      this.state.set(load());
      this.loaded.set(true);
    });
    // Mantém abas abertas em sincronia.
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY) this.state.set(load());
    });
  }

  /** Grava no navegador. Sem effect() para não pesar no bundle inicial. */
  private save(next: Carrinho) {
    this.state.set(next);
    if (!this.browser || !this.loaded()) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Navegação privada ou armazenamento cheio: o carrinho fica só na memória.
    }
  }

  private change(fn: (c: Carrinho) => Carrinho) {
    this.save(fn(this.state()));
  }

  has(slug: string): boolean {
    return this.state().items.some((item) => item.slug === slug);
  }

  /** Adiciona o equipamento (ou soma 1 se já estiver no carrinho). */
  add(equipamento: Equipamento): boolean {
    if (this.has(equipamento.slug)) {
      const item = this.state().items.find((i) => i.slug === equipamento.slug)!;
      this.setQuantity(equipamento.slug, item.quantity + 1);
      return true;
    }
    if (this.full()) return false;
    const item: ItemCarrinho = {
      slug: equipamento.slug,
      nome: equipamento.nome,
      categoriaSlug: equipamento.equipamentoCategoria.slug,
      avatar: equipamento.avatar,
      quantity: 1,
      dailyPriceCents: Math.max(0, equipamento.precos?.dailyPriceCents ?? 0),
    };
    this.change((c) => ({ ...c, items: [...c.items, item] }));
    return true;
  }

  remove(slug: string) {
    this.change((c) => ({ ...c, items: c.items.filter((i) => i.slug !== slug) }));
  }

  setQuantity(slug: string, quantity: number) {
    const value = clampInt(quantity, 1, CARRINHO_LIMITS.quantity, 1);
    this.change((c) => ({
      ...c,
      items: c.items.map((i) => (i.slug === slug ? { ...i, quantity: value } : i)),
    }));
  }

  setDays(days: number) {
    this.change((c) => ({ ...c, days: clampInt(days, 1, CARRINHO_LIMITS.days, 1) }));
  }

  setStartDate(startDate: string) {
    this.change((c) => ({ ...c, startDate: ISO_DATE.test(startDate) ? startDate : '' }));
  }

  setPickup(pickup: boolean) {
    this.change((c) => ({ ...c, pickup }));
  }

  /** Atualiza nome e diária com o catálogo mais recente. */
  refreshPrices(equipamentos: Equipamento[]) {
    const bySlug = new Map(equipamentos.map((e) => [e.slug, e]));
    this.change((c) => ({
      ...c,
      items: c.items.map((i) => {
        const e = bySlug.get(i.slug);
        return e
          ? { ...i, nome: e.nome, avatar: e.avatar ?? i.avatar, dailyPriceCents: Math.max(0, e.precos?.dailyPriceCents ?? 0) }
          : i;
      }),
    }));
  }

  clear() {
    this.save({ ...CARRINHO_VAZIO });
  }
}

function load(): Carrinho {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<Carrinho> | null;
    if (!raw || !Array.isArray(raw.items)) return { ...CARRINHO_VAZIO };
    const items = raw.items
      .filter((i): i is ItemCarrinho => !!i && typeof i.slug === 'string' && typeof i.nome === 'string')
      .slice(0, CARRINHO_LIMITS.items)
      .map((i) => ({
        slug: i.slug,
        nome: i.nome,
        categoriaSlug: typeof i.categoriaSlug === 'string' ? i.categoriaSlug : '',
        avatar: typeof i.avatar === 'string' ? i.avatar : undefined,
        quantity: clampInt(i.quantity, 1, CARRINHO_LIMITS.quantity, 1),
        dailyPriceCents: clampInt(i.dailyPriceCents, 0, 100_000_000, 0),
      }));
    return {
      items,
      days: clampInt(raw.days, 1, CARRINHO_LIMITS.days, 1),
      startDate: typeof raw.startDate === 'string' && ISO_DATE.test(raw.startDate) ? raw.startDate : '',
      pickup: raw.pickup === true,
    };
  } catch {
    return { ...CARRINHO_VAZIO };
  }
}
