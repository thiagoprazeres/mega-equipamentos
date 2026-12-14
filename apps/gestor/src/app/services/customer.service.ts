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

export type TimelineKind = 'lead' | 'quote' | 'contract' | 'charge' | 'receivable';
export interface TimelineEvent {
  kind: TimelineKind; id: number; date: string | null; status: string; cents: number | null;
  number: string | null; until: string | null; detail: string;
}
export interface PersonLink {
  id: number; nome: string; personType: 'PF' | 'PJ' | null; isCustomer: boolean; phone: string | null; role: string;
}
export interface CustomerTimeline {
  links: PersonLink[];
  customer: Customer; rentedCents: number; firstContractOn: string | null; events: TimelineEvent[];
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly api = inject(GestorApiService);

  listPeople(): Promise<Customer[]> {
    return this.api.request<Customer[]>('/customers?people=1&includeArchived=1');
  }

  personLinks(id: number): Promise<PersonLink[]> {
    return this.api.request<PersonLink[]>(`/customers/${id}/links`);
  }

  linkPerson(id: number, otherId: number, role: string): Promise<PersonLink[]> {
    return this.api.request<PersonLink[]>(`/customers/${id}/links`, { method: 'POST', body: { otherId, role } });
  }

  unlinkPerson(id: number, otherId: number): Promise<PersonLink[]> {
    return this.api.request<PersonLink[]>(`/customers/${id}/links?other=${otherId}`, { method: 'DELETE' });
  }

  async listCustomers(includeArchived = false): Promise<Customer[]> {
    return this.api.request<Customer[]>(`/customers${includeArchived ? '?includeArchived=1' : ''}`);
  }

  getTimeline(id: number): Promise<CustomerTimeline> {
    return this.api.request<CustomerTimeline>(`/customers/${id}/timeline`);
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
