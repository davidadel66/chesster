# 03: The French, Caro-Kann, Scandinavian and Dutch as Black

**What to build:** the French Defense, Caro-Kann Defense, Scandinavian Defense and Dutch Defense become studyable as Black, each with tree, evals, notes and stats, built one at a time with the stop-and-report checks. See the spec: "Drift guard", "Data" and "Further Notes".

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] **Builds:** each opening is built by id in the order french, caro-kann, scandinavian, dutch. Report per level: the root replies with your answers, node counts, main lines and veto lines.
- [ ] **Drift guard and replies:** both pass for each opening. Otherwise stop and report for that opening. A sound main-line answer may be added to the table only with the reason in the commit message.
- [ ] **Evals and notes:**
  - Evals are built.
  - Notes are written by content agents under the role rules.
  - notes-todo reports 0 missing.
- [ ] **Availability:** each opening is made available (shims, registry case) with stats built. Its tree and evals are committed together.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
