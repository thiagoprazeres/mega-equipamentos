import { eventStatus, groupByYear } from './timeline';
import type { TimelineEvent } from '../../services/customer.service';

const base: TimelineEvent = { kind: 'contract', id: 1, date: '2026-01-10', status: 'active', cents: 1000, number: '10', until: '2026-02-01', detail: '' };

describe('timeline', () => {
  it('marca contrato ativo vencido como devolução atrasada', () => {
    expect(eventStatus(base, '2026-03-01')).toEqual({ label: 'Devolução atrasada', severity: 'danger' });
    expect(eventStatus(base, '2026-01-15').label).toBe('Ativo');
  });

  it('mostra lead fechado como ganho', () => {
    expect(eventStatus({ ...base, kind: 'lead', status: 'Fechado' }, '2026-01-01')).toEqual({ label: 'Ganho', severity: 'success' });
  });

  it('agrupa por ano mantendo a ordem', () => {
    const groups = groupByYear([{ ...base, date: '2026-05-01' }, { ...base, date: '2026-01-01' }, { ...base, date: '2025-12-01' }]);
    expect(groups.map(g => [g.year, g.events.length])).toEqual([['2026', 2], ['2025', 1]]);
  });
});
