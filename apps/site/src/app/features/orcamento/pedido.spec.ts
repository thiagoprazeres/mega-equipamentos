import { DEFAULT_SHIPPING_CENTS } from '../../../../../../packages/catalogo/prices';
import { mensagemWhatsApp, periodoTexto, whatsAppUrl } from './mensagem';
import { Carrinho, itemTotalCents, resumoCarrinho } from './pedido';

const carrinho: Carrinho = {
  items: [
    { slug: 'betoneira-400l', nome: 'Betoneira 400 L', categoriaSlug: 'concretagem', quantity: 2, dailyPriceCents: 5000 },
    { slug: 'serra', nome: 'Serra', categoriaSlug: 'corte', quantity: 1, dailyPriceCents: 0 },
  ],
  days: 3,
  startDate: '2026-12-20',
  pickup: false,
};

describe('pedido do carrinho', () => {
  it('soma N diárias × diária × quantidade e o frete padrão', () => {
    expect(itemTotalCents(carrinho.items[0], 3)).toBe(30000);
    expect(itemTotalCents(carrinho.items[1], 3)).toBeNull();
    expect(resumoCarrinho(carrinho)).toEqual({
      subtotalCents: 30000,
      shippingCents: DEFAULT_SHIPPING_CENTS,
      totalCents: 30000 + DEFAULT_SHIPPING_CENTS,
      onRequest: 1,
    });
  });

  it('não cobra frete na retirada na loja', () => {
    expect(resumoCarrinho({ ...carrinho, pickup: true }).shippingCents).toBe(0);
  });

  it('monta a mensagem do WhatsApp com número, itens e total', () => {
    const msg = mensagemWhatsApp(carrinho, {
      nome: 'Maria',
      quoteNumber: 'ORC-2026-0100',
      totalCents: 36000,
      quoteUrl: 'https://megaequip.com.br/orcamento/abc',
    });
    expect(msg).toContain('ORC-2026-0100');
    expect(msg).toContain('2× Betoneira 400 L: R$');
    expect(msg).toContain('1× Serra: sob consulta');
    expect(msg).toContain('3 diárias a partir de 20/12/2026');
    expect(msg).toContain('https://megaequip.com.br/orcamento/abc');
    expect(whatsAppUrl(msg)).toMatch(/^https:\/\/wa\.me\/5581985555943\?text=/);
  });

  it('escreve o período sem data', () => {
    expect(periodoTexto({ days: 1, startDate: '' })).toBe('1 diária');
  });
});
