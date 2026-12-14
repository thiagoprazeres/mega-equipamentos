import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import type { Translation } from 'primeng/api';

export const megaPrimeTheme = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#ecf9fa',
      100: '#d1f1f3',
      200: '#a7e4e9',
      300: '#71d1da',
      400: '#35b4c3',
      500: '#0e8b9d',
      600: '#087586',
      700: '#075e70',
      800: '#0b4c5d',
      900: '#0e3e4d',
      950: '#092a36',
    },
    colorScheme: {
      light: {
        primary: { color: '{primary.700}', hoverColor: '{primary.800}', activeColor: '{primary.900}', contrastColor: '#ffffff' },
        highlight: { background: '{primary.50}', focusBackground: '{primary.100}', color: '{primary.800}', focusColor: '{primary.900}' },
        text: { color: '#14283a', mutedColor: '#506376' },
      },
    },
  },
});

export const megaPrimeTranslation: Translation = {
  aria: {
    firstPageLabel: 'Primeira página',
    lastPageLabel: 'Última página',
    nextPageLabel: 'Próxima página',
    previousPageLabel: 'Página anterior',
    pageLabel: 'Página {page}',
    rowsPerPageLabel: 'Itens por página',
    jumpToPageDropdownLabel: 'Ir para a página',
    close: 'Fechar',
  },
};
