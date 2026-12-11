import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Session } from '@supabase/supabase-js';
import {
  LucideArrowLeft as ArrowLeft,
  LucideBadgeCheck as BadgeCheck,
  LucideExternalLink as ExternalLink,
  LucideLogOut as LogOut,
  LucideMail as Mail,
  LucidePhone as Phone,
  LucideShieldCheck as ShieldCheck,
  LucideUserRound as UserRound,
  LucideDynamicIcon,
} from "@lucide/angular";

import type { StaffUser, StaffUserRole } from '../../interfaces/staff-user';
import { AuthService } from '../../services/auth.service';
import { StaffUserService } from '../../services/staff-user.service';

@Component({
  selector: 'app-gestor-perfil',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideDynamicIcon],
  templateUrl: './gestor-perfil.html',
})
export class GestorPerfilPage implements OnInit {
  protected readonly ArrowLeft = ArrowLeft;
  protected readonly BadgeCheck = BadgeCheck;
  protected readonly ExternalLink = ExternalLink;
  protected readonly LogOut = LogOut;
  protected readonly Mail = Mail;
  protected readonly Phone = Phone;
  protected readonly ShieldCheck = ShieldCheck;
  protected readonly UserRound = UserRound;

  protected loading = true;
  protected signingOut = false;
  protected errorMessage = '';
  protected session: Session | null = null;
  protected staffUser: StaffUser | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly router: Router,
    private readonly staffUserService: StaffUserService
  ) {}

  async ngOnInit() {
    try {
      const session = await this.authService.getAdminSession();
      this.session = session;

      if (!session) {
        void this.router.navigateByUrl('/gestor/login');
        return;
      }

      const users = await this.staffUserService.listUsers(true);
      this.staffUser = this.findCurrentStaffUser(users, session);
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível carregar seu perfil.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  protected get displayName(): string {
    return (
      this.staffUser?.nome ||
      this.metadataValue('full_name') ||
      this.metadataValue('name') ||
      this.session?.user.email ||
      'Usuário'
    );
  }

  protected get displayEmail(): string {
    return this.session?.user.email || this.staffUser?.email || '-';
  }

  protected get avatarUrl(): string {
    return this.metadataValue('avatar_url') || this.metadataValue('picture');
  }

  protected get googleProviderId(): string {
    return this.metadataValue('provider_id') || this.metadataValue('sub') || '-';
  }

  protected value(value?: string | null): string {
    return value?.trim() || '-';
  }

  protected roleLabel(role?: StaffUserRole): string {
    const labels: Record<StaffUserRole, string> = {
      admin: 'Admin',
      vendedor: 'Vendedor',
      operador: 'Operador',
      financeiro: 'Financeiro',
    };

    return role ? labels[role] : '-';
  }

  protected statusLabel(status?: StaffUser['status']): string {
    if (!status) {
      return '-';
    }

    return status === 'archived' ? 'Arquivado' : 'Ativo';
  }

  protected async signOut() {
    if (this.signingOut) {
      return;
    }

    this.signingOut = true;
    this.errorMessage = '';

    try {
      await this.authService.signOut();
      void this.router.navigateByUrl('/gestor/login');
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível sair do sistema.';
      this.signingOut = false;
      this.changeDetector.detectChanges();
    }
  }

  private findCurrentStaffUser(users: StaffUser[], session: Session): StaffUser | null {
    const email = session.user.email?.trim().toLowerCase() ?? '';

    return (
      users.find((user) => user.authUserId && user.authUserId === session.user.id) ??
      users.find((user) => Boolean(email) && user.email?.trim().toLowerCase() === email) ??
      null
    );
  }

  private metadataValue(key: string): string {
    const value = this.session?.user.user_metadata?.[key];

    return typeof value === 'string' ? value.trim() : '';
  }
}
