import { addDays } from './gestor-hoje';

describe('tela Hoje', () => {
  it('navega entre dias sem erro de fuso', () => {
    expect(addDays('2026-12-14', 1)).toBe('2026-12-15');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
