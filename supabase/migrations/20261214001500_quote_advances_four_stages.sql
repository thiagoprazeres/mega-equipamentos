-- Com o funil de 4 etapas, orçamento enviado ou aprovado leva o atendimento
-- para "Orçamento enviado" (Proposta enviada). Antes a aprovação tentava
-- "Negociação", que não existe mais, e o salvamento do orçamento falhava.
create or replace function public.advance_lead_from_quote() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (old.status, old.lead_id) is not distinct from (new.status, new.lead_id) then return null; end if;
  end if;
  update public.leads
  set stage = 'Orçamento enviado'
  where id = new.lead_id and status = 'active' and stage = 'Novo';
  return null;
end $$;
