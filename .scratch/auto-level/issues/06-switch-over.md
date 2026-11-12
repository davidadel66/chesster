# 06: Switch-over: progress carried over, old links mapped

Status: ready-for-agent

Blocked by: 04 (the branch merges only after 05 too)

Size: M

## Spec

`.scratch/auto-level/spec.md` ("Phase 2": old ids, carry-over, old URLs, re-match); ADR 0007.

## What to build

A player with a phase-1 record opens the six-level app and loses nothing. `LEGACY_BANDS` maps `u1400` and `1400-1800` to your level when it lies in the old range, else 1000–1200 or 1400–1600. The reader moves legacy index, punish-index and set-level entries to a holding field, nulls a legacy Auto cache, maps bot games' level to the fallback and drops legacy celebrations. A one-time pass in `Root`, once your Auto level is known, rebuilds the index and punish index for the mapped level of each held opening from its tree, marks the level celebrated if already all Known, resolves the set level, and clears the holding field, through `change`. Account bot-game rows map on read. `band=u1400` / `band=1400-1800` links open the mapped level. `SUMMARY_VERSION` 4 re-matches site games on the next sync. `CONTEXT.md`'s Level entry lists the six ranges. Demoable: load a phase-1 record into localStorage, open `#/progress`: the openings you practised show mastery at your new level counting your Known moves.

## Acceptance criteria

- [ ] Pure migration tests: a phase-1 record (index at `u1400` and `1400-1800`, set level `u1400`, bot games at `u1400`, mastered flags) parses with every move kept, the holding field filled, nothing rejected; the pass, given trees and an Auto level, writes the mapped index and clears the holding field; with Auto 1200–1400 `u1400` maps to 1200–1400, with Auto 1600–1800 to 1000–1200.
- [ ] `mergeProgress` unions the holding field.
- [ ] `route` accepts old ids; `Root` resolves them with your level (unit + one e2e).
- [ ] E2E: a seeded phase-1 localStorage record shows the mastery bar at the mapped level with its Known count; a seeded account bot game at `u1400` shows at the mapped level.
- [ ] `SUMMARY_VERSION` 4 (sync tests).
- [ ] Bot strength for the three lowest levels is skill level 0 (test).
- [ ] Full check green with tickets 04 and 05 in; CLAUDE.md and CONTEXT.md updated (six levels, default 1000–1200).

## Files likely touched

`src/openings.ts`, new `src/progress/migrate.ts` (+ test), `src/progress/progress.ts` (+ test), `src/progress/merge.ts` (+ test), `src/Root.tsx`, `src/route.ts` (+ test), `src/account/games.ts`, `src/games/sync.ts` (+ tests), `e2e/` (a new `level-migration.spec.ts`), `CONTEXT.md`, `CLAUDE.md`.

## Tests

Vitest for the migration, the reader, the merge, the route; Playwright with seeded localStorage and the fake Supabase.
