-- Vínculo entre pessoa física e empresa (PJ) do cadastro: sócio, comprador,
-- engenheiro da obra etc. A API garante que a empresa é PJ e a pessoa não.
create table public.person_links (
  company_id integer not null references public.customers(id) on delete cascade,
  person_id integer not null references public.customers(id) on delete cascade,
  role text not null default '' check (length(role) <= 60),
  created_at timestamptz not null default now(),
  primary key (company_id, person_id),
  check (company_id <> person_id)
);
create index person_links_person_idx on public.person_links(person_id);
alter table public.person_links enable row level security;
revoke all on public.person_links from anon, authenticated;

-- A mescla de cadastros passa a levar os vínculos junto.
create or replace function public.merge_people(keep_id integer, drop_id integer, actor text default '')
returns void language plpgsql set search_path='' as $$
declare
  k public.customers; d public.customers; l record; c record; target integer;
  contact_map jsonb := '{}';
begin
  if keep_id = drop_id then raise exception using errcode='MG010', message='Escolha dois cadastros diferentes.'; end if;
  -- Trava na ordem dos ids para evitar deadlock entre mesclas simultâneas.
  perform 1 from public.customers where id in (keep_id, drop_id) order by id for update;
  select * into k from public.customers where id = keep_id;
  select * into d from public.customers where id = drop_id;
  if k.id is null or d.id is null then raise exception using errcode='MG011', message='Cadastro não encontrado.'; end if;

  insert into public.person_merges(kept_id, dropped_id, dropped, merged_by) values (keep_id, drop_id, to_jsonb(d), actor);

  -- Contatos: reaproveita o de mesmo nome em "keep"; senão cria lá.
  for c in select * from public.person_contacts where person_id = drop_id loop
    select id into target from public.person_contacts
      where person_id = keep_id and lower(trim(name)) = lower(trim(c.name));
    if target is null then
      insert into public.person_contacts(person_id, name) values (keep_id, c.name) returning id into target;
    end if;
    contact_map := contact_map || jsonb_build_object(c.id::text, target);
  end loop;

  -- Leads um a um: o gatilho bind_lead registra o histórico e pode criar contato.
  for l in select id, contact_id, contact_name from public.leads where customer_id = drop_id loop
    target := coalesce((contact_map ->> l.contact_id::text)::integer,
      (select id from public.person_contacts where person_id = keep_id
         and trim(l.contact_name) <> '' and lower(trim(name)) = lower(trim(l.contact_name))));
    update public.leads set customer_id = keep_id, contact_id = target where id = l.id;
  end loop;
  delete from public.person_contacts where person_id = drop_id;

  update public.rental_quotes set customer_id = keep_id where customer_id = drop_id;
  update public.rental_contracts set customer_id = keep_id where customer_id = drop_id;
  update reconciliation.open_receivables set customer_id = keep_id where customer_id = drop_id;
  update reconciliation.contract_snapshot set customer_id = keep_id where customer_id = drop_id;
  update reconciliation.review_suggestions set customer_id = keep_id where customer_id = drop_id;

  -- Vínculos PF–PJ: passa para "keep" sem duplicar nem ligar "keep" a si mesmo.
  insert into public.person_links(company_id, person_id, role)
    select case when company_id = drop_id then keep_id else company_id end,
           case when person_id = drop_id then keep_id else person_id end, role
    from public.person_links where drop_id in (company_id, person_id)
      and not (company_id in (keep_id, drop_id) and person_id in (keep_id, drop_id))
  on conflict do nothing;
  delete from public.person_links where drop_id in (company_id, person_id) or company_id = person_id;

  -- Libera o documento antes de passá-lo para "keep" (guard_document).
  update public.customers set document = '' where id = drop_id and document <> '';
  delete from public.customers where id = drop_id;
  update public.customers set
    document = case when document = '' then d.document else document end,
    person_type = coalesce(person_type, d.person_type),
    email = case when email = '' then d.email else email end,
    phone = case when phone = '' then d.phone else phone end,
    whatsapp = case when whatsapp = '' then d.whatsapp else whatsapp end,
    zip_code = case when zip_code = '' then d.zip_code else zip_code end,
    address = case when address = '' then d.address else address end,
    city = case when city = '' then d.city else city end,
    state = case when state = '' then d.state else state end,
    notes = case when d.notes = '' or notes like '%' || d.notes || '%' then notes
                 when notes = '' then d.notes else notes || E'\n' || d.notes end,
    is_customer = is_customer or d.is_customer,
    status = case when d.status = 'active' then 'active' else status end
  where id = keep_id;
end $$;
revoke all on function public.merge_people(integer, integer, text) from public, anon, authenticated;
