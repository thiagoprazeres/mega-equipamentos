import type { CatalogStatus } from '../../../../../packages/catalogo/equipamento';

export interface Customer {
  isCustomer?: boolean;
  contacts?: {id:number; name:string}[];
  personType?: 'PF' | 'PJ' | null;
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
  notes?: string;
  status?: CatalogStatus;
  createdAt?: string;
  updatedAt?: string;
  /** Resumo comercial, presente só na lista de clientes. */
  lastContractOn?: string | null;
  contractCount?: number;
  activeContracts?: number;
  openCents?: number;
  overdueCents?: number;
  situation?: CustomerSituation;
}

export type CustomerSituation = 'ativo' | 'inativo' | 'sem-contrato';
