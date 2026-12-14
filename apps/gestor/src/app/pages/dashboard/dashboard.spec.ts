import type { DashboardSummary } from '../../interfaces/dashboard-summary';
import { buildAlerts, percentChange } from './dashboard';

function summary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    today: '2026-12-14',
    receivables: { openCount: 0, openCents: 0, overdueCount: 0, overdueCents: 0, next30Cents: 0, reviewCount: 0 },
    operations: { activeContracts: 0, lateReturns: 0, totalUnits: 0, rentedUnits: 0, endingSoon: [] },
    sales: { openLeads: 0, followUps: 0, sentQuotes: 0, sentQuotesCents: 0 },
    months: [],
    ...overrides,
  };
}

describe('Dashboard', () => {
  const money = (cents: number) => `R$ ${cents / 100}`;

  it('has no alerts when nothing is pending', () => {
    expect(buildAlerts(summary(), money)).toEqual([]);
  });

  it('orders alerts by urgency and pluralizes', () => {
    const alerts = buildAlerts(summary({
      receivables: { openCount: 3, openCents: 900, overdueCount: 2, overdueCents: 500, next30Cents: 0, reviewCount: 1 },
      sales: { openLeads: 4, followUps: 1, sentQuotes: 0, sentQuotesCents: 0 },
    }), money);
    expect(alerts.map(a => a.label)).toEqual(['2 parcelas vencidas', '1 parcela em revisão', '1 atendimento para retornar']);
    expect(alerts[0].detail).toBe('R$ 5');
    expect(alerts[0].severity).toBe('danger');
  });

  it('computes month-over-month change only with a base', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(100, 0)).toBeNull();
  });
});
