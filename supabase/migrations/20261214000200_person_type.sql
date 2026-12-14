alter table public.customers add column person_type text check (person_type in ('PF','PJ'));
alter table public.leads add column person_type text check (person_type in ('PF','PJ'));
