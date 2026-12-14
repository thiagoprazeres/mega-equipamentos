alter table public.leads add column equipment_ids integer[] not null default '{}';
update public.leads set equipment_ids = array[equipment_id] where equipment_id is not null;
