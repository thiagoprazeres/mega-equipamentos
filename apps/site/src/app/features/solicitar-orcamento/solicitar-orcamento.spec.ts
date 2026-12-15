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
