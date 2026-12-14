-- Disponibilidade (issue #6): quantas peças do modelo estão paradas em manutenção.
alter table public.equipments
  add column maintenance_quantity integer not null default 0,
  add constraint equipments_maintenance_quantity_check check (maintenance_quantity >= 0);
