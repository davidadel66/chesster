# 03: The app on one tree: no levels, progress carried over

Status: ready-for-human (built on `ot/03-app`; left for a human: the merge into `feat/one-tree`. The level definitions in `src/openings.ts` stay until ticket 02 removes the builder's uses; the data tests still read three levels until ticket 05)

Blocked by: 01

Size: L (the widest ticket: every band prop goes; split the e2e updates into their own commit if the context runs short)

## Spec

`.scratch/one-tree/spec.md` ("The tree format", "The app on one tree", "Progress carried over"); decisions.md; ADR 0008.

## What to build

The app has no levels and every stored record carries over. The tree and stats are read through one accessor each (the `all` entry, falling back to the three-level data's `1400-1800` entry until ticket 05). `BANDS`, `BandId`, `DEFAULT_BAND`, `BandConfig`, the band menu and switcher go; Explore, Practice (`startDrill(tree, leafId)`, `pickLine`), the gallery (stats, stage, Ready N), the landing (the Italian's one tree), the progress page (one row per opening), readiness, due counts and the game matcher (browser and server) are per opening; hotspot links carry the node only; `band=` is parsed and ignored. Progress: `openingIndex`, `celebrated.openings`, `rebuild`; the reader reads every era (three-level, six-level, `legacy`, `level`) and never rejects over a level id; the rebuild pass in `Root` (after the account merge) writes each named opening's index from its tree, silently marks already-all-Known openings celebrated; the writer keeps `index`, `punishIndex`, `celebrated.mastered` empty and games' `bandId: 'all'`; the merge unions the new fields. `SUMMARY_VERSION` 6. Bots play at the default 1100 (Skill 0, "about 1300") until ticket 04. CLAUDE.md, BACKLOG items about levels updated.

Demoable: seed a six-level record in localStorage, open `#/progress`: each practised opening is started, its mastery counts the Known moves; no screen shows a level.

## Acceptance criteria

- [ ] Unit: records of each era (three-level; six-level with `legacy`, `level`, games at six ids; a stored `rebuild`; a one-tree record) parse with every move and game kept and the right `rebuild` ids; the rebuild step, given a tree, writes the opening's keys, clears its id, marks it celebrated only if all Known; merge unions `openingIndex`, `rebuild`, `celebrated.openings`; `serializeProgress` writes the compatibility fields, and `e698835`'s six-level reader would read the output (a test with a copied fixture of its validation rules, or a recorded sample, not an import of old code).
- [ ] Unit: readiness, mastery, due count, `celebrateMastery`, `pickLine` per opening; `route` ignores `band=`; `matchGame` per opening; sync tests at version 6.
- [ ] E2E: no level chip on the study app, gallery, profile, progress page; `#/learn/italian?node=…&band=1800plus` opens that node; a seeded six-level record shows its openings started with mastery (fake Supabase for the signed-in path: the account's record merges, then the pass runs); bot games show "about 1300".
- [ ] `git grep -n -E "BandId|DEFAULT_BAND|BANDS|bandForRating" -- src api` finds nothing outside the tree/stats accessors and fixtures.
- [ ] Full check green.

## Files likely touched

`src/openings.ts`, `src/tree/types.ts`, `src/tree/stats.ts`, `src/App.tsx`, `src/Root.tsx`, `src/route.ts`, `src/drill.ts`, `src/treeFocus.ts`, `src/layout.ts`, `src/components/` (BandMenu, BandSwitcher deleted; ExplorePanel, PracticePanel, TreeCanvas, GamePanel, ProgressPage, ProfilePage, lineView, replyOptions), `src/gallery/`, `src/landing/`, `src/practice/session.ts`, `src/practice/punish.ts`, `src/progress/progress.ts`, `merge.ts`, `readiness.ts`, `src/games/match.ts`, `src/games/sync.ts`, `src/analysis/book.ts`, `src/game/engine.ts`, `src/game/score.ts`, `api/` (sync, trees), the colocated tests, `e2e/*.spec.ts` and fakes, `CLAUDE.md`, `docs/BACKLOG.md`.

## Tests

Vitest for the pure modules; Playwright with the fake Supabase (`e2e/fakes/account.ts`); prior art for era fixtures: `e698835`'s `src/progress/migrate.test.ts` and `e2e/level-migration.spec.ts`.
