import { leadAttention, whatsappLink } from './lead-attention';

const today = '2026-12-14';

describe('leadAttention', () => {
  it('ignora atendimentos encerrados', () => {
    expect(leadAttention({ stage: 'Fechado', followUpOn: '2026-01-01' }, today)).toBeNull();
  });
  it('marca retorno vencido e em dia', () => {
    expect(leadAttention({ stage: 'Novo', followUpOn: '2026-12-14' }, today)).toBe('vencido');
    expect(leadAttention({ stage: 'Novo', followUpOn: '2026-12-20' }, today)).toBeNull();
  });
  it('marca sem retorno e parado', () => {
    expect(leadAttention({ stage: 'Novo', attendedOn: '2026-12-01' }, today)).toBe('sem-retorno');
    expect(leadAttention({ stage: 'Novo', attendedOn: '2026-09-01' }, today)).toBe('parado');
  });
});

describe('whatsappLink', () => {
  it('monta o link com DDI', () => {
    expect(whatsappLink('(81) 99999-1234')).toBe('https://wa.me/5581999991234');
    expect(whatsappLink('123')).toBeNull();
  });
});

import { leadQuoteValue } from './lead-attention';

describe('leadQuoteValue', () => {
  it('usa o orçamento mais recente, não a soma', () => {
    expect(leadQuoteValue({ documents: [{ totalCents: 500 }, { totalCents: 900 }], history: { originalAmountCents: 100 } }))
      .toEqual({ cents: 500, fromSheet: false });
  });
  it('sem orçamento, usa o valor da planilha', () => {
    expect(leadQuoteValue({ documents: [], history: { originalAmountCents: 26200 } })).toEqual({ cents: 26200, fromSheet: true });
    expect(leadQuoteValue({ documents: [], history: null })).toEqual({ cents: 0, fromSheet: false });
  });
});

