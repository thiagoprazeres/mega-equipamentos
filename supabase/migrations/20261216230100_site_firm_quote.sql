-- Orçamento firme gerado pelo site (#32).
--
-- submit_site_quote_request continua gravando o atendimento Novo/SITE e agora
-- também cria o rascunho em rental_quotes, ligado ao atendimento:
--   * preço = quantidade × N diárias × equipment_prices.daily_price_cents;
--     sem diária o item entra "sob consulta" (R$ 0) e o vendedor completa;
--   * frete = shippingCents enviado pela Netlify Function (DEFAULT_SHIPPING_CENTS
--     em packages/catalogo/prices.ts), ou 0 com "retirar na loja";
--   * validade = 3 dias a partir do pedido, no fuso America/Recife;
--   * totais vindos do navegador são ignorados: tudo é recalculado aqui.
-- public_token dá ao visitante um link de leitura do orçamento sem login; só a
-- Netlify Function (service_role) o consulta.

alter table public.rental_quotes add column public_token uuid;
create unique index rental_quotes_public_token_key on public.rental_quotes (public_token)
  where public_token is not null;

drop function public.submit_site_quote_request(jsonb);

create function public.submit_site_quote_request(request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_nome text := left(btrim(coalesce(request->>'nome', '')), 120);
  v_phone text := left(btrim(coalesce(request->>'whatsapp', '')), 30);
  v_digits text := regexp_replace(v_phone, '\D', '', 'g');
  v_email text := lower(left(btrim(coalesce(request->>'email', '')), 160));
  v_city text := left(btrim(coalesce(request->>'city', '')), 80);
  v_period text := left(btrim(coalesce(request->>'period', '')), 80);
  v_notes text := left(btrim(coalesce(request->>'notes', '')), 1500);
  v_category text := left(btrim(coalesce(request->>'categorySlug', '')), 120);
  v_pickup boolean := coalesce(request->>'pickup', '') = 'true';
  v_today date := (now() at time zone 'America/Recife')::date;
  v_days integer;
  v_start date;
  v_shipping integer;
  v_items jsonb;
  v_equipment_ids integer[];
  v_category_ids integer[];
  v_names text;
  v_text text;
  v_id integer;
  v_customer_id integer;
  v_quote public.rental_quotes;
  v_subtotal integer;
begin
  if length(v_nome) < 2 then raise exception 'Informe o nome.' using errcode = '22023'; end if;
  if length(v_digits) not between 10 and 13 then raise exception 'Informe um telefone válido.' using errcode = '22023'; end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = '22023';
  end if;
  if coalesce(request->>'shippingCents', '') !~ '^\d{1,6}$' then
    raise exception 'shippingCents ausente.';
  end if;

  v_days := case when coalesce(request->>'days', '') ~ '^\d{1,3}$'
    then least(greatest((request->>'days')::integer, 1), 90) else 1 end;
  v_start := case when coalesce(request->>'startDate', '') ~ '^\d{4}-\d{2}-\d{2}$'
    then greatest(to_date(request->>'startDate', 'YYYY-MM-DD'), v_today) else v_today end;
  v_shipping := case when v_pickup then 0 else (request->>'shippingCents')::integer end;

  -- Itens do carrinho ({slug, quantity}); sem eles, os slugs avulsos com quantidade 1.
  v_items := case
    when jsonb_typeof(request->'items') = 'array' and jsonb_array_length(request->'items') > 0 then request->'items'
    when jsonb_typeof(request->'equipmentSlugs') = 'array' then
      (select coalesce(jsonb_agg(jsonb_build_object('slug', s, 'quantity', 1)), '[]') from jsonb_array_elements(request->'equipmentSlugs') s)
    else '[]' end;

  perform set_config('client_min_messages', 'warning', true);
  drop table if exists pg_temp.site_quote_items;
  create temporary table site_quote_items on commit drop as
  select e.id as equipment_id, e.nome as equipment_name, e.category_id,
         least(greatest(i.quantity, 1), 99) as quantity,
         coalesce(p.daily_price_cents, 0) as unit_price_cents,
         coalesce(e.asset_value_cents, 0) as asset_value_cents,
         row_number() over (order by i.ord) as sort_order
  from (
    select distinct on (left(x.item->>'slug', 120))
      left(x.item->>'slug', 120) as slug,
      case when coalesce(x.item->>'quantity', '') ~ '^\d{1,3}$' then (x.item->>'quantity')::integer else 1 end as quantity,
      x.ord
    from jsonb_array_elements(v_items) with ordinality as x(item, ord)
    where jsonb_typeof(x.item) = 'object'
    order by left(x.item->>'slug', 120), x.ord
  ) i
  join public.equipments e on e.slug = i.slug and e.status = 'active'
  left join public.equipment_prices p on p.equipment_id = e.id
  order by i.ord
  limit 10;

  select coalesce(array_agg(equipment_id order by sort_order), '{}'),
         coalesce(array_agg(distinct category_id), '{}'),
         string_agg(quantity || '× ' || equipment_name, ', ' order by sort_order)
    into v_equipment_ids, v_category_ids, v_names
  from pg_temp.site_quote_items;
  if v_category <> '' then
    v_category_ids := v_category_ids || array(select c.id from public.categories c
      where c.slug = v_category and c.id <> all(v_category_ids));
  end if;

  v_text := concat_ws(E'\n',
    'Pedido pelo site em ' || to_char(now() at time zone 'America/Recife', 'DD/MM/YYYY HH24:MI') || '.',
    'Nome informado: ' || v_nome || ' · WhatsApp: ' || v_phone || coalesce(nullif(' · E-mail: ' || v_email, ' · E-mail: '), '')
      || coalesce(nullif(' · Cidade: ' || v_city, ' · Cidade: '), ''),
    nullif('Equipamentos: ' || coalesce(v_names, ''), 'Equipamentos: '),
    nullif('Período: ' || v_period, 'Período: '),
    case when v_pickup then 'Retirada na loja.' end,
    nullif(v_notes, ''));

  -- Reenvio do mesmo telefone em 24 h: soma ao atendimento aberto em vez de duplicar.
  select l.id into v_id from public.leads l
  where l.origin = 'site' and l.status = 'active' and l.stage = 'Novo'
    and l.created_at > now() - interval '1 day'
    and right(regexp_replace(l.whatsapp, '\D', '', 'g'), 8) = right(v_digits, 8)
  order by l.id desc limit 1 for update;
  if v_id is not null then
    update public.leads set
      notes = left(notes || E'\n\n' || v_text, 4000),
      equipment_ids = array(select distinct unnest(equipment_ids || v_equipment_ids)),
      interest_category_ids = array(select distinct unnest(interest_category_ids || v_category_ids)),
      follow_up_on = v_today
    where id = v_id;
  else
    insert into public.leads(nome, contact_name, whatsapp, email, city, origin, stage, attended_on,
      follow_up_on, next_action, notes, equipment_ids, equipment_id, interest_category_ids,
      interest_category_id, interest_category_name)
    values (v_nome, v_nome, v_phone, v_email, v_city, 'site', 'Novo', v_today, v_today,
      'Retornar pedido de orçamento do site', v_text, v_equipment_ids, v_equipment_ids[1],
      v_category_ids, v_category_ids[1],
      coalesce((select c.nome from public.categories c where c.id = v_category_ids[1]), ''))
    returning id into v_id;
  end if;

  -- Sem equipamento reconhecido não há o que orçar: fica só o atendimento.
  if not exists (select 1 from pg_temp.site_quote_items) then
    return jsonb_build_object('leadId', v_id);
  end if;

  select l.customer_id into v_customer_id from public.leads l where l.id = v_id;
  select coalesce(sum(quantity * unit_price_cents * v_days), 0) into v_subtotal from pg_temp.site_quote_items;

  insert into public.rental_quotes(lead_id, lead_name, lead_email, lead_phone, lead_city, lead_origin,
    lead_interest_category_id, lead_interest_category_name, customer_id, customer_name, customer_email,
    customer_phone, customer_city, billing_period, rental_period_count, start_date, valid_until, notes,
    subtotal_cents, shipping_cents, discount_cents, surcharge_cents, total_cents, status, public_token)
  values (v_id, v_nome, v_email, v_phone, v_city, 'site',
    v_category_ids[1], coalesce((select c.nome from public.categories c where c.id = v_category_ids[1]), ''),
    v_customer_id, v_nome, v_email, v_phone, v_city, 'daily', v_days, v_start, v_today + 3,
    concat_ws(E'\n', 'Orçamento gerado pelo site.', case when v_pickup then 'Retirada na loja (sem frete).' end, nullif(v_notes, '')),
    v_subtotal, v_shipping, 0, 0, v_subtotal + v_shipping, 'draft', gen_random_uuid())
  returning * into v_quote;

  insert into public.rental_quote_items(quote_id, equipment_id, equipment_name, quantity, billing_period,
    unit_price_cents, total_price_cents, asset_value_cents, sort_order)
  select v_quote.id, equipment_id, equipment_name, quantity, 'daily',
    unit_price_cents, quantity * unit_price_cents * v_days, asset_value_cents, sort_order
  from pg_temp.site_quote_items order by sort_order;

  return jsonb_build_object(
    'leadId', v_id,
    'quoteId', v_quote.id,
    'quoteNumber', v_quote.quote_number,
    'token', v_quote.public_token,
    'subtotalCents', v_quote.subtotal_cents,
    'shippingCents', v_quote.shipping_cents,
    'totalCents', v_quote.total_cents,
    'validUntil', v_quote.valid_until);
end $$;

revoke all on function public.submit_site_quote_request(jsonb) from public, anon, authenticated;
grant execute on function public.submit_site_quote_request(jsonb) to service_role;
