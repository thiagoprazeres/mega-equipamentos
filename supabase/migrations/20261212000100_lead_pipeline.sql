alter table public.leads
  add column stage text not null default 'Novo' check (stage in ('Novo','Em contato','Orçamento enviado','Sem retorno','Fechado','Perdido')),
  add column attended_on date,
  add column closed_on date,
  add column next_action text not null default '',
  add column owner_id integer references public.staff_users(id) on delete set null,
  add column equipment_id integer references public.equipments(id) on delete set null,
  add constraint leads_date_order check (closed_on >= attended_on);

alter table public.rental_contracts add column source_quote_id integer references public.rental_quotes(id) on delete set null;
create index rental_contracts_source_quote_idx on public.rental_contracts(source_quote_id);
update public.rental_contracts c set source_quote_id = q.id
from public.rental_quotes q
where split_part(c.notes, E'\n', 1) = 'Convertido do orçamento ' || q.quote_number || '.';
