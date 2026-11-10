# 04: Deploy on Vercel

**What to build:** The Vercel project: static build plus functions, environment, the daily backstop cron, preview deployments; the smoke script; docs. See the spec: "Environment and deploy".

**Blocked by:** 03

**Status:** ready-for-agent

- [x] `vercel.json` (Vite, daily backstop cron), `.vercelignore`; `api/` typechecked by `tsconfig.tools.json` inside `npm run build`; the engine files land in `public/engine/` through the prebuild hook, so Vercel serves them.
- [x] Environment in Vercel and `CRON_SECRET` (the wizard's step 5), the `pg_cron` schedule (`supabase/cron.sql`; removed 2026-11-09 by ADR 0004, visits sync now).
- [x] `npm run smoke-account -- <url>`: the app, the engine files, the functions' 401s without credentials.
- [x] `CLAUDE.md`, `docs/decisions.md`, backlog.
- [x] **Gates:** unit, lint, build, e2e; the smoke run is David's after the first deploy (needs the real project).
