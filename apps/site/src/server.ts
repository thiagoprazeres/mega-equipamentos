import { AngularAppEngine, createRequestHandler } from '@angular/ssr';
import { getAllowedHosts, getContext } from '@netlify/angular-runtime/app-engine';

import { legacyGestorRedirect } from './legacy-gestor-redirect';

const angularAppEngine = new AngularAppEngine({
  allowedHosts: ['megaequip.com.br', ...(process.env['NETLIFY'] === 'true' ? getAllowedHosts() : [])],
});

export async function netlifyAppEngineHandler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const gestorDestination = legacyGestorRedirect(url);
  if (gestorDestination) {
    return Response.redirect(gestorDestination, 302);
  }

  if (pathname === '/.well-known/ard.json' || pathname === '/.well-known/ai-catalog.json') {
    return new Response(null, { status: 404 });
  }

  const context = getContext();

  // Example API endpoints can be defined here.
  // Uncomment and define endpoints as necessary.
  // const pathname = new URL(request.url).pathname;
  // if (pathname === '/api/hello') {
  //   return Response.json({ message: 'Hello from the API' });
  // }

  const result = await angularAppEngine.handle(request, context);
  return result || new Response('Not found', { status: 404 });
}

/**
 * The request handler used by the Angular CLI (dev-server and during build).
 */
export const reqHandler = createRequestHandler(netlifyAppEngineHandler);
