# 25: Model games: Guess the move

Status: ready-for-agent

Blocked by: 02 (Practice's foot and result), 11 (the shell reused by a second mode: the bot game shows how)

Size: L

E2E port: 5325 (`E2E_PORT=5325 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 35; Solution 6).
- Plan item 8 ("model games with guess-the-move", medium, L), approved by the owner (`decisions.md` Owner's answers).
- `research.json`, the competitors report's model-games finding (Chessable's model games and "guess the move"; Lichess's masters explorer).
- ADR to write: `docs/adr/0019-model-games.md` (master games per opening as committed data, picked by a script; a mode on Practice's shell that records nothing in the progress record; why no new progress field).
- CLAUDE.md's env rules: the script loads `.env.local` via `process.loadEnvFile('.env.local')` guarded by `existsSync` and reads `LICHESS_API_KEY`; the key never gets a `VITE_` prefix; never print or commit `.env.local`.

## What to build

### The data: `npm run build-masters`

- `scripts/build-masters.ts` (`npm run build-masters -- <id>`; with no id, every `AVAILABLE` opening; imports `AVAILABLE` from `src/openings.ts`, never the registry): for the opening's trunk (and the main line's first moves if the trunk alone gives too few games), ask the Lichess **masters** explorer (`https://explorer.lichess.org/masters?play=<uci,…>`, `Authorization: Bearer $LICHESS_API_KEY`, as `scripts/explorer-http.ts` does for the `lichess` explorer; serial requests; cached under `scripts/.cache/masters/` by URL hash, like `createHttpExplorer`'s `cacheDir`), take its `topGames`, and fetch each candidate's PGN (`https://explorer.lichess.org/masters/pgn/<id>`).
- **Pick 1–3 games** per opening with a pure, tested `pickModelGames(candidates, side)`: the learner's side won (else drew); the game follows the trunk; prefer games that go through different chapters (root children) of the tree; prefer later years; at least 25 moves. Castling UCI from Lichess is king-takes-rook: derive standard UCI by replaying SAN with chess.js (CLAUDE.md gotcha).
- **Committed** as `src/data/<id>.masters.json`: `{ games: [{ id, white, black, whiteElo?, blackElo?, year, event?, result, sans: string[] }] }` (players' names and the event as the source gives them; nothing else). An opening may have no file. Check the masters database's terms of use and record them in the As built and on the Credits page (ticket 15, "Opening data"); if they don't allow committing the moves, stop and ask.
- Loaded lazily, separate from the opening's tree: `loadMasters(id)` in `src/data/registry.ts` (a dynamic `import()`, null when the opening has none), plus its `.d.json.ts` shim like the other data files.

### The mode: Guess the move

- **Entry**: a third option in Practice's kind toggle (`KindToggle`, `PracticeHeader.tsx:8`): Lines · Punish · **Masters**, shown only when the opening has master games. The session panel (≥1100px) lists the games ("Kasparov – Karpov · 1985", the result) as the plan's lines are listed; below 1100px the header's sheet (ticket 19) or the chapter-picker slot shows the list.
- **A game** on Practice's shell (no plan, no replay of settled moves, no fork, no cues, no hints, no Why): the header shows the players and year in the serif face; the board faces you; the opponent's moves play themselves at Practice's pace (`OPPONENT_MS`); on each of your side's moves you guess: a correct guess plays it ("✓" in This line); a wrong legal guess is struck through with "not quite" (no cost line: the positions have no evals), then the master's move is shown with an arrow and played after `SHOW_MOVE_MS`; Skip plays the master's move. The game runs to move `GUESS_MOVES` (30) or its end.
- **The end**: "{n} of {m} guessed" in the foot's left slot (ticket 02's result, same tones), then Next game (Enter) and Review (Explore at the last tree position the game reached, if any).
- **Pure logic** in `src/practice/guess.ts` (Vitest): `startGuess(game, side)`, `guessMove(state, uci)` → correct / wrong (with the master's move), `skipGuess`, `guessScore`.
- **Records nothing**: no reviews, no progress field, no tally; the progress record stays version 1 unchanged.

## Acceptance criteria

- [ ] Vitest: `pickModelGames` (prefers the learner's wins, then draws; drops games off the trunk or under 25 moves; spreads over chapters; at most 3); castling from the masters API becomes `e1g1`; `guess.ts` (a correct guess advances to the next of your moves; a wrong one reveals the master's move; Skip; the score; the end at `GUESS_MOVES`).
- [ ] `npm run build-masters -- italian` writes `src/data/italian.masters.json` with 1–3 games (run it for every available opening; commit the files; an opening with none is listed in the As built).
- [ ] A data test: each masters file parses, each game's `sans` replays legally from the start and passes through the opening's trunk.
- [ ] Playwright (`e2e/masters.spec.ts`, with a small fixture served by `page.route` for the masters chunk, or the committed Italian file): Practice shows "Masters" in the kind toggle; picking a game shows its players; the opponent's moves play; a correct guess plays; a wrong guess is struck and the master's move is played; the end shows "n of m guessed"; the progress record in localStorage is unchanged by the game.
- [ ] Playwright: an opening without master games has no "Masters" option.
- [ ] `docs/adr/0019-model-games.md` written.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5325 npm run e2e` green.

## Files likely touched

`scripts/build-masters.ts` (new), `scripts/masters.ts` (+ test; the pure pick), `package.json`, `src/data/<id>.masters.json` (new, committed), `src/data/<id>.masters.d.json.ts` (new), `src/data/registry.ts`, `src/practice/guess.ts` (+ test), `src/components/GuessPanel.tsx` (new), `src/components/PracticeHeader.tsx`, `src/components/SessionPanel.tsx`, `src/App.tsx`, `src/data/opening-masters.test.ts` (new), `e2e/masters.spec.ts` (new), `docs/adr/0019-model-games.md` (new).

## As built

(to fill in)
