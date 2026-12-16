import type { Handler } from '@netlify/functions';
import { createClient } from '@supabase/supabase-js';

import { getSupabaseUrl } from '../../src/server/runtime-config';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface QuoteRow {
  quote_number: string;
  lead_name: string;
  start_date: string;
  valid_until: string | null;
  rental_period_count: number;
  subtotal_cents: number;
  shipping_cents: number;
  discount_cents: number;
  surcharge_cents: number;
  total_cents: number;
  status: string;
  created_at: string;
  rental_quote_items: {
    equipment_name: string;
    quantity: number;
    unit_price_cents: number;
    total_price_cents: number;
    sort_order: number;
  }[];
}

/**
 * GET ?token=<uuid>: orçamento gerado pelo site, para o visitante ver e
 * imprimir em PDF. Lê com a chave service_role e devolve só o necessário
 * (sem telefone, e-mail nem observações internas).
 */
export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Método não permitido.' });
  const token = event.queryStringParameters?.['token']?.trim() || '';
  if (!UUID.test(token)) return json(404, { error: 'Orçamento não encontrado.' });

  const serviceKey = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim();
  if (!serviceKey) return json(503, { error: 'Consulta indisponível no momento.' });

  const supabase = createClient(getSupabaseUrl(), serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from('rental_quotes')
    .select(
      'quote_number, lead_name, start_date, valid_until, rental_period_count, subtotal_cents, shipping_cents, ' +
        'discount_cents, surcharge_cents, total_cents, status, created_at, ' +
        'rental_quote_items(equipment_name, quantity, unit_price_cents, total_price_cents, sort_order)',
    )
    .eq('public_token', token)
    .maybeSingle<QuoteRow>();
  if (error) {
    console.error('ver-orcamento', error.code, error.message);
    return json(502, { error: 'Não foi possível abrir o orçamento agora.' });
  }
  if (!data) return json(404, { error: 'Orçamento não encontrado.' });

  return json(200, {
    quoteNumber: data.quote_number,
    customerName: data.lead_name,
    startDate: data.start_date,
    validUntil: data.valid_until,
    days: data.rental_period_count,
    subtotalCents: data.subtotal_cents,
    shippingCents: data.shipping_cents,
    discountCents: data.discount_cents,
    surchargeCents: data.surcharge_cents,
    totalCents: data.total_cents,
    status: data.status,
    createdAt: data.created_at,
    items: [...(data.rental_quote_items ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((item) => ({
        name: item.equipment_name,
        quantity: item.quantity,
        unitPriceCents: item.unit_price_cents,
        totalCents: item.total_price_cents,
      })),
  });
};

function json(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
    body: JSON.stringify(body),
  };
}
