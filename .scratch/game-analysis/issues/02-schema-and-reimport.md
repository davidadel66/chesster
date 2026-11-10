# 02: The `game_analysis` table, time control and ratings on games, and the one re-import

Status: ready-for-human (built on `ga/02-schema-reimport`; left for a human: merge, and apply `0004_game_analysis.sql` to the real project with `supabase db push`)

Blocked by: none (can start immediately)

## Spec

`.scratch/game-analysis/spec.md` ("Storage", "Import: time control, ratings and the one re-import").

## What to build

Games carry what the analysis page filters and shows, and the database has a place for analyses. Every game imported from Lichess or Chess.com records its speed (blitz / rapid / classical), its clock ("180+2") and both players' ratings. Every existing connection's next sync reads its first-sync window again (a year or 500 games) and overwrites the stored summaries, so old games get their moves, time control and ratings; the connection's cursor then records `summaryVersion: 2` and later syncs are as before. A new migration adds `game_analysis` (one row per game, keyed and cascading with `games`, the columns in the spec, RLS: the owner reads and writes only rows for their own games). Demoable: sync a connection in the API tests (fake Supabase) and see old games rewritten with moves, speed, clock and ratings, then a second sync leaves them alone.

## Acceptance criteria

- [x] Lichess and Chess.com parsers read speed, clock and both ratings; `PlayedGame` and `matchGame` carry them into `GameSummary` as optional fields; bot games set them null; old records still load (record version 1).
- [x] A connection with no `summaryVersion` re-reads the first-sync window and upserts with overwrite; sets `summaryVersion: 2`; a failed site keeps it unset and retries next sync; new connections start at 2. Tests in `api/sync.test.ts` with the fake.
- [x] Migration `0004_game_analysis.sql`: the table, PK `(user_id, id)`, FK to `games` on delete cascade, RLS policies (owner select/insert/update/delete; insert/update require the game row to be the owner's); applied by the existing setup steps.
- [x] The Playwright fake Supabase knows `game_analysis` (paged GET, upsert, cascade with game deletes) and stored games may carry the new fields.
- [x] The Games page still works unchanged on the new summaries; full check green.

## Files likely touched

`src/games/lichess.ts`, `src/games/chesscom.ts`, `src/games/match.ts`, `src/games/sync.ts` (cursor plan), `api/_lib/sync.ts`, `src/progress/progress.ts` (`GameSummary`), `supabase/migrations/0004_game_analysis.sql`, `api/_lib/fake.ts`, `e2e/fakes/account.ts`, their tests.

## Tests

Vitest: parsers' new fields, the re-import plan and overwrite, idempotence. Playwright: existing games specs stay green.
