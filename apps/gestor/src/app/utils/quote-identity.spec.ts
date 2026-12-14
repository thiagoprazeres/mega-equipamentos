import { isGenericQuoteName, quoteLeadLabel } from './quote-identity';

describe('identificação do orçamento', () => {
  it('reconhece o nome genérico criado automaticamente', () => {
    expect(isGenericQuoteName('Interessado ORC-2026-0002')).toBeTrue();
    expect(isGenericQuoteName('Interessado Silva')).toBeFalse();
    expect(quoteLeadLabel('Interessado ORC-2026-0001')).toBe('Sem identificação');
    expect(quoteLeadLabel('')).toBe('Sem identificação');
    expect(quoteLeadLabel('ATHCO')).toBe('ATHCO');
  });
});
