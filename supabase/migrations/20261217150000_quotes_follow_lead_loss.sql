-- O orçamento acompanha o atendimento: quando o atendimento vai para "Perdido",
-- os orçamentos em aberto dele (rascunho ou enviado) passam para "Recusado".
-- Se o atendimento for reaberto, esses orçamentos voltam à situação anterior.
-- Ganho não mexe nos orçamentos: a aprovação continua vindo da geração do
-- contrato, e um atendimento pode ter mais de uma proposta.

-- Situação do orçamento antes de ser recusado pela perda do atendimento.
-- Fica vazia em qualquer outra situação.
alter table public.rental_quotes add column lead_lost_status text
  constraint rental_quotes_lead_lost_status_check check (lead_lost_status in ('draft', 'sent'));

-- Qualquer mudança de situação feita fora da sincronização (pelo Gestor, pela
-- validade) apaga a marca, para que a reabertura do atendimento não desfaça
-- uma decisão tomada direto no orçamento.
create function public.clear_quote_lead_lost_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
    and new.lead_lost_status is not distinct from old.lead_lost_status then
    new.lead_lost_status := null;
  end if;
  return new;
end $$;
create trigger clear_quote_lead_lost_status before update of status on public.rental_quotes
for each row execute function public.clear_quote_lead_lost_status();

create function public.sync_quotes_from_lead_stage() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.stage = 'Perdido' then
    update public.rental_quotes
    set lead_lost_status = status, status = 'rejected'
    where lead_id = new.id and status in ('draft', 'sent');
  elsif old.stage = 'Perdido' then
    update public.rental_quotes
    set status = lead_lost_status, lead_lost_status = null
    where lead_id = new.id and status = 'rejected' and lead_lost_status is not null;
  end if;
  return null;
end $$;
create trigger sync_quotes_from_lead_stage after update of stage on public.leads
for each row when (old.stage is distinct from new.stage and 'Perdido' in (old.stage, new.stage))
execute function public.sync_quotes_from_lead_stage();

-- Correção dos dados: orçamentos que ficaram em aberto em atendimentos já
-- perdidos antes desta regra. Também voltam se o atendimento for reaberto.
update public.rental_quotes q
set lead_lost_status = q.status, status = 'rejected'
from public.leads l
where l.id = q.lead_id and l.stage = 'Perdido' and q.status in ('draft', 'sent');
