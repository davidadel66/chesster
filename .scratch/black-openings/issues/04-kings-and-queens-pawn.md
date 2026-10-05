# 04: The King's Pawn Game and Queen's Pawn Game as Black

**What to build:** 1…e5 and 1…d5 become studyable as Black. Their trees branch on all of White's tries. The Italian, Ruy Lopez and Scotch, and the London and Queen's Gambit, appear as branches with main lines reaching about move 7. Existing notes are reused wherever the same position and move appear. See the spec: "Data" and "Further Notes".

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] **Builds:** `kings-pawn` then `queens-pawn` are built by id.
  - Report per level: root replies with your answers, node counts and veto lines.
  - Report how deep the Italian, Ruy Lopez, Scotch, London and Queen's Gambit main lines reach.
- [ ] **Checks:** the drift guard and the 2-reply check pass. Otherwise stop and report.
- [ ] **Evals and notes:**
  - Evals are built.
  - Notes reuse matching keys from the old `<id>-black` notes files (and the White notes) when they pass the role rules. The rest are written by content agents.
  - notes-todo reports 0 missing, and the report says how many notes were reused.
- [ ] **Availability:** both openings are made available (shims, registry cases) with stats built. Tree and evals are committed together.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
