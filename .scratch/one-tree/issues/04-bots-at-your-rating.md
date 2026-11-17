# 04: Bots at your rating

Status: ready-for-human (built on `ot/04-bots`; left for a human: the merge into `feat/one-tree`. Built as specified, plus: the bot game's summary carries the bot's rating in `ratings` (the opponent's side; yours null), since `GameSummary` had no rating field; signed in, until the account's games are read (or if the read fails) the record's games stand in; e2e `e2e/bots.spec.ts` with a scripted worker that records the UCI options)

Blocked by: 03

Size: S–M

## Spec

`.scratch/one-tree/spec.md` ("Bots at your rating"); decisions.md; ADR 0008.

## What to build

"Play on" at the end of a line starts a bot game at your rating. The conversion moves to a rating module beside a pure `yourRating(games, now)`: Lichess or Chess.com games (never bot) in blitz/rapid/classical with your rating; Lichess when you have any, else Chess.com; the speed played most over 90 days (tie: the newest game's; none in 90 days: all games); that speed's newest rating, converted to Lichess's scale; else null. The bot's rating: yours rounded to the nearest 50, or 1100. `strengthFor(rating)`: Skill 0, "about 1300", under 1320; else UCI_Elo (capped at 3190), "about {rating}". Fixed at game start; the summary records the bot's rating. Your games come from the account when signed in (restore `e698835`'s account games hook: loaded once per sign-in and after a visit sync that changed something), else the record's imported games.

## Acceptance criteria

- [x] Unit: `yourRating` (site choice, speed choice with the 90-day window and its fallback, the newest game, bot games ignored, bullet ignored, Chess.com converted); `strengthFor` at 900, 1100, 1319, 1320, 1650, 3500; the rounding.
- [x] E2E (fake Supabase seeding `games`): Lichess rapid 1650 → "about 1650"; Chess.com rapid 1100 → "about 1500"; signed out with no games → "about 1300".
- [x] `src/level/` no longer exists; full check green.

## Files likely touched

`src/level/convert.ts` → `src/rating/convert.ts` (+ test), new `src/rating/rating.ts` (+ test), `src/game/engine.ts`, `src/game/score.ts`, `src/components/GamePanel.tsx`, `src/Root.tsx`, `src/account/accountGames.ts` (restored), `e2e/`.

## Tests

Vitest for `yourRating` and `strengthFor`; prior art `e698835`'s `src/level/level.test.ts`. Playwright with seeded games.
