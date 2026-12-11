export function legacyGestorRedirect(requestUrl: URL): URL | null {
  const pathname = requestUrl.pathname.replace(/\/+$/, '');
  const destination = new URL('https://gestor.megaequip.com.br/');
  if (
    pathname === '/area-restrita' ||
    pathname === '/gestor' ||
    pathname === '/gestor/login'
  ) {
    destination.pathname = '/';
  } else if (pathname === '/gestor/produtos') {
    destination.pathname = '/equipamentos';
  } else if (pathname.startsWith('/gestor/')) {
    destination.pathname = pathname.slice('/gestor'.length);
  } else {
    return null;
  }

  destination.search = requestUrl.search;
  return destination;
}
