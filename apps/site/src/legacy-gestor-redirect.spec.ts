import { legacyGestorRedirect } from './legacy-gestor-redirect';

describe('legacyGestorRedirect', () => {
  function redirect(path: string) {
    return legacyGestorRedirect(new URL(path, 'https://megaequip.com.br'))?.href;
  }

  it('sends the old public login and restricted area to the gestor root', () => {
    expect(redirect('/gestor/login')).toBe('https://gestor.megaequip.com.br/');
    expect(redirect('/area-restrita')).toBe('https://gestor.megaequip.com.br/');
  });

  it('keeps the deep link and query without changing the public catalog', () => {
    expect(redirect('/gestor/contratos/novo?customerId=25')).toBe(
      'https://gestor.megaequip.com.br/contratos/novo?customerId=25',
    );
    expect(redirect('/gestor/produtos')).toBe('https://gestor.megaequip.com.br/equipamentos');
    expect(redirect('/equipamentos')).toBeUndefined();
  });

  it('keeps the redirect on the configured host', () => {
    const url = new URL('https://megaequip.com.br/gestor//other.example');
    expect(legacyGestorRedirect(url)?.hostname).toBe('gestor.megaequip.com.br');
  });
});
