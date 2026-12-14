-- Funil com quatro etapas: Entrada (Novo), Proposta enviada (Orçamento
-- enviado), Ganho (Fechado) e Perdido. As etapas intermediárias antigas são
-- agrupadas; o histórico de movimentações mantém os nomes antigos.
-- A correção de dados não gera movimentação nem altera updated_at.
alter table public.leads disable trigger record_lead_movement;
alter table public.leads disable trigger leads_set_updated_at;

update public.leads set stage = 'Novo' where stage = 'Em contato';
update public.leads set stage = 'Orçamento enviado' where stage in ('Negociação', 'Sem retorno');

alter table public.leads enable trigger record_lead_movement;
alter table public.leads enable trigger leads_set_updated_at;

alter table public.leads drop constraint leads_stage_check;
alter table public.leads add constraint leads_stage_check
  check (stage in ('Novo', 'Orçamento enviado', 'Fechado', 'Perdido'));
