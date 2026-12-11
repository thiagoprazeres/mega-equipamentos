-- Run once in the Mega Equipamentos Supabase SQL Editor as postgres.
-- Replace the placeholder locally with a strong, unique password before running.
-- Never commit or share the resulting SQL or connection URL with the real password.
begin;

do $$
declare
  app_password text := 'REPLACE_LOCALLY_WITH_A_UNIQUE_PASSWORD';
  table_name text;
  seq_name text;
begin
  if length(app_password) < 32 or app_password like 'REPLACE_LOCALLY%' then
    raise exception 'Set a unique password of at least 32 characters before running this script';
  end if;
  execute format(
    'create role mega_gestor_app login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password %L',
    app_password
  );

  foreach table_name in array array[
    'categories', 'equipments', 'equipment_prices', 'customers', 'leads',
    'staff_users', 'company_profile', 'rental_contracts', 'rental_contract_items',
    'invoice_pix_charges', 'financial_transactions', 'financial_transaction_categories',
    'rental_quotes', 'rental_quote_items'
  ] loop
    execute format('grant select on public.%I to mega_gestor_app', table_name);
    if table_name <> 'categories' then
      execute format('grant insert, update on public.%I to mega_gestor_app', table_name);
    end if;
    if table_name in ('rental_contract_items', 'rental_quote_items', 'financial_transaction_categories') then
      execute format('grant delete on public.%I to mega_gestor_app', table_name);
    end if;

    -- The API checks Supabase staff authorization before acquiring the DB connection.
    -- This policy applies only to the dedicated server login; GRANT limits its operations.
    execute format(
      'create policy mega_gestor_app_access on public.%I to mega_gestor_app using (true) with check (true)',
      table_name
    );

    if table_name not in ('categories', 'equipment_prices') then
      seq_name := pg_get_serial_sequence(format('public.%I', table_name), 'id');
      if seq_name is not null then
        execute format('grant usage on sequence %s to mega_gestor_app', seq_name);
      end if;
    end if;
  end loop;
end $$;

grant connect on database postgres to mega_gestor_app;
grant usage on schema public to mega_gestor_app;
grant usage on sequence public.rental_contract_number_seq, public.rental_quote_number_seq
  to mega_gestor_app;

commit;
