import { Injectable, inject } from '@angular/core';
import type { DashboardSummary } from '../interfaces/dashboard-summary';
import { GestorApiService } from './gestor-api.service';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly api = inject(GestorApiService);

  summary(): Promise<DashboardSummary> {
    return this.api.request<DashboardSummary>('/dashboard');
  }
}
