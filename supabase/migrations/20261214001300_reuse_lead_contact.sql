-- Atendimento novo cujo contato já está cadastrado para a pessoa falhava com
-- "Contato já cadastrado" (MG002). Passa a ligar ao contato existente.
create or replace function public.bind_lead_identity() returns trigger language plpgsql
set search_path='' as $$
declare p public.customers; linked boolean;
begin
  if tg_op='UPDATE' then
    if old.customer_id is not null and new.customer_id is null then new.customer_id:=old.customer_id; end if;
    if old.customer_id is distinct from new.customer_id or old.customer_id is null
       or old.contact_name is distinct from new.contact_name or old.nome is distinct from new.nome
       or old.document is distinct from new.document or old.contact_id is distinct from new.contact_id then
      insert into public.lead_identity_history(lead_id,previous_identity) values(old.id,to_jsonb(old));
    end if;
  end if;
  if new.customer_id is null then
    insert into public.customers(nome,document,person_type,email,phone,whatsapp,address,zip_code,city,state,is_customer)
      values(new.nome,new.document,new.person_type,new.email,new.phone,new.whatsapp,new.address,new.zip_code,new.city,new.state,false)
      returning id into new.customer_id;
  else
    select * into strict p from public.customers where id=new.customer_id for update;
    linked:=p.is_customer or exists(select from public.leads where customer_id=p.id and id<>new.id);
    if tg_op='UPDATE' and old.customer_id=p.id and not linked then
      update public.customers set nome=new.nome,document=new.document,person_type=new.person_type,
        email=new.email,phone=new.phone,whatsapp=new.whatsapp,address=new.address,
        zip_code=new.zip_code,city=new.city,state=new.state where id=p.id;
    else
      new.nome:=p.nome; new.document:=p.document; new.person_type:=p.person_type;
    end if;
  end if;
  if tg_op='UPDATE' and new.customer_id is distinct from old.customer_id and new.contact_id is not distinct from old.contact_id then
    new.contact_id:=null;
  end if;
  if new.contact_id is not null then
    select name into strict new.contact_name from public.person_contacts
      where id=new.contact_id and person_id=new.customer_id;
  elsif trim(new.contact_name)<>'' then
    -- Reaproveita o contato com o mesmo nome em vez de recusar o atendimento.
    select id into new.contact_id from public.person_contacts
      where person_id=new.customer_id and lower(trim(name))=lower(trim(new.contact_name))
      order by id limit 1;
    if new.contact_id is null then
      insert into public.person_contacts(person_id,name) values(new.customer_id,new.contact_name)
        returning id into new.contact_id;
    end if;
  end if;
  return new;
end $$;
