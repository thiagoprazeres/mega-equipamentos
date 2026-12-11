import { Component, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { LucideExternalLink as ExternalLink, LucideDynamicIcon, LucidePanelLeftOpen as PanelLeftOpen, LucideShieldCheck as ShieldCheck, LucideUserRound as UserRound } from "@lucide/angular";
import { filter } from 'rxjs';
import { GestorNavComponent } from './components/gestor-nav/gestor-nav';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
  imports: [GestorNavComponent, RouterLink, RouterOutlet, LucideDynamicIcon]
})
export class App {
  protected readonly title = signal('mega-gestor-rental');
  protected readonly isAuthPage = signal(true);
  protected readonly ExternalLink = ExternalLink;
  protected readonly PanelLeftOpen = PanelLeftOpen;
  protected readonly ShieldCheck = ShieldCheck;
  protected readonly UserRound = UserRound;

  constructor(private readonly router: Router) {
    this.updateLayoutForUrl(this.router.url);

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe((event) => this.updateLayoutForUrl(event.urlAfterRedirects));
  }

  private updateLayoutForUrl(url: string): void {
    const path = url.split(/[?#]/)[0];
    const isLoginRoute = path === '/area-restrita' || path === '/gestor/login';

    this.isAuthPage.set(isLoginRoute);
  }
}
