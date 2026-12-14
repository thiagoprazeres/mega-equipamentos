import { availabilityIssues, type AvailabilityItem } from './gestor-disponibilidade';

const base: AvailabilityItem = { id: 1, nome: 'Betoneira', category: 'Concreto', total: 8, maintenance: 1, inUse: 3,
  inUseContracts: 3, late: 0, lateContracts: 0, available: 4, missingPrice: false, missingAsset: false, suspectTotal: false };

describe('disponibilidade', () => {
  it('não aponta nada quando está tudo certo', () => {
    expect(availabilityIssues(base)).toEqual([]);
  });
  it('aponta total a conferir, falta de peças, atraso e cadastro incompleto', () => {
    expect(availabilityIssues({ ...base, suspectTotal: true, available: -2, late: 5, missingPrice: true, missingAsset: true }))
      .toEqual(['Total a conferir', 'Faltam peças', 'Atrasado sem baixa', 'Sem preço', 'Sem valor patrimonial']);
  });
});
