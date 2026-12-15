/** Pedido de orçamento enviado pelo formulário do site. */
export interface SolicitacaoOrcamento {
  nome: string;
  whatsapp: string;
  email: string;
  city: string;
  equipmentSlugs: string[];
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
} as const;

/** Envio mais rápido que isso é tratado como robô. */
export const MIN_FILL_MS = 3000;

export type ValidationResult =
  | { ok: true; value: SolicitacaoOrcamento }
  | { ok: false; error: string; spam?: boolean };

const SLUG = /^[a-z0-9-]+$/;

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
  const slugs = Array.isArray(raw['equipmentSlugs']) ? raw['equipmentSlugs'] : [];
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
