import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/** Aura com o azul da marca (#004aad) como cor primária. */
export const MegaPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#eef4fd', 100: '#d6e4f8', 200: '#adc8f0', 300: '#7ca5e2', 400: '#3a72c4', 500: '#004aad',
      600: '#003f93', 700: '#00347a', 800: '#002a62', 900: '#002049', 950: '#001431',
    },
  },
});
