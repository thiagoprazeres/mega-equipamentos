import type { RentalContract } from '../../interfaces/rental-contract';
import {
  activeFilterCount, emptyFilters, filtersFromParams, filtersToParams, inDateRange, inView, isLate, matchesFilters,
  numberSortValue, toCsv,
} from './contract-view';

const today = '2026-12-17';
const base: RentalContract = {
  id: 1, contractNumber: '2.640', customerId: 10, customerName: 'Construtora Exemplo', customerDocument: '12.345.678/0001-90',
  billingPeriod: 'monthly', rentalPeriodCount: 1, startDate: '2026-12-01', endDate: '2026-12-31',
  paymentMethod: 'pix', financialStatus: 'pending', dueDate: '2026-12-20', subtotalCents: 50000, shippingCents: 0,
  discountCents: 0, surchargeCents: 0, totalCents: 50000, status: 'active', operationalCode: 'SR',
  items: [{ equipmentId: 3, equipmentName: 'Betoneira 400 L', equipmentCategoryName: 'Concretagem', quantity: 1,
    billingPeriod: 'monthly', unitPriceCents: 50000, totalPriceCents: 50000 }],
};
const late: RentalContract = { ...base, id: 2, contractNumber: '999', endDate: '2026-12-10', customerName: 'Obra Atrasada' };
const draft: RentalContract = { ...base, id: 3, status: 'draft', contractNumber: 'MEGA-2026-12' };

describe('regras dos contratos', () => {
  it('reconhece fim vencido só em contrato ativo', () => {
    expect(isLate(late, today)).toBeTrue();
    expect(isLate({ ...late, status: 'returned' }, today)).toBeFalse();
    expect(isLate(base, today)).toBeFalse();
  });

  it('separa as visões da lista', () => {
    expect(inView(base, 'active', today)).toBeTrue();
    expect(inView(late, 'late', today)).toBeTrue();
    expect(inView(base, 'ending', today)).toBeFalse();
    expect(inView({ ...base, endDate: '2026-12-22' }, 'ending', today)).toBeTrue();
    expect(inView(draft, 'draft', today)).toBeTrue();
    expect(inView(draft, 'active', today)).toBeFalse();
  });

  it('ordena números de contrato com ponto como número', () => {
    expect(numberSortValue('2.640')).toBe(2640);
    expect(numberSortValue('999')).toBe(999);
    expect(numberSortValue('MEGA-2026-12')).toBe(12);
  });

  it('filtra por datas conforme o modo', () => {
    const range = { dateFrom: '2026-12-15', dateTo: '2026-12-20' };
    expect(inDateRange(base, { ...range, dateMode: 'overlap' })).toBeTrue();
    expect(inDateRange(base, { ...range, dateMode: 'start' })).toBeFalse();
    expect(inDateRange(base, { ...range, dateMode: 'end' })).toBeFalse();
    expect(inDateRange(late, { ...range, dateMode: 'overlap' })).toBeFalse();
  });

  it('combina os filtros da busca avançada', () => {
    const f = { ...emptyFilters(), customer: 'exemplo', status: ['active' as const], category: ['Concretagem'], minCents: 40000 };
    expect(matchesFilters(base, f, today)).toBeTrue();
    expect(matchesFilters(draft, f, today)).toBeFalse();
    expect(matchesFilters(base, { ...f, maxCents: 10000 }, today)).toBeFalse();
    expect(matchesFilters(base, { ...emptyFilters(), equipment: 'betoneira' }, today)).toBeTrue();
    expect(matchesFilters(base, { ...emptyFilters(), onlyLate: true }, today)).toBeFalse();
    expect(matchesFilters(late, { ...emptyFilters(), onlyLate: true }, today)).toBeTrue();
  });

  it('leva os filtros para a URL e de volta', () => {
    const f = { ...emptyFilters(), text: 'andaime', status: ['active' as const, 'draft' as const], dateMode: 'end' as const,
      dateFrom: '2026-01-01', minCents: 1000, onlyLate: true };
    const params = filtersToParams(f);
    expect(params).toEqual({ text: 'andaime', status: 'active,draft', dateMode: 'end', dateFrom: '2026-01-01', minCents: '1000', onlyLate: 'true' });
    expect(filtersFromParams((k) => params[k] ?? null)).toEqual(f);
    expect(activeFilterCount(f)).toBe(5);
    expect(filtersFromParams((k) => ({ status: 'active,bogus', dateFrom: 'ontem' } as Record<string, string>)[k] ?? null).status).toEqual(['active']);
  });

  it('exporta CSV com aspas escapadas', () => {
    const csv = toCsv([{ ...base, customerName: 'Obra "Centro"' }], today);
    expect(csv.split('\n')[1]).toContain('"Obra ""Centro"""');
  });
});
