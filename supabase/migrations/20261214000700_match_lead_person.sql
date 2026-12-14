-- Atendimento novo sem pessoa escolhida: antes de bind_lead criar um
-- cadastro, procura um existente com o mesmo CPF/CNPJ ou o mesmo telefone
-- (últimos 8 dígitos) e vincula a ele (issue #11). Vale para qualquer
-- origem (formulário, site, importação). Nome sozinho não basta, por causa
-- de homônimos. O nome do gatilho começa com "a_" para rodar antes de
-- bind_lead, já que gatilhos do mesmo evento rodam em ordem alfabética.
create function public.match_lead_person() returns trigger language plpgsql
set search_path='' as $$
declare
  doc text := regexp_replace(coalesce(new.document, ''), '\D', '', 'g');
  phones text[] := array_remove(array[
    nullif(right(regexp_replace(coalesce(new.whatsapp, ''), '\D', '', 'g'), 8), ''),
    nullif(right(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), 8), '')], null);
begin
  if new.customer_id is not null then return new; end if;
  phones := array(select p from unnest(phones) p where length(p) = 8);
  if length(doc) not in (11, 14) and cardinality(phones) = 0 then return new; end if;
  select c.id into new.customer_id
  from public.customers c
  where c.status = 'active' and (
    (length(doc) in (11, 14) and regexp_replace(c.document, '\D', '', 'g') = doc)
    or right(regexp_replace(c.whatsapp, '\D', '', 'g'), 8) = any(phones)
    or right(regexp_replace(c.phone, '\D', '', 'g'), 8) = any(phones))
  order by (length(doc) in (11, 14) and regexp_replace(c.document, '\D', '', 'g') = doc) desc,
    c.is_customer desc,
    (select count(*) from public.rental_contracts r where r.customer_id = c.id) desc,
    c.id
  limit 1;
  return new;
end $$;
revoke all on function public.match_lead_person() from public, anon, authenticated;

create trigger a_match_lead_person before insert on public.leads
  for each row execute function public.match_lead_person();
