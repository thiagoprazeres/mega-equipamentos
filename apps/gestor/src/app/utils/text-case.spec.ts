import { displayCase, sentenceCase } from './text-case';

describe('displayCase', () => {
  it('converte CAIXA ALTA em título', () => {
    expect(displayCase('JOÃO VITOR ARAÚJO SILVA')).toBe('João Vitor Araújo Silva');
    expect(displayCase('ANDAIMES E ACESSÓRIOS')).toBe('Andaimes e Acessórios');
    expect(displayCase('PLACA & COMPACTADOR DE SOLO')).toBe('Placa & Compactador de Solo');
    expect(displayCase('CONSTRUBASS CONSTRUTORA LTDA')).toBe('Construbass Construtora LTDA');
    expect(displayCase('JARDINS DOS CEDROS SPE LTDA')).toBe('Jardins dos Cedros SPE LTDA');
  });
  it('mantém textos que já têm minúsculas e trata vazios', () => {
    expect(displayCase('Compactador de Solo (Sapo)')).toBe('Compactador de Solo (Sapo)');
    expect(displayCase(null)).toBe('');
    expect(displayCase('  ')).toBe('');
  });
});

describe('sentenceCase', () => {
  it('deixa só a primeira letra maiúscula', () => {
    expect(sentenceCase('CONFIRMAR O PEDIDO')).toBe('Confirmar o pedido');
    expect(sentenceCase('SOLICITAR AVALIAÇÃO DO GOOGLE ')).toBe('Solicitar avaliação do Google');
    expect(sentenceCase('Ligar amanhã')).toBe('Ligar amanhã');
  });
});

