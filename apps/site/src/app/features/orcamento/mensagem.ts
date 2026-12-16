import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';
import { Carrinho, itemTotalCents } from './pedido';

export const WHATSAPP_NUMBER = '5581985555943';

export function diariasLabel(days: number): string {
  return days === 1 ? '1 diária' : `${days} diárias`;
}

export function formatDateBr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

/** Período em texto para o atendimento: "3 diárias a partir de 20/12/2026". */
export function periodoTexto(carrinho: Pick<Carrinho, 'days' | 'startDate'>): string {
  const start = formatDateBr(carrinho.startDate);
  return start ? `${diariasLabel(carrinho.days)} a partir de ${start}` : diariasLabel(carrinho.days);
}

export interface PedidoEnviado {
  nome: string;
  quoteNumber?: string;
  quoteUrl?: string;
  totalCents?: number;
  validUntil?: string;
}

/** Mensagem pronta do WhatsApp: número do orçamento e resumo dos itens. */
export function mensagemWhatsApp(carrinho: Carrinho, enviado: PedidoEnviado, showItemValues = true): string {
  const linhas = [
    enviado.quoteNumber
      ? `Olá! Acabei de pedir pelo site o orçamento ${enviado.quoteNumber}.`
      : 'Olá! Acabei de enviar um pedido de orçamento pelo site.',
  ];
  if (carrinho.items.length) {
    linhas.push('', 'Itens:');
    for (const item of carrinho.items) {
      const total = itemTotalCents(item, carrinho.days);
      const valor = !showItemValues ? '' : `: ${total === null ? 'sob consulta' : formatCurrencyCents(total)}`;
      linhas.push(`• ${item.quantity}× ${item.nome}${valor}`);
    }
    linhas.push('', `Período: ${periodoTexto(carrinho)}`);
    linhas.push(carrinho.pickup ? 'Retirada na loja' : 'Com entrega');
  }
  if (enviado.totalCents !== undefined) linhas.push(`Total: ${formatCurrencyCents(enviado.totalCents)}`);
  if (enviado.quoteUrl) linhas.push('', `Orçamento: ${enviado.quoteUrl}`);
  linhas.push('', `Nome: ${enviado.nome}`);
  return linhas.join('\n');
}

export function whatsAppUrl(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
