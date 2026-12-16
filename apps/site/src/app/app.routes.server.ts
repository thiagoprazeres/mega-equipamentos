import { RenderMode, ServerRoute } from '@angular/ssr';
export const serverRoutes: ServerRoute[] = [
  {
    path: 'equipamentos',
    renderMode: RenderMode.Server,
  },
  {
    path: 'equipamentos/:categoriaSlug/:slug',
    renderMode: RenderMode.Server,
  },
  {
    path: 'equipamentos/:slug',
    renderMode: RenderMode.Server,
  },
  {
    // Conteúdo só do navegador (carrinho salvo no localStorage).
    path: 'meu-orcamento',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
