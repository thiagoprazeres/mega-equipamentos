import type { Equipamento } from '../../../../../../packages/catalogo/equipamento';
import { equipmentRow, filterEquipments } from './gestor-equipamentos';

const category = { id: 3, codigo: '5', nome: 'Concretagem', slug: 'concretagem' } as Equipamento['equipamentoCategoria'];
const base: Equipamento = {
  id: 20, nome: 'Betoneira 400 L', slug: 'betoneira-400', descricao: '', aplicacao: '', tipoDeServico: '',
  periodoDeLocacao: '', diferenciais: '', equipamentoCategoria: category, codigoInterno: '5.001',
  status: 'active', stockQuantity: 4, createdAt: '2026-01-01T00:00:00Z',
};

describe('equipmentRow', () => {
  it('mostra o primeiro preço cadastrado e "Sob consulta" sem preço', () => {
    const priced = equipmentRow({ ...base, precos: { dailyPriceCents: 0, weeklyPriceCents: 25000, fortnightlyPriceCents: 0,
      monthlyPriceCents: 60000, currency: 'BRL' } });
    expect(priced.priceLabel).toContain('Semanal');
    expect(priced.priceCents).toBe(60000);
    expect(equipmentRow(base).priceLabel).toBe('Sob consulta');
  });
});

describe('filterEquipments', () => {
  const archived: Equipamento = { ...base, id: 21, nome: 'Martelete', slug: 'martelete', status: 'archived', createdAt: '2026-02-01T00:00:00Z' };
  const newer: Equipamento = { ...base, id: 22, nome: 'Vibrador', slug: 'vibrador', createdAt: '2026-03-01T00:00:00Z' };
  const all = [base, archived, newer];

  it('separa ativos e arquivados, mais novos primeiro', () => {
    expect(filterEquipments(all, { status: 'active', category: '', query: '' }).map((r) => r.id)).toEqual([22, 20]);
    expect(filterEquipments(all, { status: 'archived', category: '', query: '' }).map((r) => r.id)).toEqual([21]);
    expect(filterEquipments(all, { status: 'all', category: '', query: '' }).length).toBe(3);
  });

  it('filtra por categoria e pela busca', () => {
    expect(filterEquipments(all, { status: 'all', category: 'andaimes', query: '' })).toEqual([]);
    expect(filterEquipments(all, { status: 'all', category: 'concretagem', query: 'betoneira' }).map((r) => r.id)).toEqual([20]);
  });
});
