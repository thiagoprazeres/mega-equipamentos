import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { App } from './app';
import { routes } from './app.routes';

@Component({
  standalone: true,
  template: '',
})
class EmptyRouteComponent {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: '', component: EmptyRouteComponent },
          { path: 'login', component: EmptyRouteComponent },
          routes.find((route) => route.matcher)!,
          { path: 'equipamentos', component: EmptyRouteComponent },
          { path: 'equipamentos/:id/editar', component: EmptyRouteComponent },
          { path: 'contratos/novo', component: EmptyRouteComponent },
        ]),
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the restricted shell without public site chrome', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/equipamentos');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-header')).toBeNull();
    expect(compiled.querySelector('app-footer')).toBeNull();
    expect(compiled.querySelector('app-whats-app-button')).toBeNull();
    expect(compiled.querySelector('[data-testid="restricted-header"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="restricted-footer"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="restricted-drawer"]')).not.toBeNull();
    expect(compiled.querySelector('app-gestor-nav')).not.toBeNull();
  });

  it('should render the login route without either shell', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/login');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-header')).toBeNull();
    expect(compiled.querySelector('app-footer')).toBeNull();
    expect(compiled.querySelector('[data-testid="restricted-drawer"]')).toBeNull();
  });

  it('should preserve the OAuth query on the old login route', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/gestor/login?code=test-code');
    expect(router.url).toBe('/login?code=test-code');
  });

  it('should preserve the equipment id when redirecting an old edit link', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/gestor/equipamentos/25/editar');
    expect(router.url).toBe('/equipamentos/25/editar');
  });

  it('should preserve the query and fragment of a legacy contract link', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/gestor/contratos/novo?customerId=25#dados');
    expect(router.url).toBe('/contratos/novo?customerId=25#dados');
  });

  it('should redirect the legacy gestor root and product list', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/gestor');
    expect(router.url).toBe('/');
    await router.navigateByUrl('/gestor/produtos');
    expect(router.url).toBe('/equipamentos');
  });
});
