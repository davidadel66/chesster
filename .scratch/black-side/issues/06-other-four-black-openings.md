# 06: The other four openings as Black (data)

**What to build:** the Ruy Lopez, Scotch, London and Queen's Gambit become studyable as Black, each with its tree, evals, notes and stats. Each opening becomes available as its data lands. Builds run in the background, one opening at a time, and the work stops to report on any failed sanity check. See the spec: "Data scripts and data" and "Further Notes".

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] **Build order and reports:** each opening is built by id in this order: ruy-lopez-black, scotch-black, london-black, queens-gambit-black. Each build reports the first move per level, the main lines and any veto lines.
- [ ] **Sanity check per level:** the first move is mainstream and there are ≥ 2 White replies; otherwise stop and report for that opening, without tuning parameters.
  - Ruy Lopez: …a6, …Nf6, …Bc5 or …d6.
  - Scotch: …Bc5, …Nf6 or …Qh4.
  - London: …Nf6, …c5, …Bf5, …e6, …c6 or …Nc6.
  - QG: …e6, …c6, …dxc4 or …Nf6.
- [ ] **Evals and notes:**
  - Each opening's tree and evals are committed together.
  - Its notes are written by a content agent under the role rules, and notes-todo reports 0 missing.
- [ ] **Availability and stats:** each opening is made available (shims and a registry case) and its stats are built.
- [ ] **Data tests:** they pass for every available opening.
- [ ] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass after each opening lands.
