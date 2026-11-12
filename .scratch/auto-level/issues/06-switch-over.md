# 06: Switch-over: progress carried over, old links mapped

Status: ready-for-human (built on `al/06-switch-over`; left for a human: the merge into `feat/six-levels`, which waits for ticket 05's notes, and the demo: a phase-1 record in localStorage, `#/progress` shows mastery at your new level)

Blocked by: 04 (the branch merges only after 05 too)

Size: M

## Spec

`.scratch/auto-level/spec.md` ("Phase 2": old ids, carry-over, old URLs, re-match); ADR 0007.

## What to build

A player with a phase-1 record opens the six-level app and loses nothing. `LEGACY_BANDS` maps `u1400` and `1400-1800` to your level when it lies in the old range, else 1000–1200 or 1400–1600. The reader moves legacy index, punish-index and set-level entries to a holding field, nulls a legacy Auto cache, maps bot games' level to the fallback and drops legacy celebrations. A one-time pass in `Root`, once your Auto level is known, rebuilds the index and punish index for the mapped level of each held opening from its tree, marks the level celebrated if already all Known, resolves the set level, and clears the holding field, through `change`. Account bot-game rows map on read. `band=u1400` / `band=1400-1800` links open the mapped level. `SUMMARY_VERSION` 4 re-matches site games on the next sync. `CONTEXT.md`'s Level entry lists the six ranges. Demoable: load a phase-1 record into localStorage, open `#/progress`: the openings you practised show mastery at your new level counting your Known moves.

## Acceptance criteria

- [x] Pure migration tests: a phase-1 record (index at `u1400` and `1400-1800`, set level `u1400`, bot games at `u1400`, mastered flags) parses with every move kept, the holding field filled, nothing rejected; the pass, given trees and an Auto level, writes the mapped index and clears the holding field; with Auto 1200–1400 `u1400` maps to 1200–1400, with Auto 1600–1800 to 1000–1200.
- [x] `mergeProgress` unions the holding field.
- [x] `route` accepts old ids; `Root` resolves them with your level (unit + one e2e).
- [x] E2E: a seeded phase-1 localStorage record shows the mastery bar at the mapped level with its Known count; a seeded account bot game at `u1400` shows at the mapped level.
- [x] `SUMMARY_VERSION` 4 (sync tests).
- [x] Bot strength for the three lowest levels is skill level 0 (test).
- [x] Full check green with tickets 04 and 05 in; CLAUDE.md and CONTEXT.md updated (six levels, default 1000–1200).

## Files likely touched

`src/openings.ts`, new `src/progress/migrate.ts` (+ test), `src/progress/progress.ts` (+ test), `src/progress/merge.ts` (+ test), `src/Root.tsx`, `src/route.ts` (+ test), `src/account/games.ts`, `src/games/sync.ts` (+ tests), `e2e/` (a new `level-migration.spec.ts`), `CONTEXT.md`, `CLAUDE.md`.

## Tests

Vitest for the migration, the reader, the merge, the route; Playwright with seeded localStorage and the fake Supabase.

## Comments

**Built 2026-11-12 (agent).** `LEGACY_BANDS`, `isLegacyBand`, `mapLegacy` and `resolveBand` in `src/openings.ts`; the reader holds retired-level entries in `Progress.legacy` (`src/progress/progress.ts`); `resolveLegacy` and `heldOpenings` in the new `src/progress/migrate.ts`; `mergeProgress` unions the holding field; `Root` runs the pass once your Auto level is known (signed out at once; signed in after the merge and the games read); `loadAccountGames` maps rows with `mapLegacyGame`; `route` keeps a retired `band=` and `Root` resolves it with your level; `SUMMARY_VERSION` 4. Bot strength for the three lowest levels (Skill 0) was already pinned by ticket 04's `src/game/score.test.ts`. Every game at a retired level (not only bot games) reads at its fallback (decisions.md). E2E: `e2e/level-migration.spec.ts`.

**Review (2026-11-12).** Standards and Spec were reviewed inline (no sub-agent tool in this run), then the built-in correctness review. Fixed: a level you choose before the pass now supersedes the held set level, Auto included (`setLevel` clears `legacy.set`; it would otherwise be restored on reload and applied by the pass); signing in again waits for that sign-in's own merge (the merged-in marker is the session object), so the pass never schedules a pre-merge save to the account; `unionIndex` moved to `progress.ts` and serves both the reader and the merge (it was duplicated); `mapLegacyGame` imported from where it lives. Rejected: an old link mapped against Auto instead of the level shown (user story 31 says "my level"); retrying a failed tree or remote load within the visit (the entries stay held and the next visit maps them; mapping at a guessed level would be permanent); a tree-only loader for the pass (a one-time cost for held openings only); the ref-in-effect pattern (the codebase's pattern, as in `useAccountGames`); the held set level following the winning `setAt` in a merge (by design, decisions.md). Not observable in the UI: an account bot-game row's level (bot games feed no screen from the rows), so the row mapping is a unit test (`mapLegacyGame`) and the e2e checks the record's bot game in the gallery's Ready.
