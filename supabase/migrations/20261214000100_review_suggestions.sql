-- Suggestions are evidence for review, not confirmed links or ledger entries.
create table reconciliation.review_suggestions (
  spreadsheet_id text not null,
  source_sheet text not null,
  source_row integer not null,
  customer_id integer references public.customers(id),
  contract_id integer,
  contract_total_cents bigint,
  contract_due_date date,
  evidence text not null,
  primary key (spreadsheet_id, source_sheet, source_row),
  foreign key (spreadsheet_id, source_sheet, source_row)
    references reconciliation.review_rows on delete cascade,
  check (contract_id is null or customer_id is not null)
);
revoke all on reconciliation.review_suggestions from public, anon, authenticated;
do $$
begin
  if exists(select from pg_roles where rolname='mega_gestor_app') then
    grant select on reconciliation.review_suggestions to mega_gestor_app;
  end if;
end $$;
