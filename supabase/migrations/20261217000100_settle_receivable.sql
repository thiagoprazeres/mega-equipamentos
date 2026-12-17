-- Baixa de parcela direto na Logística (issue #5).
-- Até aqui, uma parcela conciliada (reconciliation.open_receivables) só nascia
-- paga ou em aberto, e nada no Gestor a marcava como paga depois. A baixa grava
-- quando, quanto e como foi pago, e lança a receita em financial_transactions
-- para o painel mostrar o recebido no mês.

alter table reconciliation.open_receivables
  add column if not exists paid_on date,
  add column if not exists paid_cents bigint check (paid_cents is null or paid_cents > 0),
  add column if not exists payment_method text,
  add column if not exists financial_transaction_id integer
    references public.financial_transactions(id) on delete set null;

insert into public.financial_transaction_categories (type, name, expense_kind, sort_order)
values ('income', 'Aluguel', null, 0)
on conflict (type, name) do nothing;

create or replace function reconciliation.settle_receivable(
  p_id bigint, p_paid_on date, p_cents bigint, p_method text, p_actor uuid, p_note text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  r reconciliation.open_receivables%rowtype;
  tx integer;
begin
  if p_paid_on is null or p_paid_on > (now() at time zone 'America/Recife')::date then
    return 'Informe uma data de pagamento até hoje.';
  end if;
  if p_cents is null or p_cents <= 0 then return 'Informe o valor recebido.'; end if;
  if p_method not in ('pix', 'cash', 'credit_card', 'debit_card', 'bank_transfer', 'boleto', 'other') then
    return 'Forma de pagamento inválida.';
  end if;
  select * into r from reconciliation.open_receivables where id = p_id for update;
  if not found then return 'Parcela não encontrada. Atualize a tela.'; end if;
  if r.paid then return 'Esta parcela já está paga.'; end if;

  insert into public.financial_transactions (type, source, description, category, amount_cents, movement_date, status, notes)
  values ('income', 'receivable', 'Parcela do contrato ' || r.contract_number, 'Aluguel', p_cents, p_paid_on,
          'confirmed', coalesce(p_note, ''))
  returning id into tx;

  update reconciliation.open_receivables
  set paid = true, paid_on = p_paid_on, paid_cents = p_cents, payment_method = p_method,
      financial_transaction_id = tx, reviewed_by = p_actor, reviewed_at = now(),
      review_note = case when coalesce(p_note, '') = '' then review_note else p_note end
  where id = p_id;
  return null;
end $$;

-- Desfaz uma baixa feita por engano: a parcela volta a ficar em aberto e a receita é cancelada.
create or replace function reconciliation.unsettle_receivable(p_id bigint, p_actor uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  r reconciliation.open_receivables%rowtype;
begin
  select * into r from reconciliation.open_receivables where id = p_id for update;
  if not found then return 'Parcela não encontrada. Atualize a tela.'; end if;
  if not r.paid or r.paid_on is null then return 'Só dá para desfazer uma baixa feita no Gestor.'; end if;
  update public.financial_transactions set status = 'cancelled', updated_at = now()
  where id = r.financial_transaction_id;
  update reconciliation.open_receivables
  set paid = false, paid_on = null, paid_cents = null, payment_method = null,
      financial_transaction_id = null, reviewed_by = p_actor, reviewed_at = now()
  where id = p_id;
  return null;
end $$;

revoke all on function reconciliation.settle_receivable, reconciliation.unsettle_receivable from public, anon, authenticated;
do $$
begin
  if exists (select from pg_roles where rolname = 'mega_gestor_app') then
    grant execute on function reconciliation.settle_receivable, reconciliation.unsettle_receivable to mega_gestor_app;
  end if;
  if exists (select from pg_roles where rolname = 'mega_gestor_api') then
    grant usage on schema reconciliation to mega_gestor_api;
    grant execute on function reconciliation.settle_receivable, reconciliation.unsettle_receivable to mega_gestor_api;
  end if;
end $$;
