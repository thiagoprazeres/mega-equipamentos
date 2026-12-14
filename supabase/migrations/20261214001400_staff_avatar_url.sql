-- A lista da equipe lia auth.users direto para pegar a foto, e o papel do
-- gestor em produção (mega_gestor_app) não tem nem deve ter acesso a essa
-- tabela. Esta função devolve só a URL da foto.
create or replace function public.staff_avatar_url(p_auth_user_id uuid, p_email text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture')
  from auth.users u
  where u.id = p_auth_user_id
    or (p_auth_user_id is null and coalesce(p_email, '') <> '' and lower(u.email) = lower(p_email))
  order by (u.id = p_auth_user_id) desc nulls last
  limit 1
$$;
revoke all on function public.staff_avatar_url(uuid, text) from public, anon, authenticated;
do $$
begin
  if exists (select from pg_roles where rolname = 'mega_gestor_app') then
    grant execute on function public.staff_avatar_url(uuid, text) to mega_gestor_app;
  end if;
  if exists (select from pg_roles where rolname = 'mega_gestor_api') then
    grant execute on function public.staff_avatar_url(uuid, text) to mega_gestor_api;
  end if;
end $$;
