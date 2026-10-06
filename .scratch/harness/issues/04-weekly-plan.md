# 04: The weekly plan card

**What to build:** `POST /plan` from a summary of the record; the card on `#/progress` with a start button; regenerated when older than seven days or on demand (at most hourly). See the spec: "Weekly plan".

**Blocked by:** 01; gamification 05 (readiness) for the summary fields

**Status:** ready-for-agent

- [ ] **Client summary** (`src/coach/summary.ts`, pure, unit-tested): per opening and level: Ready, due, hotspots (top three), games and score, days practised this week; no keys, no username.
- [ ] **Server:** `server/prompts/plan.md`, `server/validate/plan.ts` (the opening, level and line named exist in the summary; one action; no numbers), 3 per hour per browser.
- [ ] **Golden set:** `evals/plan/cases.json` (20 synthetic records with expected targets) and the rubric.
- [ ] **Card:** text, why, the start button (`#/learn/<id>` with the line selected, in Practice), "New plan"; stored in `coach.plan`.
- [ ] **E2E:** stubbed plan renders and the button lands in Practice on that line; stale plan regenerates on load.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
