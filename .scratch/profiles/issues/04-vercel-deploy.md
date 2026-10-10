# 04: Deploy on Vercel

**What to build:** The Vercel project: static build plus functions, environment, the daily backstop cron, preview deployments; the smoke script; docs. See the spec: "Environment and deploy".

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] `vercel.json`, `tsconfig.api.json` in `npm run build`, the engine files served from `public/engine/` (bot games) on Vercel.
- [ ] Environment in Vercel (the wizard), `CRON_SECRET`, the cron.
- [ ] `npm run smoke-account` against the deployed URL.
- [ ] `CLAUDE.md` (stack, commands, gotchas: secrets, functions never import React), `docs/decisions.md` (accounts on Supabase; Vercel), backlog.
- [ ] **Gates:** as 01, plus the smoke run.
