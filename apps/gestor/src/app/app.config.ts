import {
  ApplicationConfig,
  DEFAULT_CURRENCY_CODE,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import localePt from '@angular/common/locales/pt';
import { registerLocaleData } from '@angular/common';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { MegaPreset } from './theme/mega-preset';

import { routes } from './app.routes';

registerLocaleData(localePt, 'pt-BR');

declare const PRIMEUI_LICENSE: string | undefined;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    providePrimeNG({
      license: typeof PRIMEUI_LICENSE === 'undefined' ? undefined : PRIMEUI_LICENSE,
      theme: {
        preset: MegaPreset,
        options: { darkModeSelector: false, cssLayer: { name: 'primeng', order: 'theme, base, primeng, components, utilities' } },
      },
    }),
    provideRouter(
      routes,
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'enabled',
      })
    ),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    { provide: DEFAULT_CURRENCY_CODE, useValue: 'BRL' },
  ],
};
