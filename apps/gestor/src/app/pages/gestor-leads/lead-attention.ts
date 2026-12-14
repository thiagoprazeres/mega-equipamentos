import { isClosedLead, type Lead } from '../../interfaces/lead';

export const STALE_DAYS = 60;
export type LeadAttention = 'vencido' | 'sem-retorno' | 'parado';

/**
 * O que um atendimento em aberto pede de ação, ou null se está em dia.
 * Parado: a última data conhecida (retorno, atendimento ou criação) passou de 60 dias.
 */
export function leadAttention(lead: Pick<Lead, 'stage' | 'followUpOn' | 'attendedOn' | 'createdAt'>, today: string): LeadAttention | null {
  if (isClosedLead(lead.stage)) return null;
  const last = lead.followUpOn || lead.attendedOn || lead.createdAt?.slice(0, 10) || '';
  if (last && daysBetween(last, today) > STALE_DAYS) return 'parado';
  if (!lead.followUpOn) return 'sem-retorno';
  return lead.followUpOn <= today ? 'vencido' : null;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from.slice(0, 10) + 'T12:00:00Z')) / 86_400_000);
}

export function whatsappLink(phone?: string | null): string | null {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = '55' + digits;
  return digits.length >= 12 && digits.length <= 13 ? `https://wa.me/${digits}` : null;
}

/** Valor orçado: o orçamento mais recente do sistema; sem orçamento, o valor anotado na planilha. */
export function leadQuoteValue(lead: {
  documents?: { totalCents: number }[] | null;
  history?: { originalAmountCents: number | null } | null;
}): { cents: number; fromSheet: boolean } {
  const latest = lead.documents?.[0];
  if (latest) return { cents: latest.totalCents, fromSheet: false };
  const sheet = lead.history?.originalAmountCents ?? 0;
  return { cents: sheet > 0 ? sheet : 0, fromSheet: sheet > 0 };
}
