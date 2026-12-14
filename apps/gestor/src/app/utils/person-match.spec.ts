import { findPersonMatches } from './person-match';
import type { Customer } from '../interfaces/customer';

const people: Customer[] = [
  { id: 1, nome: 'José da Silva', document: '123.456.789-09', whatsapp: '(81) 99999-1234', isCustomer: true },
  { id: 2, nome: 'JOSE DA SILVA', phone: '81 3333-4444', isCustomer: false },
  { id: 3, nome: 'Construtora Exemplo LTDA', document: '12.345.678/0001-95', isCustomer: true },
  { id: 4, nome: 'Arquivado Teste', phone: '81999991234', status: 'archived' },
];

describe('findPersonMatches', () => {
  it('ignora entradas curtas demais', () => {
    expect(findPersonMatches(people, { nome: 'José', phone: '9999' })).toEqual([]);
  });

  it('encontra pelo CPF/CNPJ sem pontuação', () => {
    expect(findPersonMatches(people, { document: '12345678000195' }).map(m => m.person.id)).toEqual([3]);
  });

  it('encontra pelo telefone ignorando DDI, DDD e arquivados', () => {
    const m = findPersonMatches(people, { whatsapp: '+55 81 9 9999-1234' });
    expect(m.map(x => [x.person.id, x.reason])).toEqual([[1, 'telefone']]);
  });

  it('encontra pelo nome sem acento e põe clientes antes de prospects', () => {
    expect(findPersonMatches(people, { nome: 'jose  da silva' }).map(m => m.person.id)).toEqual([1, 2]);
  });
});
