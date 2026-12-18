import { centsToReais, reaisToCents } from './gestor-equipamento-form';

describe('conversão de preços do formulário de equipamento', () => {
  it('converte centavos em reais e deixa zero vazio', () => {
    expect(centsToReais(12345)).toBe(123.45);
    expect(centsToReais(0)).toBeNull();
    expect(centsToReais(undefined)).toBeNull();
  });

  it('converte reais em centavos inteiros', () => {
    expect(reaisToCents(123.45)).toBe(12345);
    expect(reaisToCents(0.1 + 0.2)).toBe(30);
    expect(reaisToCents(null)).toBe(0);
    expect(reaisToCents(-5)).toBe(0);
  });
});
