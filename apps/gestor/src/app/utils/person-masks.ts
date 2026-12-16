import { maskitoUpdateElement, type MaskitoElement, type MaskitoOptions } from '@maskito/core';
import { maskitoEventHandler } from '@maskito/kit';

/** Máscaras e opções compartilhadas pelo cadastro de pessoa (Clientes e Atendimento). */

const formattingMaskedElements = new WeakSet<MaskitoElement>();

export const BRAZILIAN_STATES = [
  { value: 'AC', label: 'AC - Acre' },
  { value: 'AL', label: 'AL - Alagoas' },
  { value: 'AP', label: 'AP - Amapá' },
  { value: 'AM', label: 'AM - Amazonas' },
  { value: 'BA', label: 'BA - Bahia' },
  { value: 'CE', label: 'CE - Ceará' },
  { value: 'DF', label: 'DF - Distrito Federal' },
  { value: 'ES', label: 'ES - Espírito Santo' },
  { value: 'GO', label: 'GO - Goiás' },
  { value: 'MA', label: 'MA - Maranhão' },
  { value: 'MT', label: 'MT - Mato Grosso' },
  { value: 'MS', label: 'MS - Mato Grosso do Sul' },
  { value: 'MG', label: 'MG - Minas Gerais' },
  { value: 'PA', label: 'PA - Pará' },
  { value: 'PB', label: 'PB - Paraíba' },
  { value: 'PR', label: 'PR - Paraná' },
  { value: 'PE', label: 'PE - Pernambuco' },
  { value: 'PI', label: 'PI - Piauí' },
  { value: 'RJ', label: 'RJ - Rio de Janeiro' },
  { value: 'RN', label: 'RN - Rio Grande do Norte' },
  { value: 'RS', label: 'RS - Rio Grande do Sul' },
  { value: 'RO', label: 'RO - Rondônia' },
  { value: 'RR', label: 'RR - Roraima' },
  { value: 'SC', label: 'SC - Santa Catarina' },
  { value: 'SP', label: 'SP - São Paulo' },
  { value: 'SE', label: 'SE - Sergipe' },
  { value: 'TO', label: 'TO - Tocantins' },
] as const;

export const PERSON_TYPE_OPTIONS = [
  { value: 'PF', label: 'Pessoa física' },
  { value: 'PJ', label: 'Pessoa jurídica' },
] as const;

function createFormatterMask(formatter: (value: unknown) => string): MaskitoOptions {
  const normalizeInput = (element: MaskitoElement): void => {
    if (formattingMaskedElements.has(element)) {
      return;
    }

    const formatted = formatter(element.value);

    if (element.value === formatted) {
      return;
    }

    formattingMaskedElements.add(element);

    try {
      maskitoUpdateElement(element, {
        value: formatted,
        selection: [formatted.length, formatted.length],
      });
    } finally {
      formattingMaskedElements.delete(element);
    }
  };

  return {
    mask: /^.*$/,
    plugins: [
      maskitoEventHandler('input', normalizeInput),
      maskitoEventHandler('blur', normalizeInput),
      maskitoEventHandler('focus', normalizeInput),
    ],
  };
}

function onlyDigits(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/\D/g, '')
    .slice(0, maxLength);
}

export function formatCpfCnpj(value: unknown): string {
  const digits = onlyDigits(value, 14);

  if (digits.length > 11) {
    return joinParts([
      digits.slice(0, 2),
      digits.slice(2, 5),
      digits.slice(5, 8),
      digits.slice(8, 12),
      digits.slice(12, 14),
    ], ['.', '.', '/', '-']);
  }

  return joinParts([
    digits.slice(0, 3),
    digits.slice(3, 6),
    digits.slice(6, 9),
    digits.slice(9, 11),
  ], ['.', '.', '-']);
}

export function formatPhone(value: unknown): string {
  const digits = onlyDigits(value, 11);
  const areaCode = digits.slice(0, 2);
  const firstPartLength = digits.length > 10 ? 7 : 6;
  const firstPart = digits.slice(2, firstPartLength);
  const secondPart = digits.slice(firstPartLength, 11);

  if (!areaCode) {
    return '';
  }

  let formatted = `(${areaCode}`;

  if (areaCode.length === 2) {
    formatted += ')';
  }

  if (firstPart) {
    formatted += ` ${firstPart}`;
  }

  if (secondPart) {
    formatted += `-${secondPart}`;
  }

  return formatted;
}

export function formatZipCode(value: unknown): string {
  const digits = onlyDigits(value, 8);

  if (digits.length <= 5) {
    return digits;
  }

  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function joinParts(parts: string[], separators: string[]): string {
  return parts.reduce((result, part, index) => {
    if (!part) {
      return result;
    }

    const separator = result && separators[index - 1] ? separators[index - 1] : '';
    return `${result}${separator}${part}`;
  }, '');
}

export const DOCUMENT_MASK = createFormatterMask(formatCpfCnpj);
export const PHONE_MASK = createFormatterMask(formatPhone);
export const ZIP_CODE_MASK = createFormatterMask(formatZipCode);
