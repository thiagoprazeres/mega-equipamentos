import type { PedidoEnviado } from './mensagem';

export const ENDPOINT = '/.netlify/functions/solicitar-orcamento';

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id?: string): void;
}

function turnstileApi(): TurnstileApi | undefined {
  return (globalThis as { turnstile?: TurnstileApi }).turnstile;
}

/**
 * Turnstile carregado só quando o formulário aparece e só se o servidor tiver
 * chave. Sem chave o envio segue só com honeypot e tempo mínimo.
 */
export class TurnstileWidget {
  token = '';
  private id = '';

  /** Resolve true se o Turnstile foi ativado. */
  async setup(hostId: string, onEnabled: () => void): Promise<boolean> {
    try {
      const response = await fetch(ENDPOINT, { cache: 'no-store' });
      const { turnstileSiteKey } = (await response.json()) as { turnstileSiteKey?: string };
      if (!turnstileSiteKey) return false;
      onEnabled();
      await new Promise<void>((resolve, reject) => {
        if (turnstileApi()) return resolve();
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('turnstile'));
        document.head.appendChild(script);
      });
      // O host aparece no próximo ciclo de renderização.
      await new Promise((resolve) => setTimeout(resolve));
      const host = document.getElementById(hostId);
      if (!host) return true;
      this.id = turnstileApi()!.render(host, {
        sitekey: turnstileSiteKey,
        language: 'pt-br',
        callback: (token: string) => (this.token = token),
        'expired-callback': () => (this.token = ''),
      });
      return true;
    } catch {
      // Sem Turnstile o servidor recusa o envio e a mensagem orienta o visitante.
      return false;
    }
  }

  reset() {
    this.token = '';
    if (this.id) turnstileApi()?.reset(this.id);
  }
}

export interface RespostaEnvio {
  ok: true;
  quoteNumber?: string;
  quoteUrl?: string;
  totalCents?: number;
  validUntil?: string;
}

/** Grava o pedido no Gestor. Lança Error com mensagem para o visitante. */
export async function enviarPedido(payload: Record<string, unknown>): Promise<RespostaEnvio> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Sem conexão. Verifique a internet e tente de novo.');
  }
  const data = (await response.json().catch(() => ({}))) as Partial<RespostaEnvio> & { error?: string };
  if (!response.ok) throw new Error(data.error || 'Não foi possível enviar agora.');
  return {
    ok: true,
    quoteNumber: typeof data.quoteNumber === 'string' ? data.quoteNumber : undefined,
    quoteUrl: typeof data.quoteUrl === 'string' ? absoluteUrl(data.quoteUrl) : undefined,
    totalCents: typeof data.totalCents === 'number' ? data.totalCents : undefined,
    validUntil: typeof data.validUntil === 'string' ? data.validUntil : undefined,
  };
}

function absoluteUrl(path: string): string {
  return path.startsWith('/') ? `${location.origin}${path}` : path;
}

export function toEnviado(nome: string, resposta: RespostaEnvio): PedidoEnviado {
  return { nome, ...resposta };
}
