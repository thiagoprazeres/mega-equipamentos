import { Injectable, inject, signal } from '@angular/core';
import { GestorApiService } from './gestor-api.service';
import { StaffAccessService } from './staff-access.service';

@Injectable({providedIn:'root'})
export class ReviewCount {
  private readonly api = inject(GestorApiService);
  private readonly access = inject(StaffAccessService);
  readonly count = signal(0);

  refresh() {
    void this.access.load().then((role) => {
      if (!role || !this.access.can('finance.read')) {
        this.count.set(0);
        return;
      }

      return this.api.request<number>('/receivables/count')
        .then(count => this.count.set(count)).catch(() => this.count.set(0));
    });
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
