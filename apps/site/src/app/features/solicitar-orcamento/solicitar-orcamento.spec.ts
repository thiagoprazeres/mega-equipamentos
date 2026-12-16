import { MIN_FILL_MS, validateSolicitacao } from './solicitar-orcamento';

const base = {
  nome: '  Maria Silva ',
  whatsapp: '(81) 9 1234-5678',
  email: 'Maria@Email.com',
  city: 'Caruaru',
  equipmentSlugs: ['betoneira-400l', 'betoneira-400l', 'Inválido!'],
  categorySlug: 'concretagem',
  period: '1 semana',
  notes: 'obra',
  website: '',
  elapsedMs: MIN_FILL_MS + 1,
  turnstileToken: '',
};

describe('validateSolicitacao', () => {
  it('normaliza um pedido válido', () => {
    const result = validateSolicitacao(base);
    expect(result.ok).toBeTrue();
    if (!result.ok) return;
    expect(result.value.nome).toBe('Maria Silva');
    expect(result.value.email).toBe('maria@email.com');
    expect(result.value.equipmentSlugs).toEqual(['betoneira-400l']);
  });

  it('marca como robô o campo isca ou o envio rápido demais', () => {
    expect(validateSolicitacao({ ...base, website: 'x' })).toEqual(jasmine.objectContaining({ spam: true }));
    expect(validateSolicitacao({ ...base, elapsedMs: 100 })).toEqual(jasmine.objectContaining({ spam: true }));
  });

  it('recusa telefone sem DDD e e-mail inválido', () => {
    expect(validateSolicitacao({ ...base, whatsapp: '91234567' }).ok).toBeFalse();
    expect(validateSolicitacao({ ...base, email: 'maria@' }).ok).toBeFalse();
  });

  it('corta campos longos', () => {
    const result = validateSolicitacao({ ...base, notes: 'a'.repeat(5000) });
    expect(result.ok && result.value.notes.length).toBe(1500);
  });
});

describe('validateSolicitacao com carrinho', () => {
  it('usa os itens do carrinho, limita quantidade e diárias e ignora preços', () => {
    const result = validateSolicitacao({
      ...base,
      equipmentSlugs: ['outro'],
      items: [
        { slug: 'betoneira-400l', quantity: 500, totalCents: 1 },
        { slug: 'betoneira-400l', quantity: 2 },
        { slug: 'Inválido!', quantity: 1 },
        { slug: 'andaime', quantity: 0 },
      ],
      days: 400,
      startDate: '2026-12-20',
      pickup: true,
    });
    expect(result.ok).toBeTrue();
    if (!result.ok) return;
    expect(result.value.items).toEqual([
      { slug: 'betoneira-400l', quantity: 99 },
      { slug: 'andaime', quantity: 1 },
    ]);
    expect(result.value.equipmentSlugs).toEqual(['betoneira-400l', 'andaime']);
    expect(result.value.days).toBe(90);
    expect(result.value.startDate).toBe('2026-12-20');
    expect(result.value.pickup).toBeTrue();
  });

  it('descarta data inválida e assume 1 diária', () => {
    const result = validateSolicitacao({ ...base, startDate: '20/12/2026' });
    expect(result.ok && result.value.startDate).toBe('');
    expect(result.ok && result.value.days).toBe(1);
  });
});
