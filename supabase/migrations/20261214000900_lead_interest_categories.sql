-- Um atendimento pode ter mais de um grupo de interesse. interest_category_id
-- continua guardando o primeiro, para quem ainda lê só essa coluna.
alter table public.leads
  add column interest_category_ids integer[] not null default '{}';

update public.leads
set interest_category_ids = array[interest_category_id]
where interest_category_id is not null;

create index leads_interest_category_ids_idx on public.leads using gin (interest_category_ids);
