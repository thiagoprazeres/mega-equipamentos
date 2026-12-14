import { Injectable, inject } from '@angular/core';

import type { Customer } from '../interfaces/customer';
import type { CatalogStatus } from '../../../../../packages/catalogo/equipamento';
import { GestorApiService } from './gestor-api.service';

export interface CustomerEditorInput {
  personType?: Customer['personType'];
  id?: number;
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
}

export interface DuplicateSide {
  id: number; nome: string; document: string; phone: string; whatsapp: string; email: string;
  city: string; state: string; isCustomer: boolean; createdAt: string; contracts: number; leads: number; quotes: number;
}
export interface DuplicatePair { reason: 'documento' | 'telefone' | 'nome'; keep: DuplicateSide; drop: DuplicateSide }

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly api = inject(GestorApiService);

  listPeople(): Promise<Customer[]> {
    return this.api.request<Customer[]>('/customers?people=1&includeArchived=1');
  }

  async listCustomers(includeArchived = false): Promise<Customer[]> {
    return this.api.request<Customer[]>(`/customers${includeArchived ? '?includeArchived=1' : ''}`);
  }

  listDuplicates(): Promise<DuplicatePair[]> {
    return this.api.request<DuplicatePair[]>('/customers/duplicates');
  }

  async mergePeople(keepId: number, dropId: number): Promise<void> {
    await this.api.request('/customers/duplicates/merge', { method: 'POST', body: { keepId, dropId } });
  }

  async markDistinct(aId: number, bId: number): Promise<void> {
    await this.api.request('/customers/duplicates/distinct', { method: 'POST', body: { aId, bId } });
  }

  async saveCustomer(input: CustomerEditorInput): Promise<Customer> {
    return this.api.request<Customer>('/customers', { method: 'POST', body: input });
  }

  async archiveCustomer(id: number): Promise<void> {
    await this.updateCustomerStatus(id, 'archived');
  }

  async restoreCustomer(id: number): Promise<void> {
    await this.updateCustomerStatus(id, 'active');
  }

  private async updateCustomerStatus(id: number, status: CatalogStatus): Promise<void> {
    await this.api.request(`/customers/${id}/status`, { method: 'PATCH', body: { status } });
  }
}
