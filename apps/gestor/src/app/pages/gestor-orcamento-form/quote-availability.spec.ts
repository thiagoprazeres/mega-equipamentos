import type { AvailabilityItem } from '../gestor-disponibilidade/gestor-disponibilidade';
import { parsePriceCents } from '../../utils/price-input';
import { quoteEndDate, shortageNote } from './gestor-orcamento-form';

const item = { available: 5, suspectTotal: false } as AvailabilityItem;

describe('disponibilidade no orçamento', () => {
  it('calcula o último dia da locação', () => {
    expect(quoteEndDate('2026-12-15', 'daily', 1)).toBe('2026-12-15');
    expect(quoteEndDate('2026-12-15', 'weekly', 2)).toBe('2026-12-28');
    expect(quoteEndDate('2026-12-20', 'monthly', 1)).toBe('2027-01-18');
  });
  it('avisa quando falta peça, mas não com estoque a conferir', () => {
    expect(shortageNote(item, 5)).toBe('');
    expect(shortageNote(item, 6)).toBe('Só 5 livres no período');
    expect(shortageNote({ ...item, available: -2 }, 1)).toBe('Sem peças livres no período');
    expect(shortageNote({ ...item, suspectTotal: true }, 99)).toBe('');
    expect(shortageNote(undefined, 99)).toBe('');
  });
  it('lê o preço digitado pelo vendedor', () => {
    expect(parsePriceCents('12,50')).toBe(1250);
    expect(parsePriceCents('R$ 1.234,56')).toBe(123456);
    expect(parsePriceCents('30')).toBe(3000);
    expect(parsePriceCents('0')).toBe(0);
    expect(parsePriceCents('abc')).toBeNull();
    expect(parsePriceCents('-5')).toBeNull();
  });
});
