alter table public.leads add column contact_name text not null default '';

create table public.lead_import_history (
  lead_id integer primary key references public.leads(id) on delete restrict,
  source_id text not null check (btrim(source_id) <> ''),
  negotiation_key uuid not null,
  batch_id uuid not null,
  sheet_name text not null,
  source_row integer not null check (source_row > 0),
  original_interest text not null default '',
  original_owner text not null default '',
  original_reference text not null default '',
  original_amount_cents bigint check (original_amount_cents >= 0),
  original_attended_date text not null default '',
  original_closed_date text not null default '',
  original_stage text not null default '',
  confirmed_quote_id integer references public.rental_quotes(id) on delete restrict,
  confirmed_contract_id integer references public.rental_contracts(id) on delete restrict,
  imported_at timestamptz not null default now(),
  unique (source_id, negotiation_key)
);

alter table public.lead_import_history enable row level security;
revoke all on public.lead_import_history from anon, authenticated;
grant select on public.lead_import_history to authenticated;
create policy "Staff can read lead import history" on public.lead_import_history
  for select to authenticated using (public.is_catalog_admin());
