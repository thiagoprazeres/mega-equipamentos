import { Injectable, inject, signal } from '@angular/core';
import { GestorApiService } from './gestor-api.service';

@Injectable({providedIn:'root'})
export class ReviewCount {
  private readonly api = inject(GestorApiService);
  readonly count = signal(0);

  refresh() {
    void this.api.request<number>('/receivables/count')
      .then(count => this.count.set(count)).catch(() => this.count.set(0));
  }
}

/** Atendimentos que pedem ação hoje (badge do menu). */
@Injectable({providedIn:'root'})
export class LeadAttentionCount {
  private readonly api = inject(GestorApiService);
  readonly count = signal(0);

  refresh() {
    void this.api.request<number>('/leads/attention-count')
      .then(count => this.count.set(count)).catch(() => this.count.set(0));
  }
}
