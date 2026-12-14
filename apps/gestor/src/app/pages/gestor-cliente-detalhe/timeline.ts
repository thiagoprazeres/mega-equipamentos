import type { TimelineEvent } from '../../services/customer.service';

type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

const STATUS: Record<string, Record<string, [string, Severity]>> = {
  quote: { draft: ['Rascunho', 'secondary'], sent: ['Enviado', 'info'], approved: ['Aprovado', 'success'] },
  contract: {
    draft: ['Rascunho', 'secondary'], active: ['Ativo', 'success'], returned: ['Devolvido', 'info'],
    closed: ['Encerrado', 'secondary'], cancelled: ['Cancelado', 'danger'],
  },
  charge: { paid: ['Pago', 'success'], pending: ['Pendente', 'warn'] },
  receivable: { paid: ['Pago', 'success'], open: ['Em aberto', 'warn'] },
};

const TITLE: Record<TimelineEvent['kind'], string> = {
  lead: 'Atendimento', quote: 'Orçamento', contract: 'Contrato', charge: 'Cobrança PIX', receivable: 'Parcela',
};

/** Rótulo e cor da situação de um evento; vencido quando passou do prazo sem pagar ou devolver. */
export function eventStatus(event: TimelineEvent, today: string): { label: string; severity: Severity } {
  if (event.kind === 'lead') {
    const severity: Severity = event.status === 'Fechado' ? 'success' : event.status === 'Perdido' ? 'danger' : 'info';
    return { label: event.status === 'Fechado' ? 'Ganho' : event.status || 'Novo', severity };
  }
  const late = !!event.until && event.until < today
    && ((event.kind === 'contract' && event.status === 'active')
      || ((event.kind === 'charge' || event.kind === 'receivable') && event.status !== 'paid'));
  if (late) return { label: event.kind === 'contract' ? 'Devolução atrasada' : 'Vencida', severity: 'danger' };
  const [label, severity] = STATUS[event.kind]?.[event.status] ?? [event.status, 'secondary'];
  return { label, severity };
}

export function eventTitle(event: TimelineEvent): string {
  return TITLE[event.kind] + (event.number ? ` nº ${event.number}` : '');
}

export function eventLink(event: TimelineEvent): unknown[] | null {
  switch (event.kind) {
    case 'lead': return ['/atendimentos', event.id];
    case 'quote': return ['/orcamentos', event.id];
    case 'contract': return ['/contratos', event.id];
    default: return null;
  }
}

/** Agrupa por ano para a linha do tempo, mantendo a ordem recebida (mais recente primeiro). */
export function groupByYear(events: TimelineEvent[]): { year: string; events: TimelineEvent[] }[] {
  const groups: { year: string; events: TimelineEvent[] }[] = [];
  for (const event of events) {
    const year = event.date?.slice(0, 4) || 'Sem data';
    const last = groups.at(-1);
    if (last?.year === year) last.events.push(event);
    else groups.push({ year, events: [event] });
  }
  return groups;
}
