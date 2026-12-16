# AGENTS.md

## Development

- Use Node 24 LTS (`.nvmrc`) and install from the lockfile with `npm ci`.
- Run app commands in `apps/site` or `apps/gestor`, or use `npm --prefix apps/<app>` from the root. Each app has its own lockfile.
- Run `npm run build` and `npm test -- --watch=false --browsers=ChromeHeadless` before shipping.
- Use `npm run dev:netlify` when testing routes that depend on Netlify Functions.

## Angular and TypeScript

- Keep strict typing; prefer inference where clear and `unknown` over `any`.
- Use standalone components (the Angular default), lazy feature routes, signals and `computed` for derived state. Prefer `OnPush` for new components.
- Keep components focused; prefer `input()`, `output()`, reactive forms and `inject()`. Use the decorator's `host` property for host bindings and listeners.
- Use native template control flow, class/style bindings and the async pipe for observables. Prefer `NgOptimizedImage` for compatible static images. Give images intrinsic dimensions and prioritize only assets needed immediately.

## Application Boundaries

- Keep Drizzle, database connections and private credentials on the server. Use the authenticated gestor API from Angular; keep Supabase Auth and Storage on their existing paths.
- Review generated SQL and keep database changes in Supabase migrations, including any required policies and triggers. Do not apply migrations to production unless requested.
- Apply migrations to production with the Supabase CLI (`supabase db push` on the linked project) so the history keeps the file versions. Do not apply them through the dashboard or the Supabase MCP, which record the time of application as the version.
- Verify public pages with an optimized build and record the route, device profile and environment when reporting Lighthouse scores.
- Use `package.json` as the release version source. Commit the lockfile and match release tags to that version (`vX.Y.Z`).
