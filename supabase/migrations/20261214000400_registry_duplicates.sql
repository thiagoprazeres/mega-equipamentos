-- Existing ambiguous documents remain available for review.
create function public.guard_person_document() returns trigger language plpgsql
set search_path='' as $$
declare doc text := upper(regexp_replace(new.document,'[.[:space:]/-]','','g'));
begin
  if length(doc) not in (11,14) or (tg_op='UPDATE' and
     upper(regexp_replace(old.document,'[.[:space:]/-]','','g'))=doc) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('person:'||doc));
  if exists(select from public.customers where id<>new.id and
     upper(regexp_replace(document,'[.[:space:]/-]','','g'))=doc) then
    raise exception using errcode='MG001', message='Documento já cadastrado';
  end if;
  return new;
end $$;
create trigger guard_document before insert or update of document on public.customers
for each row execute function public.guard_person_document();

create function public.guard_contact_name() returns trigger language plpgsql
set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtext('contacts:'||new.person_id));
  if exists(select from public.person_contacts where person_id=new.person_id
    and lower(trim(name))=lower(trim(new.name))) then
    raise exception using errcode='MG002', message='Contato já cadastrado';
  end if;
  return new;
end $$;
create trigger guard_contact before insert on public.person_contacts
for each row execute function public.guard_contact_name();
