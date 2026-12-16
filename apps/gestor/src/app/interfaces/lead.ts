import type { CatalogStatus } from '../../../../../packages/catalogo/equipamento';
import type { RentalQuoteStatus } from './rental-quote';

export type LeadOrigin =
  | 'indicacao'
  | 'google'
  | 'instagram'
  | 'facebook'
  | 'visita_comercial'
  | 'ligacao_comercial'
  | 'cliente'
  | 'loja'
  | 'whatsapp'
  | 'site';

// Persisted values also appear in the reconciled spreadsheet import.
export const LEAD_STAGES = ['Novo', 'Orçamento enviado', 'Fechado', 'Perdido'] as const;
export type LeadStage = typeof LEAD_STAGES[number];
export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  Novo: 'Entrada', 'Orçamento enviado': 'Proposta enviada', Fechado: 'Ganho', Perdido: 'Perdido',
};
/** Etapas antigas, que ainda aparecem no histórico de movimentações. */
const LEGACY_STAGE_LABELS: Record<string, string> = {
  'Em contato': 'Qualificação', 'Negociação': 'Negociação', 'Sem retorno': 'Aguardando retorno',
};
export const LEAD_STAGE_OPTIONS = LEAD_STAGES.map(value => ({ value, label: LEAD_STAGE_LABELS[value] }));
export function isLeadStage(value: unknown): value is LeadStage {
  return LEAD_STAGES.some(stage => stage === value);
}
export function leadStageLabel(value?: string | null): string {
  if (isLeadStage(value)) return LEAD_STAGE_LABELS[value];
  return (value && LEGACY_STAGE_LABELS[value]) || value || LEAD_STAGE_LABELS.Novo;
}
export function isClosedLead(stage?: string): boolean {
  return stage === 'Fechado' || stage === 'Perdido';
}
export const LEAD_LOSS_REASONS = ['Preço', 'Indisponibilidade', 'Prazo', 'Sem retorno', 'Desistência', 'Outro'];
export interface LeadMovement { stage: string; at: string }

export interface Lead {
  isCustomer?: boolean;
  contactId?: number;
  personType?: 'PF' | 'PJ' | null;
  equipmentIds?: number[];
  contactName?: string;
  history?: {
    sheetName: string; sourceRow: number; batchId: string; negotiationKey: string;
    originalInterest: string; originalOwner: string; originalReference: string; originalAmountCents: number | null;
    originalAttendedDate: string; originalClosedDate: string; originalStage: string;
    confirmedQuote: string | null; confirmedContract: string | null;
  } | null;
  stage?: string;
  followUpOn?: string;
  lossReason?: string;
  movements?: LeadMovement[];
  attendedOn?: string;
  closedOn?: string;
  ownerId?: number;
  ownerName?: string;
  equipmentId?: number;
  equipmentName?: string;
  nextAction?: string;
  documents?: {
    quoteId?: number;
    quoteNumber: string;
    totalCents: number;
    quoteStatus?: RentalQuoteStatus;
    validUntil?: string | null;
    /** Orçamento gerado pelo site. */
    fromSite?: boolean;
    contractNumber: string | null;
  }[];
  id: number;
  nome: string;
  document?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  zipCode?: string;
  address?: string;
  city?: string;
  state?: string;
  origin: LeadOrigin;
  interestCategoryId?: number;
  interestCategoryIds?: number[];
  interestCategoryName?: string;
  notes?: string;
  customerId?: number;
  status?: CatalogStatus;
  createdAt?: string;
  updatedAt?: string;
}

export const LEAD_ORIGIN_OPTIONS: Array<{ value: LeadOrigin; label: string }> = [
  { value: 'indicacao', label: 'INDICAÇÃO' },
  { value: 'google', label: 'GOOGLE' },
  { value: 'instagram', label: 'INSTAGRAM' },
  { value: 'facebook', label: 'FACEBOOK' },
  { value: 'visita_comercial', label: 'VISITA COMERCIAL' },
  { value: 'ligacao_comercial', label: 'LIGAÇÃO COMERCIAL' },
  { value: 'cliente', label: 'CLIENTE' },
  { value: 'loja', label: 'LOJA' },
  { value: 'whatsapp', label: 'WHATSAPP' },
  { value: 'site', label: 'SITE' },
];

export function leadOriginLabel(origin?: LeadOrigin): string {
  return LEAD_ORIGIN_OPTIONS.find((option) => option.value === origin)?.label ?? 'WHATSAPP';
}
