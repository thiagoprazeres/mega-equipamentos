import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  UrlTree,
} from '@angular/router';

import { roleCan, type GestorPermission } from '../../gestor-permissions';
import { AuthService } from './auth.service';
import { gestorAuthGuard } from './gestor-auth.guard';
import { StaffAccessService } from './staff-access.service';

describe('gestorAuthGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        provideRouter([]),
        { provide: AuthService, useValue: { getAdminSession: async () => ({}) } },
        {
          provide: StaffAccessService,
          useValue: {
            load: async () => 'vendedor',
            can: (permission: GestorPermission) => roleCan('vendedor', permission),
          },
        },
      ],
    });
  });

  function check(permission: GestorPermission): Promise<boolean | UrlTree> {
    const route = { data: { permission } } as unknown as ActivatedRouteSnapshot;
    const state = { url: '/financeiro' } as RouterStateSnapshot;
    return TestBed.runInInjectionContext(() => gestorAuthGuard(route, state)) as Promise<
      boolean | UrlTree
    >;
  }

  it('autoriza uma permissão concedida ao papel', async () => {
    await expectAsync(check('leads.read')).toBeResolvedTo(true);
  });

  it('redireciona uma permissão negada para a rota inicial do papel', async () => {
    const result = await check('finance.read');
    expect(result instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/leads');
  });
});
