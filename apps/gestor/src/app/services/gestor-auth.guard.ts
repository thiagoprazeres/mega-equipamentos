import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { homeRouteForRole, type GestorPermission } from '../../gestor-permissions';
import { AuthService } from './auth.service';
import { StaffAccessService } from './staff-access.service';

export const gestorAuthGuard: CanActivateFn = async (route, state) => {
  const platformId = inject(PLATFORM_ID);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const router = inject(Router);
  const authService = inject(AuthService);
  const staffAccess = inject(StaffAccessService);
  const session = await authService.getAdminSession();

  if (!session) {
    return router.createUrlTree(['/login'], {
      queryParams: state.url === '/' ? {} : { next: state.url },
    });
  }

  const permission = route.data['permission'] as GestorPermission | undefined;

  if (!permission) {
    return true;
  }

  const role = await staffAccess.load();

  if (!role) {
    return false;
  }

  return staffAccess.can(permission) ? true : router.createUrlTree([homeRouteForRole(role)]);
};
