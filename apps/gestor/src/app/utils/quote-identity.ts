/** Nome criado automaticamente para orçamento sem cliente ("Interessado ORC-2026-0002"). */
const GENERIC = /^Interessado ORC-\d{4}-\d+$/i;

export function isGenericQuoteName(name: string | null | undefined): boolean {
  return GENERIC.test((name ?? '').trim());
}

/** Nome para exibir: genérico ou vazio vira "Sem identificação". */
export function quoteLeadLabel(name: string | null | undefined): string {
  const value = (name ?? '').trim();
  return !value || GENERIC.test(value) ? 'Sem identificação' : value;
}
