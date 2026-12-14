-- Registro da operação do dia: quando o equipamento foi entregue ao cliente e
-- quando foi coletado (baixa da devolução).
alter table public.rental_contracts
  add column delivered_at timestamptz,
  add column returned_at timestamptz;
