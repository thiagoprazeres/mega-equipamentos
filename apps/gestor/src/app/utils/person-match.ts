import type { Customer } from '../interfaces/customer';
import { normalizeSearchText } from './search';

export interface PersonMatchInput {
  nome?: string | null;
  document?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
}

export interface PersonMatch {
  person: Customer;
  reason: 'documento' | 'telefone' | 'nome';
}

const digits = (value?: string | null) => (value ?? '').replace(/\D/g, '');
/** Últimos 8 dígitos: ignora DDI, DDD e o nono dígito. */
const phoneKey = (value?: string | null) => {
  const d = digits(value);
  return d.length >= 8 ? d.slice(-8) : '';
};

/**
 * Procura cadastros que provavelmente são a mesma pessoa ou empresa que está
 * sendo digitada: mesmo CPF/CNPJ, mesmo telefone ou mesmo nome completo.
 * Clientes vêm antes de prospects; arquivados ficam de fora.
 */
export function findPersonMatches(people: Customer[], input: PersonMatchInput, limit = 4): PersonMatch[] {
  const doc = digits(input.document);
  const phones = new Set([phoneKey(input.phone), phoneKey(input.whatsapp)].filter(Boolean));
  const name = normalizeSearchText(input.nome);
  const docKey = doc.length === 11 || doc.length === 14 ? doc : '';
  const nameKey = name.length >= 5 && name.includes(' ') ? name : '';
  if (!docKey && !phones.size && !nameKey) return [];

  const rank = { documento: 0, telefone: 1, nome: 2 } as const;
  const matches: PersonMatch[] = [];
  for (const person of people) {
    if (person.status === 'archived') continue;
    let reason: PersonMatch['reason'] | null = null;
    if (docKey && digits(person.document) === docKey) reason = 'documento';
    else if (phones.size && [person.phone, person.whatsapp].some(p => phones.has(phoneKey(p)))) reason = 'telefone';
    else if (nameKey && normalizeSearchText(person.nome) === nameKey) reason = 'nome';
    if (reason) matches.push({ person, reason });
  }
  return matches
    .sort((a, b) => rank[a.reason] - rank[b.reason] || Number(!!b.person.isCustomer) - Number(!!a.person.isCustomer))
    .slice(0, limit);
}
