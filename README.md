# Mega Equipamentos

Site público de locação de equipamentos em Caruaru e região e **Mega Gestor Rental**, a área interna da operação. O gestor reúne estoque, clientes, leads, orçamentos, contratos, recebimentos, financeiro e emissão de PDFs.

- [Site público](https://megaequip.com.br/)
- [Área restrita](https://megaequip.com.br/area-restrita) (acesso por Google, para usuários autorizados)

## Desenvolvimento local

Use Node 24 LTS (24.15 ou superior na linha 24) e npm.

```bash
nvm use
npm ci
cp .env.example .env
npm run dev:netlify
```

- [localhost:8888](http://localhost:8888/) executa o site com as Netlify Functions.
- `npm start` serve apenas o Angular em [localhost:4200](http://localhost:4200/); não substitui o ambiente integrado para fluxos do gestor.
- Configure `DATABASE_URL` para a API do gestor, `SUPABASE_URL` e `SUPABASE_ANON_KEY` para o projeto Supabase e, quando necessário, `SUPABASE_SERVICE_ROLE_KEY` apenas no servidor. `GEMINI_API_KEY` habilita o consultor virtual.
- Use um ambiente de teste para validar fluxos que gravam no banco. Não versione o `.env` nem credenciais.

## Arquitetura

| Caminho | Responsabilidade |
| --- | --- |
| `src/app` | Angular, catálogo público e Mega Gestor Rental |
| `netlify/functions` | API autenticada do gestor e integrações |
| `src/server/db` | Schema Drizzle e conexão Postgres |
| `supabase/migrations` | Histórico de migrações SQL |
| `scripts/images` | Preparação de imagens com Sharp e edição opcional com OpenAI |

O site combina pré-renderização e SSR. As rotas protegidas são renderizadas no navegador e usam Supabase Auth; as fotos são armazenadas no Supabase Storage. A API do gestor acessa o banco via Drizzle, sem expor a conexão ao navegador.

## Build e testes

```bash
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

O build de produção fica em `dist/mega-equipamentos/`. Os testes headless exigem Chrome ou Chromium; defina `CHROME_BIN` quando ele não estiver no caminho padrão.

Para auditar a home pública com Lighthouse, indique o perfil e guarde o relatório fora do repositório:

```bash
npx lighthouse https://megaequip.com.br/ --output=html --output-path=/tmp/mega-lighthouse-mobile.html
npx lighthouse https://megaequip.com.br/ --preset=desktop --output=html --output-path=/tmp/mega-lighthouse-desktop.html
```

As tags do Google Tag Manager só carregam após o visitante habilitar cookies de publicidade no rodapé. O feed do Instagram é acessado pelo link na home, sem carregar scripts de terceiros na página.

## Imagens e banco

- `npm run images:catalog -- --mode=all --dry-run`: simula a padronização de equipamentos.
- `npm run images:categories -- --mode=all --dry-run`: simula a criação das capas das categorias.
- `npm run images:institutional -- --mode=all --dry-run`: simula o tratamento das fotos institucionais.
- `npm run images:home`: regenera as miniaturas e variantes da home depois de atualizar as imagens de origem.
- `npm run db:generate`: gera SQL a partir do schema Drizzle. Revise o SQL e complemente as políticas e triggers necessários antes de aplicar migrações com a Supabase CLI.

## Publicação

A Netlify publica a partir da `main`, conforme `netlify.toml`. Atualize a versão e o lockfile, valide o build e os testes e marque o commit com `vX.Y.Z`. O rodapé lê a versão de `package.json`.

Desenvolvido pela [Cafeína Dev](https://cafeina.dev.br).
