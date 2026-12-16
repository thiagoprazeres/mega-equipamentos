-- Issue #34: contrato de renovação aparecia como entrega na Logística.
--
-- renewed_from_id liga o contrato novo ao contrato que ele renova. Um contrato
-- é renovação quando o anterior foi baixado como "Renovado" (status closed,
-- código CR), é do mesmo cliente e o novo começa no dia seguinte ao fim do
-- anterior (ou no mesmo dia). A renovação herda a entrega do anterior: o
-- equipamento já está na obra.

alter table public.rental_contracts
  add column if not exists renewed_from_id integer
    references public.rental_contracts(id) on delete set null;

alter table public.rental_contracts
  drop constraint if exists rental_contracts_renewed_from_not_self;
alter table public.rental_contracts
  add constraint rental_contracts_renewed_from_not_self
    check (renewed_from_id is null or renewed_from_id <> id);

-- Cada contrato é renovado por no máximo um contrato.
create unique index if not exists rental_contracts_renewed_from_id_key
  on public.rental_contracts(renewed_from_id) where renewed_from_id is not null;

-- Contrato novo criado depois que o anterior já foi marcado como "Renovado".
create or replace function public.link_contract_renewal_on_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_prev_id integer;
  v_prev_delivered timestamptz;
begin
  if new.renewed_from_id is null and new.customer_id is not null and new.status <> 'cancelled' then
    select p.id, p.delivered_at into v_prev_id, v_prev_delivered
    from public.rental_contracts p
    where p.customer_id = new.customer_id
      and p.status = 'closed' and p.operational_code = 'CR'
      and new.start_date between p.end_date and p.end_date + 1
      and not exists (select 1 from public.rental_contracts n where n.renewed_from_id = p.id)
    order by p.end_date desc, p.id desc
    limit 1;
    new.renewed_from_id := v_prev_id;
  elsif new.renewed_from_id is not null then
    select p.delivered_at into v_prev_delivered from public.rental_contracts p where p.id = new.renewed_from_id;
  end if;

  if new.renewed_from_id is not null and new.delivered_at is null then
    new.delivered_at := v_prev_delivered;
  end if;
  return new;
end $$;

drop trigger if exists link_contract_renewal_on_insert on public.rental_contracts;
create trigger link_contract_renewal_on_insert
  before insert on public.rental_contracts
  for each row execute function public.link_contract_renewal_on_insert();

-- Contrato anterior marcado como "Renovado" (CR) quando o novo já existe.
create or replace function public.link_contract_renewal_on_renew() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.operational_code = 'CR' and new.status = 'closed' and new.customer_id is not null
     and old.operational_code is distinct from 'CR'
     and not exists (select 1 from public.rental_contracts x where x.renewed_from_id = new.id) then
    update public.rental_contracts n
    set renewed_from_id = new.id,
      delivered_at = coalesce(n.delivered_at, new.delivered_at)
    where n.id = (
      select c.id from public.rental_contracts c
      where c.customer_id = new.customer_id and c.id <> new.id
        and c.renewed_from_id is null and c.status in ('active', 'draft')
        and c.start_date between new.end_date and new.end_date + 1
      order by c.start_date, c.id
      limit 1
    );
  end if;
  return new;
end $$;

drop trigger if exists link_contract_renewal_on_renew on public.rental_contracts;
create trigger link_contract_renewal_on_renew
  after update of operational_code, status on public.rental_contracts
  for each row execute function public.link_contract_renewal_on_renew();

-- Contratos que já existem: mesma regra. Cada anterior liga a um só contrato
-- novo (o que começa primeiro) e cada novo a um só anterior (o mais recente).
with pairs as (
  select distinct on (n.id) n.id as next_id, p.id as prev_id, p.delivered_at as prev_delivered, n.start_date
  from public.rental_contracts p
  join public.rental_contracts n
    on n.customer_id = p.customer_id and n.id <> p.id
   and n.start_date between p.end_date and p.end_date + 1
   and n.status <> 'cancelled' and n.renewed_from_id is null
  where p.status = 'closed' and p.operational_code = 'CR'
    and not exists (select 1 from public.rental_contracts x where x.renewed_from_id = p.id)
  order by n.id, p.end_date desc, p.id desc
), unique_pairs as (
  select distinct on (prev_id) next_id, prev_id, prev_delivered
  from pairs
  order by prev_id, start_date, next_id
)
update public.rental_contracts n
set renewed_from_id = u.prev_id,
  delivered_at = coalesce(n.delivered_at, u.prev_delivered)
from unique_pairs u
where n.id = u.next_id;
