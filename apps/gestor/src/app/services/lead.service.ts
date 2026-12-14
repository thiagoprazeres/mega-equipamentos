import { Injectable, inject } from '@angular/core';

import type { CatalogStatus } from '../../../../../packages/catalogo/equipamento';
import type { Lead, LeadOrigin } from '../interfaces/lead';
import { GestorApiService } from './gestor-api.service';

export interface LeadStageInput extends Pick<Lead, 'closedOn' | 'followUpOn' | 'lossReason'> {
  stage: string;
  expectedStage?: string;
}

export interface LeadEditorInput extends Pick<Lead, 'stage' | 'attendedOn' | 'closedOn' | 'ownerId' | 'equipmentId' | 'followUpOn' | 'lossReason'> {
  expectedStage?: string;
  id?: number;
  nome: string;
  contactName?: string;
  contactId?: number | null;
  personType?: Lead['personType'];
  equipmentIds?: number[];
  document?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  zipCode?: string;
  address?: string;
  city?: string;
  state?: string;
  origin: LeadOrigin;
  interestCategoryId?: number | null;
  notes?: string;
  customerId?: number;
  status?: CatalogStatus;
}

@Injectable({ providedIn: 'root' })
export class LeadService {
  private readonly api = inject(GestorApiService);

  async listLeads(includeArchived = false): Promise<Lead[]> {
    return this.api.request<Lead[]>(`/leads${includeArchived ? '?includeArchived=1' : ''}`);
  }

  async saveLead(input: LeadEditorInput): Promise<Lead> {
    return this.api.request<Lead>('/leads', { method: 'POST', body: input });
  }

  async archiveLead(id: number): Promise<void> {
    await this.updateLeadStatus(id, 'archived');
  }

  closeStale(): Promise<{ closed: number }> {
    return this.api.request<{ closed: number }>('/leads/close-stale', { method: 'POST', body: {} });
  }

  async moveLead(id: number, input: LeadStageInput): Promise<Lead> {
    return this.api.request<Lead>(`/leads/${id}/stage`, { method: 'PATCH', body: input });
  }

  async restoreLead(id: number): Promise<void> {
    await this.updateLeadStatus(id, 'active');
  }

  private async updateLeadStatus(id: number, status: CatalogStatus): Promise<void> {
    await this.api.request(`/leads/${id}/status`, { method: 'PATCH', body: { status } });
  }
}
