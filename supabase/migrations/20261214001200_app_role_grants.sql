-- O papel do gestor em produção (mega_gestor_app) não recebeu acesso a duas
-- tabelas novas: a lista de Atendimentos falhava com 42501 ao ler
-- lead_import_history, e os vínculos PF↔PJ usam person_links.
do $$
begin
  if exists (select from pg_roles where rolname = 'mega_gestor_app') then
    grant select on public.lead_import_history to mega_gestor_app;
    drop policy if exists app_lead_import_history on public.lead_import_history;
    create policy app_lead_import_history on public.lead_import_history
      for select to mega_gestor_app using (true);

    grant select, insert, delete on public.person_links to mega_gestor_app;
    drop policy if exists app_person_links on public.person_links;
    create policy app_person_links on public.person_links
      for all to mega_gestor_app using (true) with check (true);
  end if;
end $$;
