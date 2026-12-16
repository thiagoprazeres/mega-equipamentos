/** Item do carrinho como chega ao servidor. Preços do navegador são ignorados. */
export interface ItemSolicitado {
  slug: string;
  quantity: number;
}

/** Pedido de orçamento enviado pelo carrinho ou pelo passo a passo do site. */
export interface SolicitacaoOrcamento {
  nome: string;
  whatsapp: string;
  email: string;
  city: string;
  equipmentSlugs: string[];
  /** Itens do carrinho com quantidade (vazio no passo a passo). */
  items: ItemSolicitado[];
  /** Número de diárias. */
  days: number;
  /** Início desejado (AAAA-MM-DD) ou vazio. */
  startDate: string;
  /** Retirar na loja (sem frete). */
  pickup: boolean;
  categorySlug: string;
  period: string;
  notes: string;
  /** Campo isca: pessoas não veem nem preenchem. */
  website: string;
  /** Milissegundos entre abrir o formulário e enviar. */
  elapsedMs: number;
  turnstileToken: string;
}

export const SOLICITACAO_LIMITS = {
  nome: 120,
  whatsapp: 30,
  email: 160,
  city: 80,
  period: 80,
  notes: 1500,
  slug: 120,
  equipmentSlugs: 10,
  quantity: 99,
  days: 90,
} as const;

/** Envio mais rápido que isso é tratado como robô. */
export const MIN_FILL_MS = 3000;

export type ValidationResult =
  | { ok: true; value: SolicitacaoOrcamento }
  | { ok: false; error: string; spam?: boolean };

const SLUG = /^[a-z0-9-]+$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function int(value: unknown, min: number, max: number): number {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

function parseItems(value: unknown): ItemSolicitado[] {
  if (!Array.isArray(value)) return [];
  const bySlug = new Map<string, number>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const slug = text((raw as Record<string, unknown>)['slug'], SOLICITACAO_LIMITS.slug);
    if (!SLUG.test(slug) || bySlug.has(slug)) continue;
    if (bySlug.size >= SOLICITACAO_LIMITS.equipmentSlugs) break;
    bySlug.set(slug, int((raw as Record<string, unknown>)['quantity'], 1, SOLICITACAO_LIMITS.quantity));
  }
  return [...bySlug].map(([slug, quantity]) => ({ slug, quantity }));
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function phoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/** Valida e normaliza o corpo recebido (usado no navegador e na function). */
export function validateSolicitacao(input: unknown): ValidationResult {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Pedido inválido.' };
  const raw = input as Record<string, unknown>;
  const items = parseItems(raw['items']);
  const slugs = items.length
    ? items.map((i) => i.slug)
    : Array.isArray(raw['equipmentSlugs'])
      ? raw['equipmentSlugs']
      : [];
  const startDate = text(raw['startDate'], 10);
  const value: SolicitacaoOrcamento = {
    nome: text(raw['nome'], SOLICITACAO_LIMITS.nome),
    whatsapp: text(raw['whatsapp'], SOLICITACAO_LIMITS.whatsapp),
    email: text(raw['email'], SOLICITACAO_LIMITS.email).toLowerCase(),
    city: text(raw['city'], SOLICITACAO_LIMITS.city),
    equipmentSlugs: [
      ...new Set(
        slugs
          .map((s) => text(s, SOLICITACAO_LIMITS.slug))
          .filter((s) => SLUG.test(s))
          .slice(0, SOLICITACAO_LIMITS.equipmentSlugs),
      ),
    ],
    items,
    days: int(raw['days'] ?? 1, 1, SOLICITACAO_LIMITS.days),
    startDate: ISO_DATE.test(startDate) ? startDate : '',
    pickup: raw['pickup'] === true,
    categorySlug: SLUG.test(text(raw['categorySlug'], SOLICITACAO_LIMITS.slug))
      ? text(raw['categorySlug'], SOLICITACAO_LIMITS.slug)
      : '',
    period: text(raw['period'], SOLICITACAO_LIMITS.period),
    notes: text(raw['notes'], SOLICITACAO_LIMITS.notes),
    website: text(raw['website'], 200),
    elapsedMs: typeof raw['elapsedMs'] === 'number' ? raw['elapsedMs'] : 0,
    turnstileToken: text(raw['turnstileToken'], 2048),
  };

  if (value.website || value.elapsedMs < MIN_FILL_MS) {
    return { ok: false, error: 'Não foi possível enviar.', spam: true };
  }
  if (value.nome.length < 2) return { ok: false, error: 'Informe seu nome.' };
  const digits = phoneDigits(value.whatsapp).length;
  if (digits < 10 || digits > 13) return { ok: false, error: 'Informe um telefone com DDD.' };
  if (value.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.email)) {
    return { ok: false, error: 'Informe um e-mail válido.' };
  }
  if (!value.city) return { ok: false, error: 'Informe sua cidade.' };
  return { ok: true, value };
}
