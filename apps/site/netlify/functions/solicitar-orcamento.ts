import type { Handler } from '@netlify/functions';
import { createClient } from '@supabase/supabase-js';

import { DEFAULT_SHIPPING_CENTS } from '../../../../packages/catalogo/prices';
import { getSupabaseUrl } from '../../src/server/runtime-config';
import { validateSolicitacao } from '../../src/app/features/solicitar-orcamento/solicitar-orcamento';

const MAX_BODY_BYTES = 8 * 1024;

/**
 * GET: diz ao formulário se há Turnstile (chave pública).
 * POST: valida anti-spam e grava o atendimento com a chave service_role,
 * que fica só aqui no servidor.
 */
export const handler: Handler = async (event) => {
  const turnstileSiteKey = process.env['TURNSTILE_SITE_KEY']?.trim() || '';
  const turnstileSecret = process.env['TURNSTILE_SECRET_KEY']?.trim() || '';

  if (event.httpMethod === 'GET') {
    return json(200, { turnstileSiteKey: turnstileSecret ? turnstileSiteKey : '' });
  }
  if (event.httpMethod !== 'POST') return json(405, { error: 'Método não permitido.' });

  const body = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : event.body || '';
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) return json(413, { error: 'Pedido muito grande.' });

  let input: unknown;
  try {
    input = JSON.parse(body);
  } catch {
    return json(400, { error: 'Pedido inválido.' });
  }

  const result = validateSolicitacao(input);
  if (!result.ok) {
    // Robô: responde como sucesso para não ensinar a contornar.
    return result.spam ? json(200, { ok: true }) : json(400, { error: result.error });
  }
  const request = result.value;

  if (turnstileSecret) {
    const ip = event.headers['x-nf-client-connection-ip'] || event.headers['x-forwarded-for'] || '';
    if (!(await verifyTurnstile(turnstileSecret, request.turnstileToken, ip))) {
      return json(400, { error: 'Não conseguimos confirmar que você não é um robô. Tente novamente.' });
    }
  }

  const serviceKey = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim();
  if (!serviceKey) return json(503, { error: 'Envio indisponível no momento.' });

  const supabase = createClient(getSupabaseUrl(), serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc('submit_site_quote_request', {
    request: {
      nome: request.nome,
      whatsapp: request.whatsapp,
      email: request.email,
      city: request.city,
      equipmentSlugs: request.equipmentSlugs,
      items: request.items,
      days: request.days,
      startDate: request.startDate,
      pickup: request.pickup,
      categorySlug: request.categorySlug,
      period: request.period,
      notes: request.notes,
      // O frete vem daqui, nunca do navegador. O banco recalcula itens e total.
      shippingCents: DEFAULT_SHIPPING_CENTS,
    },
  });
  if (error) {
    console.error('submit_site_quote_request', error.code, error.message);
    return error.code === '22023'
      ? json(400, { error: error.message })
      : json(502, { error: 'Não foi possível registrar o pedido agora.' });
  }
  return json(200, { ok: true, ...quoteSummary(data) });
};

/** Resumo do orçamento firme para o visitante (sem ids internos). */
function quoteSummary(data: unknown) {
  const quote = (data ?? {}) as Record<string, unknown>;
  if (typeof quote['quoteNumber'] !== 'string' || typeof quote['token'] !== 'string') return {};
  return {
    quoteNumber: quote['quoteNumber'],
    quoteUrl: `/orcamento/${quote['token']}`,
    totalCents: Number(quote['totalCents']) || 0,
    validUntil: String(quote['validUntil'] ?? ''),
  };
}

async function verifyTurnstile(secret: string, token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set('remoteip', ip.split(',')[0].trim());
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(5000),
    });
    const data = (await response.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

function json(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}
