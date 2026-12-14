import type { RentalBillingPeriod } from '../interfaces/rental-contract';
import type { RentalQuote, RentalQuoteStatus } from '../interfaces/rental-quote';
import { formatCurrencyCents } from '../../../../../packages/catalogo/prices';
import { quoteLeadLabel } from './quote-identity';

export const QUOTE_STATUS_LABELS: Record<RentalQuoteStatus, string> = {
  draft: 'Rascunho', sent: 'Enviado', approved: 'Aprovado', rejected: 'Recusado', expired: 'Expirado',
};
export const PERIOD_LABELS: Record<RentalBillingPeriod, string> = {
  daily: 'Diária', weekly: 'Semanal', fortnightly: 'Quinzenal', monthly: 'Mensal',
};
const UNITS: Record<RentalBillingPeriod, [string, string]> = {
  daily: ['diária', 'diárias'], weekly: ['semana', 'semanas'], fortnightly: ['quinzena', 'quinzenas'], monthly: ['mês', 'meses'],
};

export function rentalDuration(period: RentalBillingPeriod, countValue: unknown): string {
  const n = Number(countValue);
  const count = Number.isFinite(n) ? Math.max(1, Math.trunc(n)) : 1;
  const [one, many] = UNITS[period];
  return `${count} ${count === 1 ? one : many}`;
}

export function formatDateBr(value?: string | null): string {
  if (!value) return '—';
  const [y, m, d] = value.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : value;
}

/** Data de hoje (AAAA-MM-DD) no fuso de Recife. */
export function todayIso(now = new Date()): string {
  const d = new Date(now.toLocaleString('en-US', { timeZone: 'America/Recife' }));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Em aberto (rascunho ou enviado) e já passou da validade. */
export function isOverdue(quote: Pick<RentalQuote, 'status' | 'validUntil'>, today = todayIso()): boolean {
  return (quote.status === 'draft' || quote.status === 'sent') && !!quote.validUntil && quote.validUntil < today;
}

export function statusView(quote: Pick<RentalQuote, 'status' | 'validUntil'>, today = todayIso()) {
  if (isOverdue(quote, today)) return { label: 'Vencido', severity: 'warn' as const };
  const severity = ({ draft: 'secondary', sent: 'info', approved: 'success', rejected: 'danger', expired: 'contrast' } as const)[quote.status];
  return { label: QUOTE_STATUS_LABELS[quote.status], severity };
}

/** Telefone em formato wa.me (com 55), ou null. */
export function whatsappNumber(phone?: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  return digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
}

/** Mensagem do orçamento para mandar pelo WhatsApp. */
export function quoteWhatsappText(quote: RentalQuote): string {
  const name = quoteLeadLabel(quote.leadName || quote.customerName);
  const lines = [
    `Olá${name === 'Sem identificação' ? '' : ', ' + name.split(' ')[0]}! Segue o orçamento ${quote.quoteNumber} da Mega Equipamentos:`,
    '',
    ...quote.items.map(i => `• ${i.quantity}× ${i.equipmentName}: ${formatCurrencyCents(i.totalPriceCents)}`),
    '',
    `Período: ${rentalDuration(quote.billingPeriod, quote.rentalPeriodCount)} a partir de ${formatDateBr(quote.startDate)}`,
  ];
  if (quote.shippingCents) lines.push(`Frete: ${formatCurrencyCents(quote.shippingCents)}`);
  if (quote.discountCents) lines.push(`Desconto: −${formatCurrencyCents(quote.discountCents)}`);
  lines.push(`*Total: ${formatCurrencyCents(quote.totalCents)}*`);
  if (quote.validUntil) lines.push(`Válido até ${formatDateBr(quote.validUntil)}.`);
  lines.push('', 'Posso confirmar para você?');
  return lines.join('\n');
}

export function quoteWhatsappLink(quote: RentalQuote): string | null {
  const phone = whatsappNumber(quote.leadPhone || quote.customerPhone);
  return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(quoteWhatsappText(quote))}` : null;
}
