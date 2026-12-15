-- Orçamentos da planilha "ME FINANCEIRO 2026": a importação de atendimentos guardou
-- só o valor anotado (lead_import_history.original_amount_cents), sem orçamento no
-- sistema. Cria um orçamento por atendimento importado com valor, vinculado ao
-- atendimento e registrado em lead_import_history.confirmed_quote_id.
--
-- * Sem itens: só o total da planilha.
-- * Numeração própria (PLN-<atendimento>), para não consumir a sequência ORC-AAAA-NNNN.
-- * Atendimentos que já têm orçamento no sistema ficam como estão.
-- * O status segue a etapa da planilha; a trigger que avança o atendimento fica
--   desligada durante a carga para não mexer nas etapas já importadas.

alter table public.rental_quotes disable trigger advance_lead_from_quote;

with source as (
  select h.lead_id, h.original_amount_cents, h.original_stage, h.sheet_name, h.source_row,
         l.nome, l.document, l.email, coalesce(nullif(l.whatsapp, ''), l.phone) as phone,
         l.address, l.city, l.state, l.origin, l.interest_category_id, l.interest_category_name,
         l.customer_id, l.owner_id,
         coalesce(l.attended_on, h.imported_at::date) as quoted_on,
         c.nome as customer_name, c.document as customer_document, c.email as customer_email,
         c.phone as customer_phone, c.address as customer_address, c.city as customer_city,
         c.state as customer_state,
         s.nome as seller_name, s.email as seller_email
  from public.lead_import_history h
  join public.leads l on l.id = h.lead_id
  left join public.customers c on c.id = l.customer_id
  left join public.staff_users s on s.id = l.owner_id
  where h.original_amount_cents > 0
    and h.confirmed_quote_id is null
    and not exists (select 1 from public.rental_quotes q where q.lead_id = h.lead_id)
),
inserted as (
  insert into public.rental_quotes (
    quote_number, lead_id, customer_id,
    lead_name, lead_document, lead_email, lead_phone, lead_address, lead_city, lead_state,
    lead_origin, lead_interest_category_id, lead_interest_category_name,
    customer_name, customer_document, customer_email, customer_phone,
    customer_address, customer_city, customer_state,
    seller_id, seller_name, seller_email,
    start_date, subtotal_cents, total_cents, status, notes, created_at, updated_at
  )
  select
    'PLN-' || s.lead_id, s.lead_id, s.customer_id,
    coalesce(s.nome, ''), coalesce(s.document, ''), coalesce(s.email, ''), coalesce(s.phone, ''),
    coalesce(s.address, ''), coalesce(s.city, ''), coalesce(s.state, ''),
    case when s.origin in ('indicacao', 'google', 'instagram', 'facebook', 'visita_comercial',
      'ligacao_comercial', 'cliente', 'loja', 'whatsapp') then s.origin else 'cliente' end,
    s.interest_category_id, coalesce(s.interest_category_name, ''),
    coalesce(s.customer_name, ''), coalesce(s.customer_document, ''), coalesce(s.customer_email, ''),
    coalesce(s.customer_phone, ''), coalesce(s.customer_address, ''), coalesce(s.customer_city, ''),
    coalesce(s.customer_state, ''),
    s.owner_id, coalesce(s.seller_name, ''), coalesce(s.seller_email, ''),
    s.quoted_on, s.original_amount_cents::integer, s.original_amount_cents::integer,
    case upper(btrim(s.original_stage))
      when 'FECHADO' then 'approved'
      when 'ORÇAMENTO ENVIADO' then 'sent'
      when 'PERDIDO' then 'rejected'
      else 'draft'
    end,
    'Importado da planilha ' || s.sheet_name || ', linha ' || s.source_row || '. Sem itens: só o valor anotado.',
    s.quoted_on::timestamptz, now()
  from source s
  returning id, lead_id
)
update public.lead_import_history h
set confirmed_quote_id = i.id
from inserted i
where h.lead_id = i.lead_id;

alter table public.rental_quotes enable trigger advance_lead_from_quote;
