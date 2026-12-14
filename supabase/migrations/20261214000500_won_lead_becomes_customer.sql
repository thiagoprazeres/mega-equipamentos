-- Lead ganho ("Fechado") torna cliente a pessoa vinculada (issue #11).
-- Roda depois de bind_lead, que garante customer_id. Não reverte quando o
-- lead sai de "Fechado": quem já fechou negócio continua cliente.
-- Sem backfill: os leads ganhos antigos apontam em geral para cadastros
-- duplicados, que serão mesclados antes de virarem clientes.
create function public.mark_won_lead_customer() returns trigger language plpgsql
set search_path='' as $$
begin
  if new.stage = 'Fechado' and new.customer_id is not null
     and (tg_op = 'INSERT' or old.stage is distinct from new.stage or old.customer_id is distinct from new.customer_id) then
    update public.customers set is_customer = true, updated_at = now()
      where id = new.customer_id and not is_customer;
  end if;
  return null;
end $$;
revoke all on function public.mark_won_lead_customer() from public, anon, authenticated;

create trigger mark_won_lead_customer after insert or update of stage, customer_id on public.leads
  for each row execute function public.mark_won_lead_customer();
