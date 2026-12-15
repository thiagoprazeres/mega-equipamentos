-- Pedido de orçamento do site público vira atendimento novo (origem "site").
-- A Netlify Function valida o anti-spam e chama submit_site_quote_request com
-- a chave service_role; anon e authenticated não podem executá-la. Os gatilhos
-- de leads (match_lead_person, bind_lead_identity) reaproveitam a pessoa e o
-- contato quando o telefone bate.
alter table public.leads drop constraint leads_origin_check;
alter table public.leads add constraint leads_origin_check check (origin in (
  'indicacao', 'google', 'instagram', 'facebook', 'visita_comercial',
  'ligacao_comercial', 'cliente', 'loja', 'whatsapp', 'site'));

alter table public.rental_quotes drop constraint rental_quotes_lead_origin_check;
alter table public.rental_quotes add constraint rental_quotes_lead_origin_check check (lead_origin in (
  'indicacao', 'google', 'instagram', 'facebook', 'visita_comercial',
  'ligacao_comercial', 'cliente', 'loja', 'whatsapp', 'site'));

create function public.submit_site_quote_request(request jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_nome text := left(btrim(coalesce(request->>'nome', '')), 120);
  v_phone text := left(btrim(coalesce(request->>'whatsapp', '')), 30);
  v_digits text := regexp_replace(v_phone, '\D', '', 'g');
  v_email text := lower(left(btrim(coalesce(request->>'email', '')), 160));
  v_city text := left(btrim(coalesce(request->>'city', '')), 80);
  v_period text := left(btrim(coalesce(request->>'period', '')), 80);
  v_notes text := left(btrim(coalesce(request->>'notes', '')), 1500);
  v_slugs text[] := array(select left(s, 120) from jsonb_array_elements_text(
    case when jsonb_typeof(request->'equipmentSlugs') = 'array' then request->'equipmentSlugs' else '[]' end) s limit 10);
  v_category text := left(btrim(coalesce(request->>'categorySlug', '')), 120);
  v_equipment_ids integer[];
  v_category_ids integer[];
  v_names text;
  v_today date := (now() at time zone 'America/Recife')::date;
  v_text text;
  v_id integer;
begin
  if length(v_nome) < 2 then raise exception 'Informe o nome.' using errcode = '22023'; end if;
  if length(v_digits) not between 10 and 13 then raise exception 'Informe um telefone válido.' using errcode = '22023'; end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = '22023';
  end if;

  select coalesce(array_agg(e.id order by e.id), '{}'),
         coalesce(array_agg(distinct e.category_id), '{}'),
         string_agg(e.nome, ', ' order by e.nome)
    into v_equipment_ids, v_category_ids, v_names
  from public.equipments e where e.slug = any(v_slugs) and e.status = 'active';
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
    return v_id;
  end if;

  insert into public.leads(nome, contact_name, whatsapp, email, city, origin, stage, attended_on,
    follow_up_on, next_action, notes, equipment_ids, equipment_id, interest_category_ids,
    interest_category_id, interest_category_name)
  values (v_nome, v_nome, v_phone, v_email, v_city, 'site', 'Novo', v_today, v_today,
    'Retornar pedido de orçamento do site', v_text, v_equipment_ids, v_equipment_ids[1],
    v_category_ids, v_category_ids[1],
    coalesce((select c.nome from public.categories c where c.id = v_category_ids[1]), ''))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.submit_site_quote_request(jsonb) from public, anon, authenticated;
grant execute on function public.submit_site_quote_request(jsonb) to service_role;
