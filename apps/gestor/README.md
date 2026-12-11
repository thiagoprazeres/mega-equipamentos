# Mega Gestor Rental

Aplicação interna da Mega Equipamentos, em `apps/gestor` no monorepo.
O Gestor é uma aplicação Angular independente publicada em Cloudflare Pages, com a API em Pages Functions.
Usa o mesmo Supabase para Google Auth, Storage e Postgres (via Drizzle). Não há cópia de dados.

## Desenvolvimento

```sh
nvm use
npm ci
cp .dev.vars.example .dev.vars
npm start
```

O Wrangler serve a aplicação e a API em `http://localhost:8788`. Configure apenas no servidor `DATABASE_URL`, `SUPABASE_URL` e `SUPABASE_ANON_KEY`. Nunca versione `.dev.vars`. Use um ambiente de teste para operações de gravação.

```sh
npm run typecheck
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
npm run deploy
```

## Publicação em paralelo

- Projeto Pages: `mega-gestor-rental`. Subdomínio: `gestor.megaequip.com.br`.
- DNS: CNAME do subdomínio para `mega-gestor-rental.pages.dev`, mantendo o DNS do domínio raiz na Netlify.
- A tela de entrada fica em `/login`. Mantenha `https://gestor.megaequip.com.br/gestor/login` na lista de redirecionamentos do Supabase: o Angular encaminha o callback OAuth para `/login` preservando os parâmetros. O Google continua usando o mesmo projeto Supabase.
- O Pages usa o binding `HYPERDRIVE` para conectar ao Supabase. `DATABASE_URL` é alternativa para desenvolvimento. As migrações em `../../supabase/migrations` não são executadas pelo deploy.
- As páginas operacionais ficam na raiz do subdomínio. Links antigos `/gestor/*` deixam de usar o prefixo, preservando parâmetros. O acesso à raiz requer sessão; sem sessão, o usuário é enviado a `/login`.

## Checklist para trocar o link público

1. Abrir o subdomínio e concluir o login com uma conta ativa da equipe. Confirmar retorno ao novo domínio e acesso a Estoque e Contratos.
2. Confirmar que a API responde 401 sem sessão e 403 para uma sessão sem autorização.
3. Usar uma cobrança PIX pendente de teste. Conferir TXID e QR Code no contrato e na fatura; reexportar e conferir que nenhuma cobrança adicional foi criada. Não pagar ou dar baixa em cobrança real para validar o deploy.
4. Somente depois dos testes, atualizar o link Área Restrita no site público e preparar o redirecionamento dos favoritos antigos.

Desenvolvido pela [Cafeína Dev](https://cafeina.dev.br).
