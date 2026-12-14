alter table public.leads
  drop constraint leads_stage_check,
  add constraint leads_stage_check check (stage in ('Novo','Em contato','Orçamento enviado','Negociação','Sem retorno','Fechado','Perdido')),
  add column follow_up_on date,
  add column loss_reason text not null default '',
  add column stage_movements jsonb not null default '[]';

-- Start the timeline with real writes only; do not invent transition dates for existing leads.
create function public.record_lead_movement() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.stage_movements := old.stage_movements;
    if old.stage = new.stage then return new; end if;
  else
    new.stage_movements := '[]'::jsonb;
  end if;
  new.stage_movements := new.stage_movements || jsonb_build_array(jsonb_build_object(
    'stage', new.stage, 'at', statement_timestamp()));
  if new.stage in ('Fechado','Perdido') then
    new.follow_up_on := null;
  else
    new.closed_on := null;
  end if;
  if new.stage <> 'Perdido' then new.loss_reason := ''; end if;
  return new;
end $$;
create trigger record_lead_movement before insert or update on public.leads
for each row execute function public.record_lead_movement();

-- A rejected or expired proposal alone does not lose a lead: it may have other proposals.
create function public.advance_lead_from_quote() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (old.status, old.lead_id) is not distinct from (new.status, new.lead_id) then return null; end if;
  end if;
  update public.leads
  set stage = case when new.status = 'approved' then 'Negociação' else 'Orçamento enviado' end
  where id = new.lead_id and status = 'active'
    and (stage in ('Novo','Em contato','Sem retorno') or (stage = 'Orçamento enviado' and new.status = 'approved'));
  return null;
end $$;
create trigger advance_lead_from_quote after insert or update of status, lead_id on public.rental_quotes
for each row when (new.lead_id is not null and new.status in ('sent','approved'))
execute function public.advance_lead_from_quote();

create function public.win_lead_from_contract() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.leads l set stage = 'Fechado',
    closed_on = greatest((statement_timestamp() at time zone 'America/Recife')::date, l.attended_on)
  from public.rental_quotes q where q.id = new.source_quote_id and q.lead_id = l.id
    and l.status = 'active' and l.stage not in ('Fechado','Perdido');
  return null;
end $$;
create trigger win_lead_from_contract after insert on public.rental_contracts
for each row when (new.source_quote_id is not null and new.status = 'active')
execute function public.win_lead_from_contract();
