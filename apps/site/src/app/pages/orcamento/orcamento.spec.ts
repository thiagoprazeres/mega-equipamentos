import { recifeToday } from './orcamento';

describe('recifeToday', () => {
  it('usa o fuso de Recife (UTC−3) para virar o dia', () => {
    expect(recifeToday(new Date('2026-12-17T02:30:00Z'))).toBe('2026-12-16');
    expect(recifeToday(new Date('2026-12-17T03:30:00Z'))).toBe('2026-12-17');
  });
});
