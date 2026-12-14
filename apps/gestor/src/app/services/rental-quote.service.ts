import { Injectable, inject } from '@angular/core';

import type { Lead } from '../interfaces/lead';
import type { StaffUser } from '../interfaces/staff-user';
import type { RentalBillingPeriod, RentalContract } from '../interfaces/rental-contract';
import type { RentalQuote, RentalQuoteItem, RentalQuoteStatus } from '../interfaces/rental-quote';
import { GestorApiService } from './gestor-api.service';

export interface RentalQuoteEditorInput {
  id?: number;
  lead?: Lead | null;
  leadName: string;
  leadDocument?: string;
  leadEmail?: string;
  leadPhone?: string;
  leadAddress?: string;
  leadCity?: string;
  leadState?: string;
  seller?: StaffUser | null;
  billingPeriod: RentalBillingPeriod;
  rentalPeriodCount: number;
  startDate: string;
  validUntil?: string;
  deliveryAddress?: string;
  worksiteAddress?: string;
  notes?: string;
  status: RentalQuoteStatus;
  items: RentalQuoteItem[];
  shippingCents?: number;
  discountCents?: number;
  surchargeCents?: number;
}

@Injectable({ providedIn: 'root' })
export class RentalQuoteService {
  private readonly api = inject(GestorApiService);

  async listQuotes(): Promise<RentalQuote[]> {
    return this.api.request<RentalQuote[]>('/rental-quotes');
  }

  async saveQuote(input: RentalQuoteEditorInput): Promise<RentalQuote> {
    return this.api.request<RentalQuote>('/rental-quotes', {
      method: 'POST',
      body: input,
    });
  }

  async convertToContract(id: number, customerId?: number): Promise<RentalContract> {
    return this.api.request<RentalContract>(`/rental-quotes/${id}/convert-to-contract`, {
      method: 'POST', body: customerId ? { customerId } : {},
    });
  }

  async setStatus(id: number, status: RentalQuoteStatus): Promise<RentalQuote> {
    return this.api.request<RentalQuote>(`/rental-quotes/${id}/status`, { method: 'PATCH', body: { status } });
  }

  async renew(id: number): Promise<RentalQuote> {
    return this.api.request<RentalQuote>(`/rental-quotes/${id}/renew`, { method: 'POST' });
  }

  async duplicate(id: number): Promise<RentalQuote> {
    return this.api.request<RentalQuote>(`/rental-quotes/${id}/duplicate`, { method: 'POST' });
  }

  async expireOverdue(): Promise<{ expired: number }> {
    return this.api.request<{ expired: number }>('/rental-quotes/expire-overdue', { method: 'POST' });
  }
}
