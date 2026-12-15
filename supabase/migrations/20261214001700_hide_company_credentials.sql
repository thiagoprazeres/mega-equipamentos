-- The credential columns remain for external operations, but the Gestor API no longer
-- reads or writes them and authenticated Supabase clients must not select them.
revoke select, insert, update on table public.company_profile from anon, authenticated;

grant select (
  id, legal_name, trade_name, document, pix_key, email, phone, whatsapp,
  address, city, state, zip_code, instagram_login, contract_terms, created_at, updated_at
)
on table public.company_profile to authenticated;

grant insert (
  id, legal_name, trade_name, document, pix_key, email, phone, whatsapp,
  address, city, state, zip_code, instagram_login, contract_terms, created_at, updated_at
)
on table public.company_profile to authenticated;

grant update (
  legal_name, trade_name, document, pix_key, email, phone, whatsapp,
  address, city, state, zip_code, instagram_login, contract_terms, updated_at
)
on table public.company_profile to authenticated;
