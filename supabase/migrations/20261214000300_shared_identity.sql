-- Keep customer IDs and contractual snapshots stable. Prospects use the same registry.
alter table public.customers add column is_customer boolean not null default true;
update public.customers set person_type = case length(regexp_replace(document,'[^0-9]','','g'))
  when 11 then 'PF' when 14 then 'PJ' end where person_type is null;

create table public.person_contacts (
  id integer generated always as identity primary key,
  person_id integer not null references public.customers(id),
  name text not null check (btrim(name) <> ''),
  unique(person_id,id)
);
alter table public.person_contacts enable row level security;
revoke all on public.person_contacts from anon, authenticated;
alter table public.leads add column contact_id integer,
  add foreign key(customer_id,contact_id) references public.person_contacts(person_id,id);
create table public.lead_identity_history (
  id bigint generated always as identity primary key,
  lead_id integer not null, previous_identity jsonb not null,
  recorded_at timestamptz not null default now()
);
alter table public.lead_identity_history enable row level security;
revoke all on public.lead_identity_history from anon, authenticated;

create function public.bind_lead_identity() returns trigger language plpgsql
set search_path='' as $$
declare p public.customers; linked boolean;
begin
  if tg_op='UPDATE' then
    if old.customer_id is not null and new.customer_id is null then new.customer_id:=old.customer_id; end if;
    if old.customer_id is distinct from new.customer_id or old.customer_id is null
       or old.contact_name is distinct from new.contact_name or old.nome is distinct from new.nome
       or old.document is distinct from new.document or old.contact_id is distinct from new.contact_id then
      insert into public.lead_identity_history(lead_id,previous_identity) values(old.id,to_jsonb(old));
    end if;
  end if;
  if new.customer_id is null then
    insert into public.customers(nome,document,person_type,email,phone,whatsapp,address,zip_code,city,state,is_customer)
      values(new.nome,new.document,new.person_type,new.email,new.phone,new.whatsapp,new.address,new.zip_code,new.city,new.state,false)
      returning id into new.customer_id;
  else
    select * into strict p from public.customers where id=new.customer_id for update;
    linked:=p.is_customer or exists(select from public.leads where customer_id=p.id and id<>new.id);
    if tg_op='UPDATE' and old.customer_id=p.id and not linked then
      update public.customers set nome=new.nome,document=new.document,person_type=new.person_type,
        email=new.email,phone=new.phone,whatsapp=new.whatsapp,address=new.address,
        zip_code=new.zip_code,city=new.city,state=new.state where id=p.id;
    else
      new.nome:=p.nome; new.document:=p.document; new.person_type:=p.person_type;
    end if;
  end if;
  if tg_op='UPDATE' and new.customer_id is distinct from old.customer_id and new.contact_id is not distinct from old.contact_id then
    new.contact_id:=null;
  end if;
  if new.contact_id is not null then
    select name into strict new.contact_name from public.person_contacts
      where id=new.contact_id and person_id=new.customer_id;
  elsif trim(new.contact_name)<>'' then
    insert into public.person_contacts(person_id,name) values(new.customer_id,new.contact_name)
      returning id into new.contact_id;
  end if;
  return new;
end $$;
create trigger bind_lead before insert or update of customer_id,contact_id,contact_name,nome,document,person_type,email,phone,whatsapp,address,city,state,zip_code
on public.leads for each row execute function public.bind_lead_identity();
update public.leads set customer_id=customer_id;
alter table public.leads alter column customer_id set not null;

create table reconciliation.consolidated_invoices (
  spreadsheet_id text not null, source_sheet text not null, source_row integer not null,
  balance_row integer not null, note text not null, confirmed_at timestamptz default now(),
  primary key(spreadsheet_id,source_sheet,source_row)
);
revoke all on reconciliation.consolidated_invoices from public,anon,authenticated;
create or replace view reconciliation.pending_rows as
select r.* from reconciliation.review_rows r
where not exists(select from reconciliation.consolidated_invoices i where
 (i.spreadsheet_id,i.source_sheet,i.source_row)=(r.spreadsheet_id,r.source_sheet,r.source_row))
and not exists(select from reconciliation.open_receivables a where a.spreadsheet_id=r.spreadsheet_id
 and r.source_row=case when r.source_sheet='ATRASADOS' then a.arrears_row else a.entries_row end);
do $$ begin
  if exists(select from pg_roles where rolname='mega_gestor_app') then
    grant select,insert on public.person_contacts to mega_gestor_app;
    create policy app_contacts on public.person_contacts for all to mega_gestor_app using(true) with check(true);
    create policy app_history on public.lead_identity_history for insert to mega_gestor_app with check(true);
    grant insert on public.lead_identity_history to mega_gestor_app;
    grant usage on sequence public.person_contacts_id_seq,public.lead_identity_history_id_seq to mega_gestor_app;
  end if;
end $$;
