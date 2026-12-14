-- Mescla de cadastros duplicados de pessoas (issue #11).
-- merge_people(keep, drop) move tudo o que aponta para "drop" para "keep",
-- completa os campos vazios de "keep" e apaga "drop", guardando uma cópia
-- em person_merges. No fim, mescla automaticamente todos os pares de
-- person_duplicate_pairs (mesmo CPF/CNPJ, telefone ou nome completo).

create table public.person_merges (
  id bigint generated always as identity primary key,
  kept_id integer not null,
  dropped_id integer not null,
  dropped jsonb not null,
  merged_by text not null default '',
  merged_at timestamptz not null default now()
);
alter table public.person_merges enable row level security;
revoke all on public.person_merges from anon, authenticated;

create function public.merge_people(keep_id integer, drop_id integer, actor text default '')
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

-- Pares prováveis: mesmo CPF/CNPJ, mesmo telefone (últimos 8 dígitos) ou mesmo nome.
create view public.person_duplicate_pairs as
with p as (
  select id, nome, is_customer, created_at,
    regexp_replace(document, '\D', '', 'g') as doc,
    nullif(right(regexp_replace(phone, '\D', '', 'g'), 8), '') as ph1,
    nullif(right(regexp_replace(whatsapp, '\D', '', 'g'), 8), '') as ph2,
    lower(regexp_replace(translate(trim(nome),
      'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
      'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc'), '\s+', ' ', 'g')) as nm
  from public.customers where status = 'active'
)
select a.id as a_id, b.id as b_id,
  case when length(a.doc) in (11, 14) and a.doc = b.doc then 'documento'
       when (length(a.ph1) = 8 and a.ph1 in (b.ph1, b.ph2)) or (length(a.ph2) = 8 and a.ph2 in (b.ph1, b.ph2)) then 'telefone'
       else 'nome' end as reason
from p a join p b on a.id < b.id
where ((length(a.doc) in (11, 14) and a.doc = b.doc)
    or (length(a.ph1) = 8 and a.ph1 in (b.ph1, b.ph2)) or (length(a.ph2) = 8 and a.ph2 in (b.ph1, b.ph2))
    or (length(a.nm) >= 5 and position(' ' in a.nm) > 0 and a.nm = b.nm));
revoke all on public.person_duplicate_pairs from anon, authenticated;

-- Mescla automática dos duplicados existentes. Mantém o cliente antes do
-- prospect, depois quem tem mais contratos, depois o cadastro mais antigo.
-- Repete até não sobrar par, porque cada mescla pode revelar outro.
do $$
declare r record; merged integer;
begin
  loop
    merged := 0;
    for r in
      select p.a_id, p.b_id,
        (a.is_customer, (select count(*) from public.rental_contracts c where c.customer_id = a.id), -a.id)
          >= (b.is_customer, (select count(*) from public.rental_contracts c where c.customer_id = b.id), -b.id) as keep_a
      from public.person_duplicate_pairs p
      join public.customers a on a.id = p.a_id join public.customers b on b.id = p.b_id
      order by case p.reason when 'documento' then 0 when 'telefone' then 1 else 2 end, p.a_id, p.b_id
    loop
      continue when (select count(*) from public.customers where id in (r.a_id, r.b_id)) < 2;
      if r.keep_a then
        perform public.merge_people(r.a_id, r.b_id, 'mescla automática');
      else
        perform public.merge_people(r.b_id, r.a_id, 'mescla automática');
      end if;
      merged := merged + 1;
    end loop;
    exit when merged = 0;
  end loop;
end $$;
