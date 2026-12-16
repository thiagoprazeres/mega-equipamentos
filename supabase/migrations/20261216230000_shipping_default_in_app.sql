-- O frete padrão (R$ 60) passa a viver só em packages/catalogo/prices.ts
-- (DEFAULT_SHIPPING_CENTS). O Gestor e o site sempre gravam o frete, então o
-- padrão da coluna deixa de repetir o valor.
alter table public.rental_contracts alter column shipping_cents set default 0;
