-- A source can exist in just one sheet. Keep the original installment constraint
-- across both automatic imports and manual confirmations, including paid rows.
alter table reconciliation.open_receivables
  drop constraint open_receivables_pkey,
  alter column arrears_row drop not null,
  alter column entries_row drop not null,
  add column id bigint generated always as identity primary key,
  add unique (spreadsheet_id, arrears_row),
  add check (arrears_row is not null or entries_row is not null),
  add column paid boolean not null default false,
  add column reviewed_by uuid,
  add column reviewed_at timestamptz,
  add column review_note text not null default '';

create table reconciliation.contract_snapshot (
  id integer primary key,
  customer_id integer not null references public.customers(id),
  contract_number text not null unique,
  start_date date not null,
  status text not null
);
revoke all on reconciliation.contract_snapshot from public, anon, authenticated;

create view reconciliation.contract_options as
select id, customer_id, contract_number, start_date, status::text as status
from public.rental_contracts
union all
select s.* from reconciliation.contract_snapshot s
where not exists (
  select from public.rental_contracts c where c.id = s.id or c.contract_number = s.contract_number
);
revoke all on reconciliation.contract_options from public, anon, authenticated;

create view reconciliation.pending_rows as
select r.* from reconciliation.review_rows r
where not exists (
  select 1 from reconciliation.open_receivables a
  where a.spreadsheet_id = r.spreadsheet_id and r.source_row =
    case when r.source_sheet = 'ATRASADOS' then a.arrears_row else a.entries_row end
);
revoke all on reconciliation.pending_rows from public, anon, authenticated;

create function reconciliation.resolve_installment(
  p_sheet text, p_source text, p_row integer, p_customer integer,
  p_contract integer, p_paid boolean, p_actor uuid, p_note text
) returns text language plpgsql set search_path = '' as $$
declare
  r reconciliation.review_rows%rowtype;
  c reconciliation.contract_options%rowtype;
  entry integer;
begin
  perform pg_advisory_xact_lock(hashtext('reconciliation.resolve_installment'));
  select * into r from reconciliation.pending_rows
    where spreadsheet_id=p_sheet and source_sheet=p_source and source_row=p_row and not paid;
  if not found then return 'Parcela indisponível ou já resolvida. Atualize a lista.'; end if;
  if r.original_amount_cents <= 0 then return 'Corrija o valor na origem antes de confirmar.'; end if;
  if r.related_entries like '%,%' then return 'Confira as parcelas individuais em Entradas.'; end if;
  select * into c from reconciliation.contract_options
    where id=p_contract and customer_id=p_customer and status not in ('cancelled','draft');
  if not found then return 'Contrato inválido para este cliente.'; end if;
  entry := case when r.source_sheet='ENTRADAS' then r.source_row
                when r.related_entries ~ '^[0-9]+$' then r.related_entries::integer end;
  if exists (
    select from reconciliation.review_rows x where x.paid and
      ((x.spreadsheet_id=p_sheet and x.related_entries=entry::text)
       or (replace(x.contract_number,'.','')=replace(c.contract_number,'.','')
           and x.due_date=r.due_date and x.original_amount_cents=r.original_amount_cents))
  ) then return 'Parcela já registrada como paga na planilha.'; end if;
  insert into reconciliation.open_receivables
    (spreadsheet_id,arrears_row,entries_row,snapshot_contract_id,customer_id,contract_number,
     due_date,original_amount_cents,paid,reviewed_by,reviewed_at,review_note)
  values (p_sheet,case when p_source='ATRASADOS' then p_row end,entry,c.id,c.customer_id,
          c.contract_number,r.due_date,r.original_amount_cents,p_paid,p_actor,now(),p_note)
  on conflict do nothing;
  if not found then return 'A linha ou parcela já foi conciliada.'; end if;
  return null;
end $$;
revoke all on function reconciliation.resolve_installment from public, anon, authenticated;
do $$
begin
  if exists(select from pg_roles where rolname='mega_gestor_app') then
    grant select on reconciliation.contract_options, reconciliation.pending_rows to mega_gestor_app;
    grant insert on reconciliation.open_receivables to mega_gestor_app;
    grant execute on function reconciliation.resolve_installment to mega_gestor_app;
  end if;
end $$;
