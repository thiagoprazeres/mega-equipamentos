import type { FinancialEntry } from '../../interfaces/financial-entry';
import { summarizeMonths } from './dashboard';

describe('Dashboard movement totals', () => {
  it('uses confirmed movement dates, separates types and keeps months with no entries', () => {
    function entry(type: FinancialEntry['type'], status: FinancialEntry['status'], month: string): FinancialEntry {
      return {
        id: 1, entryId: 'test', type, status, source: 'manual',
        description: 'Test', amountCents: 500, movementDate: month + '-15',
      };
    }

    expect(summarizeMonths([
      entry('income', 'confirmed', '2026-12'),
      entry('income', 'confirmed', '2026-12'),
      entry('expense', 'confirmed', '2026-12'),
      entry('income', 'pending', '2026-12'),
      entry('expense', 'cancelled', '2026-12'),
      entry('income', 'confirmed', '2027-01'),
    ], ['2026-11', '2026-12'])).toEqual([
      { key: '2026-11', income: 0, expense: 0 },
      { key: '2026-12', income: 1000, expense: 500 },
    ]);
  });
});
