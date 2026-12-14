insert into public.staff_users (nome, email, role)
values
  ('Equipe de teste', 'equipe@example.test', 'admin'),
  ('Vendedor de teste', 'vendas@example.test', 'vendedor');

-- The base company migration contains the live PIX key and uses CNPJ as fallback.
update public.company_profile
set legal_name = 'Empresa de teste', trade_name = 'Mega Gestor Preview',
    document = '', pix_key = '', email = 'empresa@example.test', phone = '',
    whatsapp = '', address = '', zip_code = ''
where id = 1;

insert into public.customers (nome, email, address, city, state)
values ('Cliente de teste', 'cliente@example.test', 'Rua de Teste, 100', 'Caruaru', 'PE');

insert into public.leads (nome, email, phone, origin, interest_category_name, status)
values
  ('Construtora Horizonte de Teste', 'obras@example.test', '(81) 99999-0001', 'indicacao', 'Andaimes', 'active'),
  ('Oficina Modelo', 'contato@example.test', '', 'loja', 'Ferramentas', 'active'),
  ('Lead arquivado de teste', '', '', 'whatsapp', '', 'archived');
