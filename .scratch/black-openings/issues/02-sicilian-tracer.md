# 02: Tracer bullet: the Sicilian Defense as Black

**What to build:**
- **The Sicilian as Black:** `#/learn/sicilian` works end to end.
  - The tree starts from 1.e4 c5, branches straight away on White's tries (2.Nf3, 2.Bc4, 2.d4, 2.Nc3, 2.c3…), and teaches your answers per level.
  - Every move has a note, and evals and stats are in place.
  - The Sicilian appears in the Black gallery.
- **The other six Black openings** are configured but not yet available.

See the spec: "Opening catalogue", "Trees for Black's own openings", "Drift guard" and "Data".

**Blocked by:** 01

**Status:** ready-for-agent

- [x] **Configs:** the seven Black configs exist with the ids, names and trunks in the spec, side Black, a Black blurb and a 2% rarity cutoff. The catalogue order is the White five, then the seven, then the five old openings "as Black" (still present). Only `sicilian` becomes available here.
- [x] **Openings test:** it covers the new configs.
- [x] **Data tests, for every Black opening whose trunk ends on Black's move:**
  - White is to move at the root and there is no first move;
  - at least 2 White replies per level;
  - your answers to the root replies are in the spec's expected-answers table (full table for all seven).
- [x] **Data:** `npm run build-tree -- sicilian` (background; uses the network).
  - Report each level's root replies with your answers, the node counts, the main lines and any veto lines.
  - Stop and report if the drift guard or the 2-reply check fails.
- [x] **Evals and notes:**
  - Evals are built.
  - Notes are written by content agents under the role rules, reusing matching keys from existing notes files when they pass.
  - notes-todo reports 0 missing.
- [x] **Availability:** `sicilian` is available (three shims, a registry case) and its stats are built. Its tree and evals are committed together.
- [x] **E2E:**
  - `#/learn/sicilian` shows "Sicilian Defense", a board facing Black and the root card "1…c5 · Start".
  - Seeded Practice: White plays 1.e4, you play c5, and the line goes on and completes.
  - The Black gallery includes the Sicilian, with the CTA "Study the Sicilian Defense as Black →" and no `gallery-first-move`.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
