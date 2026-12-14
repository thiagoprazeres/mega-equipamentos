import { conversion } from './gestor-atendimentos-relatorio';

describe('relatório de atendimentos', () => {
  it('calcula a conversão só sobre os encerrados', () => {
    expect(conversion(2, 1)).toBe(67);
    expect(conversion(0, 4)).toBe(0);
    expect(conversion(0, 0)).toBeNull();
  });
});
