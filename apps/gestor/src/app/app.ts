import { Component, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { LucideDynamicIcon, LucideMenu as Menu, LucideUserRound as UserRound } from "@lucide/angular";
import { filter } from 'rxjs';
import { GestorNavComponent } from './components/gestor-nav/gestor-nav';

const COLLAPSED_KEY = 'mega.nav.collapsed';
const readCollapsed = (): boolean => {
  try { return localStorage.getItem(COLLAPSED_KEY) === 'true'; } catch { return false; }
};

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(document:keydown.escape)': 'mobileOpen.set(false)' },
  imports: [GestorNavComponent, RouterOutlet, LucideDynamicIcon]
})
export class App {
  protected readonly title = signal('mega-gestor-rental');
  protected readonly isAuthPage = signal(true);
  protected readonly collapsed = signal(readCollapsed());
  protected readonly mobileOpen = signal(false);
  protected readonly Menu = Menu;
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

  protected toggleMenu(): void {
    if (window.matchMedia('(max-width: 1023px)').matches) {
      this.mobileOpen.update((open) => !open);
      return;
    }
    this.collapsed.update((value) => !value);
    try { localStorage.setItem(COLLAPSED_KEY, String(this.collapsed())); } catch {}
  }

  private updateLayoutForUrl(url: string): void {
    const path = url.split(/[?#]/)[0];
    const isLoginRoute = path === '/login';

    this.isAuthPage.set(isLoginRoute);
  }
}
