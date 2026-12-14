import type { RentalQuote } from '../interfaces/rental-quote';
import { isOverdue, quoteWhatsappLink, quoteWhatsappText, statusView, whatsappNumber } from './quote-utils';

const quote = {
  id: 1, quoteNumber: 'ORC-2026-0060', leadName: 'Maria Souza', leadPhone: '(81) 99999-0000', billingPeriod: 'weekly',
  rentalPeriodCount: 2, startDate: '2026-12-15', validUntil: '2026-12-21', status: 'sent', shippingCents: 5000,
  discountCents: 0, totalCents: 45000, items: [{ quantity: 10, equipmentName: 'Escora 3 m', totalPriceCents: 40000 }],
} as unknown as RentalQuote;

describe('ações do orçamento', () => {
  it('marca como vencido só o que está em aberto e passou da validade', () => {
    expect(isOverdue(quote, '2026-12-22')).toBeTrue();
    expect(isOverdue(quote, '2026-12-21')).toBeFalse();
    expect(isOverdue({ ...quote, status: 'approved' }, '2027-01-10')).toBeFalse();
    expect(statusView(quote, '2026-12-22').label).toBe('Vencido');
  });
  it('monta o número e a mensagem do WhatsApp', () => {
    expect(whatsappNumber('(81) 99999-0000')).toBe('5581999990000');
    expect(whatsappNumber('123')).toBeNull();
    const text = quoteWhatsappText(quote);
    expect(text).toContain('Olá, Maria!');
    expect(text).toContain('10× Escora 3 m');
    expect(text).toContain('2 semanas a partir de 15/12/2026');
    expect(text).toContain('Válido até 21/12/2026');
    expect(quoteWhatsappLink(quote)).toMatch(/^https:\/\/wa\.me\/5581999990000\?text=/);
  });
});
