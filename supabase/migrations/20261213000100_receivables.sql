create schema if not exists reconciliation;
revoke all on schema reconciliation from public, anon, authenticated;

-- The preview already has this table. Keep its keys and reconciled rows intact.
create table if not exists reconciliation.open_receivables (
  spreadsheet_id text not null,
  arrears_row integer not null,
  entries_row integer not null,
  snapshot_contract_id integer not null,
  customer_id integer not null references public.customers(id),
  contract_number text not null,
  due_date date not null,
  original_amount_cents bigint not null check (original_amount_cents > 0),
  primary key (spreadsheet_id, arrears_row),
  unique (spreadsheet_id, entries_row),
  unique (snapshot_contract_id, due_date, original_amount_cents)
);

-- These are source observations, not debts or financial transactions.
create table reconciliation.review_rows (
  spreadsheet_id text not null,
  source_sheet text not null check (source_sheet in ('ATRASADOS', 'ENTRADAS')),
  source_row integer not null check (source_row > 0),
  customer_name text not null,
  contract_number text not null,
  due_date date not null,
  original_amount_cents bigint not null check (original_amount_cents >= 0),
  reason text not null,
  details text not null,
  related_entries text not null default '',
  paid boolean not null default false,
  primary key (spreadsheet_id, source_sheet, source_row)
);
revoke all on reconciliation.open_receivables, reconciliation.review_rows from public, anon, authenticated;
do $$
begin
  if exists (select from pg_roles where rolname='mega_gestor_app') then
    grant usage on schema reconciliation to mega_gestor_app;
    grant select on reconciliation.open_receivables, reconciliation.review_rows to mega_gestor_app;
  end if;
end $$;
