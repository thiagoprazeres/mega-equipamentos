# Mega Equipamentos

Monorepo do [site público](https://megaequip.com.br/) e do [Mega Gestor Rental](https://gestor.megaequip.com.br/). São dois aplicativos Angular com instalações e publicações independentes.

| Caminho | Responsabilidade |
| --- | --- |
| `apps/site` | Vitrine, catálogo público, consultor virtual e Netlify Functions |
| `apps/gestor` | Dashboard, operação e financeiro, com API autenticada em Cloudflare Pages Functions |
| `packages/catalogo` | Tipos e utilitários de preço compartilhados, sem dependências de servidor |
| `supabase` | Histórico único das migrações SQL e snapshots do Drizzle |

## Desenvolvimento

Use Node 24 LTS: `nvm use` na raiz.

```sh
npm --prefix apps/site ci
npm --prefix apps/gestor ci
```

- Site: copie `apps/site/.env.example` para `apps/site/.env` e execute `npm --prefix apps/site run dev:netlify` ([localhost:8888](http://localhost:8888/)). O catálogo usa leitura pública do Supabase e tem fallback local; `GEMINI_API_KEY` habilita o consultor.
- Gestor: copie `apps/gestor/.dev.vars.example` para `apps/gestor/.dev.vars` e execute `npm --prefix apps/gestor start` ([localhost:8788](http://localhost:8788/)). Use credenciais de teste apenas no servidor.
- Gere alterações de schema com `npm --prefix apps/gestor run db:generate`. Revise o SQL, acrescente políticas e triggers em `supabase/migrations` e aplique pelo Supabase CLI quando autorizado. Deploys não executam migrações.

## Verificação

```sh
npm --prefix apps/site run build
npm --prefix apps/site test -- --watch=false --browsers=ChromeHeadless
npm --prefix apps/gestor run typecheck
npm --prefix apps/gestor run build
npm --prefix apps/gestor test -- --watch=false --browsers=ChromeHeadless
```

Defina `CHROME_BIN` se o Chrome ou Chromium não estiver no caminho padrão. Ao medir Lighthouse, use um build otimizado e registre rota, dispositivo e ambiente.

## Publicação

- **Site:** a Netlify publica a partir da `main`, com base `apps/site` definida em `netlify.toml`. Mudanças exclusivas de `apps/gestor` não disparam um novo build do site.
- **Gestor:** execute `npm --prefix apps/gestor run deploy` para publicar no projeto Cloudflare Pages `mega-gestor-rental` via Wrangler. O binding Hyperdrive usa o mesmo Supabase, sem expor a conexão ao navegador.
- Antes de publicar alterações nos redirecionamentos da Netlify, valide o login Google e a geração de PIX no subdomínio seguindo o [checklist do Gestor](apps/gestor/README.md).

Desenvolvido pela [Cafeína Dev](https://cafeina.dev.br).
