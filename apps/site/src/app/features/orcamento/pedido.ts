// Núcleo do carrinho, usado pelo header: mantenha pequeno (entra no bundle inicial).
import { DEFAULT_SHIPPING_CENTS } from '../../../../../../packages/catalogo/prices';

/** Limites do carrinho, iguais aos que o servidor aplica. */
export const CARRINHO_LIMITS = {
  items: 10,
  quantity: 99,
  days: 90,
} as const;

/** Item do carrinho salvo no navegador. O preço é só para exibir. */
export interface ItemCarrinho {
  slug: string;
  nome: string;
  categoriaSlug: string;
  avatar?: string;
  quantity: number;
  /** Diária em centavos; 0 = sob consulta. O servidor recalcula. */
  dailyPriceCents: number;
}

export interface Carrinho {
  items: ItemCarrinho[];
  /** Número de diárias do pedido. */
  days: number;
  /** Início desejado (AAAA-MM-DD) ou vazio. */
  startDate: string;
  /** Retirar na loja: sem frete. */
  pickup: boolean;
}

export const CARRINHO_VAZIO: Carrinho = { items: [], days: 1, startDate: '', pickup: false };

export function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Total do item (centavos) ou null quando é sob consulta. */
export function itemTotalCents(item: Pick<ItemCarrinho, 'quantity' | 'dailyPriceCents'>, days: number): number | null {
  return item.dailyPriceCents > 0 ? item.quantity * item.dailyPriceCents * days : null;
}

export interface ResumoCarrinho {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  /** Quantos itens estão sob consulta (sem valor). */
  onRequest: number;
}

/** Mesma conta do servidor: N diárias × diária × quantidade + frete. */
export function resumoCarrinho(carrinho: Carrinho): ResumoCarrinho {
  let subtotalCents = 0;
  let onRequest = 0;
  for (const item of carrinho.items) {
    const total = itemTotalCents(item, carrinho.days);
    if (total === null) onRequest++;
    else subtotalCents += total;
  }
  const shippingCents = carrinho.pickup ? 0 : DEFAULT_SHIPPING_CENTS;
  return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents, onRequest };
}
