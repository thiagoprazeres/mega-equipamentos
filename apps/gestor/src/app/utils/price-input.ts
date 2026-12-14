/** "1.234,56", "12,5" ou "R$ 30" em centavos; null se não for um valor válido. */
export function parsePriceCents(text: string): number | null {
  const clean = text.replace(/[R$\s]/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean.replace(/\./g, '').replace(',', '.')) * 100);
  return cents <= 100_000_000 ? cents : null;
}

/** Centavos no formato do campo de preço: "1.234,56". */
export function priceInput(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
