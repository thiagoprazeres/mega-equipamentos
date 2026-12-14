const LOWER_WORDS = new Set(['e', 'de', 'da', 'do', 'das', 'dos', 'a', 'o', 'em', 'com', 'para', 'por']);
const KEEP_UPPER = /^(LTDA|ME|EPP|EIRELI|SPE|SA|S\/A|CNPJ|CPF|PE|PB|AL|RN|BA|SP|RJ|MG|II|III|IV)$/;

/**
 * Deixa nomes cadastrados em CAIXA ALTA em formato de título ("JOÃO DA SILVA" → "João da Silva").
 * Textos que já têm minúsculas ficam como estão.
 */
export function displayCase(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  if (!text || text !== text.toLocaleUpperCase('pt-BR')) return text;
  return text.split(/(\s+)/).map((word, index) => {
    if (/^\s+$/.test(word) || KEEP_UPPER.test(word)) return word;
    const lower = word.toLocaleLowerCase('pt-BR');
    if (index > 0 && LOWER_WORDS.has(lower)) return lower;
    return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
  }).join('');
}

/** Frase cadastrada em CAIXA ALTA com só a primeira letra maiúscula ("CONFIRMAR O PEDIDO" → "Confirmar o pedido"). */
export function sentenceCase(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  if (!text || text !== text.toLocaleUpperCase('pt-BR')) return text;
  const lower = text.toLocaleLowerCase('pt-BR').replace(/\bgoogle\b/g, 'Google');
  return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
}
