import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideBox as Box,
  LucideExternalLink as ExternalLink,
  LucideFilePenLine as FilePenLine,
  LucideFileText as FileText,
  LucideLockKeyhole as LockKeyhole,
  LucideShieldCheck as ShieldCheck,
  LucideUserRound as UserRound,
  LucideDynamicIcon,
} from "@lucide/angular";

import { AuthService } from '../../services/auth.service';

const LOGIN_DESTINATION_KEY = 'gestor-login-destination';

@Component({
  selector: 'app-gestor-login',
  standalone: true,
  imports: [CommonModule, LucideDynamicIcon],
  templateUrl: './gestor-login.html',
})
export class GestorLoginPage implements OnInit {
  protected readonly Box = Box;
  protected readonly ExternalLink = ExternalLink;
  protected readonly FilePenLine = FilePenLine;
  protected readonly FileText = FileText;
  protected readonly LockKeyhole = LockKeyhole;
  protected readonly ShieldCheck = ShieldCheck;
  protected readonly UserRound = UserRound;

  protected loading = false;
  protected errorMessage = '';

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {}

  async ngOnInit() {
    this.errorMessage = '';
    const hasOAuthCallback = this.hasOAuthCallbackParams();
    this.loading = hasOAuthCallback;

    try {
      const session = hasOAuthCallback
        ? await this.authService.handleOAuthRedirect()
        : await withTimeout(this.authService.handleOAuthRedirect(), 3500);

      if (session) {
        const next = this.getDestination();
        sessionStorage.removeItem(LOGIN_DESTINATION_KEY);
        void this.router.navigateByUrl(next, { replaceUrl: true });
        return;
      }

      this.loading = false;
    } catch (error) {
      if (error instanceof Error && error.message === 'LOGIN_SESSION_CHECK_TIMEOUT') {
        return;
      }

      this.errorMessage =
        error instanceof Error && error.message
          ? error.message
          : 'Não foi possível concluir o login com Google. Tente novamente.';
      this.loading = false;
    }
  }

  protected async signInWithGoogle() {
    if (this.loading) {
      return;
    }

    this.loading = true;
    this.errorMessage = '';

    try {
      sessionStorage.setItem(LOGIN_DESTINATION_KEY, this.getDestination(false));
      await withTimeout(this.authService.signInWithGoogle(), 10000);
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message && error.message !== 'LOGIN_SESSION_CHECK_TIMEOUT'
          ? error.message
          : 'Não foi possível entrar com Google. Tente novamente.';
      this.loading = false;
    }
  }

  private getDestination(useSaved = true): string {
    const next = this.route.snapshot.queryParamMap.get('next')
      ?? (useSaved ? sessionStorage.getItem(LOGIN_DESTINATION_KEY) : null);
    return next && /^\/(?![/\\])/.test(next) ? next : '/';
  }

  private hasOAuthCallbackParams(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }

    const url = new URL(window.location.href);

    return (
      url.searchParams.has('code') ||
      url.searchParams.has('error') ||
      url.searchParams.has('error_code') ||
      url.searchParams.has('error_description')
    );
  }
}

function withTimeout<Result>(promise: Promise<Result>, timeoutMs: number): Promise<Result> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error('LOGIN_SESSION_CHECK_TIMEOUT'));
    }, timeoutMs);

    promise.then(
      (result) => {
        clearTimeout(timeoutId);
        resolve(result);
      },
      (error) => {
        clearTimeout(timeoutId);
        reject(error);
      }
    );
  });
}
