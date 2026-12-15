# Mega Gestor Rental

Aplicação interna da Mega Equipamentos, em `apps/gestor` no monorepo.
O Gestor é uma aplicação Angular independente publicada em Cloudflare Pages, com a API em Pages Functions.
Usa o mesmo Supabase para Google Auth, Storage e Postgres (via Drizzle). Não há cópia de dados.

## Desenvolvimento

```sh
nvm use
npm ci
npm run preview:local
```

O preview requer Docker em execução e Supabase CLI 3.6 ou compatível. O comando sobe um Supabase separado, aplica as migrações no primeiro início e carrega dados fictícios. O Wrangler serve o Gestor e a API com o Hyperdrive em modo local, conectado a esse banco. Nenhum projeto hospedado é necessário.

1. Abra [Leads](http://127.0.0.1:8788/leads) e clique em **Entrar na prévia local**.
2. Abra a [caixa de e-mail local](http://127.0.0.1:55424) e clique no link de acesso da mensagem. Use `127.0.0.1` em vez de `localhost`, para manter a sessão de login.
3. Teste as operações normalmente. As mudanças ficam no banco local; a chave PIX e o CNPJ de produção não são carregados. O login Google não faz parte dessa prévia.

Use `Ctrl+C` para fechar o servidor e `npm run preview:stop` para parar os contêineres sem apagar os dados. Depois de alterar código ou templates, execute `npm run preview:local` novamente para recompilar e aplicar novas migrações locais. Com o Supabase da prévia rodando, `npm run preview:reset` apaga os dados **somente da prévia** e restaura os exemplos.

O build local da prévia fica em `tmp/preview/dist`, separado do build de publicação. O login local só é exposto nesse build, no endereço de loopback. Para configurações explícitas de outro ambiente de desenvolvimento, nunca versione `.dev.vars` nem use o banco de produção para testes.

```sh
npm run typecheck
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
npm run deploy
```

## Ensaio de importação de leads

Com a prévia ligada, em `apps/gestor`, execute
`node scripts/preview-lead-import.mjs local/lead-import-example.json`.
O script só aceita o banco do Supabase local na porta 55422. O arquivo de exemplo é fictício.
Para validar vínculos, use um manifesto local revisado em `tmp/preview`; informe
`confirmedQuoteId` ou `confirmedContractId` apenas para documentos existentes conferidos.
Nunca versione um manifesto com dados de clientes.

Atribua um UUID por negociação na conciliação e **reutilize-o** mesmo se a planilha
for reordenada. Não use telefone, nome ou posição da linha como identidade.
A combinação fonte + UUID é única; uma repetição não altera o lead operacional.
Lote e posição registram a primeira carga. Alterações posteriores requerem revisão,
não uma nova chave. Campos originais e referência histórica não alimentam o financeiro.
Fechamento anterior ao atendimento ou em etapa não final fica apenas no histórico.
Este comando não é um importador de produção.

## Publicação em paralelo

- O piloto da listagem de Leads usa PrimeNG 22 e o tema em `src/app/mega-primeng-theme.ts`. Tailwind fica no layout e as outras telas continuam usando daisyUI durante a migração.
- Configure `PRIMEUI_LICENSE` no ambiente ou no arquivo local `apps/gestor/.env.local`, ignorado pelo Git. O build do Gestor inclui a chave de licença no bundle do navegador; nunca use esse mecanismo para segredos de servidor. O comando de deploy exige que a chave esteja configurada.

- Projeto Pages: `mega-gestor-rental`. Subdomínio: `gestor.megaequip.com.br`.
- DNS: CNAME do subdomínio para `mega-gestor-rental.pages.dev`, mantendo o DNS do domínio raiz na Netlify.
- A tela de entrada fica em `/login`. Mantenha `https://gestor.megaequip.com.br/gestor/login` na lista de redirecionamentos do Supabase: o Angular encaminha o callback OAuth para `/login` preservando os parâmetros. O Google continua usando o mesmo projeto Supabase.
- O Pages usa o binding `HYPERDRIVE` para conectar ao Supabase. `DATABASE_URL` é alternativa para desenvolvimento. As migrações em `../../supabase/migrations` não são executadas pelo deploy.
- As páginas operacionais ficam na raiz do subdomínio. Links antigos `/gestor/*` deixam de usar o prefixo, preservando parâmetros. O acesso à raiz requer sessão; sem sessão, o usuário é enviado a `/login`.

## Perfis de acesso

A API resolve o papel do usuário pelo vínculo ativo em `staff_users` e aplica a matriz de `src/gestor-permissions.ts` em cada requisição. A interface apenas reflete essas permissões, inclusive escondendo ações de escrita sem permissão.

| Papel | Áreas de gestão |
| --- | --- |
| `admin` | tudo, incluindo usuários e configurações |
| `vendedor` | leads, clientes, orçamentos e contratos |
| `operador` | estoque e contratos |
| `financeiro` | financeiro, recebíveis, PIX e categorias financeiras |

Todos leem catálogo, empresa e listam usuários; apenas o `admin` altera usuários e configurações. As senhas de Gmail e Instagram não são lidas nem gravadas pela API, pela interface ou por clientes Supabase autenticados.

## Checklist para trocar o link público

1. Abrir o subdomínio e concluir o login com uma conta ativa da equipe. Confirmar retorno ao novo domínio e acesso a Estoque e Contratos.
2. Confirmar que a API responde 401 sem sessão e 403 para uma sessão sem autorização.
3. Usar uma cobrança PIX pendente de teste. Conferir TXID e QR Code no contrato e na fatura; reexportar e conferir que nenhuma cobrança adicional foi criada. Não pagar ou dar baixa em cobrança real para validar o deploy.
4. Somente depois dos testes, atualizar o link Área Restrita no site público e preparar o redirecionamento dos favoritos antigos.

Desenvolvido pela [Cafeína Dev](https://cafeina.dev.br).
