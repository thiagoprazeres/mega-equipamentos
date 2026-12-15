import { Injectable, inject, signal } from '@angular/core';

import {
  roleCan,
  type GestorPermission,
  type GestorRole,
} from '../../gestor-permissions';
import { GestorApiService } from './gestor-api.service';

interface GestorSessionResponse {
  role: GestorRole;
}

@Injectable({ providedIn: 'root' })
export class StaffAccessService {
  private readonly api = inject(GestorApiService);
  private readonly currentRole = signal<GestorRole | null>(null);
  private pending: Promise<GestorRole | null> | null = null;

  readonly role = this.currentRole.asReadonly();

  async load(): Promise<GestorRole | null> {
    const role = this.currentRole();

    if (role) {
      return role;
    }

    this.pending ??= this.api
      .request<GestorSessionResponse>('/me')
      .then((session) => {
        this.currentRole.set(session.role);
        return session.role;
      })
      .catch(() => null)
      .finally(() => {
        this.pending = null;
      });

    return this.pending;
  }

  clear(): void {
    this.currentRole.set(null);
    this.pending = null;
  }

  can(permission: GestorPermission): boolean {
    const role = this.currentRole();
    return role ? roleCan(role, permission) : false;
  }
}
