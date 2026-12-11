# AGENTS.md

- Use Node 24 and the npm lockfile. Run `npm run typecheck`, `npm run build`, and `npm test -- --watch=false --browsers=ChromeHeadless`.
- Keep database credentials and Drizzle server-side. The API must validate the Supabase session and staff authorization before touching the database.
- Do not run schema changes automatically at request time. Maintain reviewed SQL in `supabase/migrations`.
- Do not redirect the public site to this project until the Google callback and PIX flow have passed the cutover checklist in the README.
