# 25: Model games: Guess the move

Status: built (feat/ui-ux-25)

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

Branch `feat/ui-ux-25`. Before/after shots (scripts in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/25/`: `practice.shots.ts`, `masters.shots.ts`, `credits.shots.ts`, run with its `shots.config.ts` on a dev server of its own): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/25/before/` (Practice's Lines, Italian and Sicilian), AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/25/after/`: Practice's Lines with the three-option toggle; Masters at its start, after a wrong guess (the arrow), mid-game (the moves rail full) and at the end, at 1440×900, 1366×650, 1100×800 and 390×844; the picker open at 390; the Sicilian as Black; Credits at 1440 and 390.

### What exists now

- **The data.** `scripts/build-masters.ts` (`npm run build-masters [-- <id>]`; no id = every `AVAILABLE` opening with a tree; imports `AVAILABLE` from `src/openings.ts`): loads `.env.local` (guarded) and `LICHESS_API_KEY`, asks `https://explorer.lichess.org/masters?play=<uci,…>&moves=0&topGames=15` (15 is the API's most) with the bearer token, serial (≥ 1.1 s apart; a 429 waits 61 s, at most 5 tries), every answer cached under `scripts/.cache/masters/` by the URL's sha1 (PGNs too), first at the position after the trunk, then down the main line (each node's first child) to depth 3 until three wins are in hand. Each top game your side didn't lose is fetched as PGN (`/masters/pgn/<id>`) and read by `candidateFromPgn` (`scripts/masters.ts`: the tags, the year from `Date`, `?`/empty tags dropped, SAN and standard UCI from chess.js's replay, so castling is `e1g1`). `pickModelGames(candidates, { side, trunk, chapters })` (pure) returns at most `MAX_MODEL_GAMES` (3). The file is written one game per line (`src/data/<id>.masters.json`, `{ games: [{ id, white, black, whiteElo?, blackElo?, year, event?, result, sans }] }`); an opening with none would have its file removed.
- **Every opening has three games** (none without a file); the build's log lists them. Italian: Carlsen–Nakamura 2025, So–Carlsen 2021, Ding–Carlsen 2020; Ruy Lopez: Nepomniachtchi–Carlsen 2020, Carlsen–Ding Liren 2019, Caruana–Carlsen 2021 (a draw: no third win in a new pairing); Scotch: Nakamura–Gukesh 2025, Xiong–Carlsen 2020, Andreikin–Carlsen 2017; London: Wei Yi–Paravyan 2024, Gukesh–Yu Yangyi 2023, Carlsen–Kaidanov 2023; Queen's Gambit: Ding Liren–Carlsen 2022, Carlsen–So 2017, Ding–Caruana 2020; King's Pawn Game: Caruana–Carlsen 2025 and 2024, Carlsen–Aronian 2021; Sicilian: Caruana–Carlsen 2020, 2018, 2015; French: Kasparov–Caruana 2017, Kramnik–Caruana 2017, Caruana–So 2017; Caro-Kann: Carlsen–Duda 2022, Caruana–Ding Liren 2019, Caruana–Mamedyarov 2018; Scandinavian: Praggnanandhaa–Wei Yi 2024, Giri–Duda 2019, Grischuk–Duda 2019; Queen's Pawn Game: Sarana–Sargsyan 2024, Mamedyarov–Kramnik 2018, Mamedyarov–Carlsen 2018; Dutch: Durarbayli–Nakamura 2022, Aronian–Van Wely 2014, Sarana–Nakamura 2022.
- **The terms.** The masters database states no licence of its own (the explorer's API docs and `lila-openingexplorer`'s README say nothing about the games' rights). Lichess's terms of service let its services, "API access, content, game databases" among them, be used "for your own personal or commercial use, such as in your own applications, projects, research, or products". Committing three games' moves and players per opening is within that. The Credits page lists "Lichess masters database" under Opening data (by Lichess, "Practice's master games"), its licence "Lichess terms of service" linking the terms, its name the API's Opening Explorer section.
- **Types and loading.** `MasterGame` / `MastersFile` in `src/tree/types.ts`; `loadMasters(id)` in `src/data/registry.ts` (a dynamic `import()` per opening, cached; null for an opening with no entry; a failed chunk rejects with `OpeningLoadError`), with twelve `<id>.masters.d.json.ts` shims.
- **The rules,** `src/practice/guess.ts` (pure): `startGuess(game, side, from)` (the game replayed: `ucis`, `sans`, `fens`; the end at `GUESS_MOVES` 30 moves, ply 60, or the game's end), `guessTurn`, `playOpponent`, `guessMove(state, uci)` → `correct` (plays, marked guessed) / `wrong` (marked missed, `reveal: { tried, master }`, the ply unchanged) / `illegal` (nothing changes; also when it isn't your move or a reveal is pending), `skipGuess` (plays the master's move; marks it skipped unless already missed), `guessScore` (guessed of your moves from `from` on), `guessResult` ("{n} of {m} guessed" in ADR 0015's `resultTone`), `gameTitle` (surnames: "So, W.." → "So"; a name without a comma kept whole), `gameResult` ("1–0", "0–1", "½–½"), `lastTreeNode(tree, ucis)` (the deepest node the game's moves reached; `'root'` when it leaves the tree right after the trunk; null off the trunk).
- **The mode.** `KindToggle` (`PracticeHeader.tsx`) takes `masters` and shows a third option, Masters, when it is true. `App` loads the opening's file when the study app opens (an effect on `config.id`; a failure leaves it null) and passes `masters={games > 0}`; `kind` is now `PracticeMode` (`PracticeKind | 'masters'`). Masters mounts `GuessPanel` (`src/components/GuessPanel.tsx`) in place of `PracticePanel`, keyed by a pick counter (`guess.seq`), so each pick, Next game or Again starts afresh. Lines and Punish are as before (Lines' plan starts again when you come back, as switching from Punish does).
- **`GuessPanel`,** on Practice's shell (`practice-shell guess-shell`, the same columns, header and `PracticeFoot`): left rail "Moves" (`LinePanel` with `title` and `follow`: the trunk and skipped moves muted, a missed move in the slip colour, a guessed one with a green "✓" (`.line-guessed`, "(guessed)" for screen readers); the list scrolls to the newest row, capped at the board's height as the bot game's moves are, and takes focus to scroll by keys); centre: the players and year as the serif heading ("Carlsen – Nakamura · 2025"), the board facing you (only your pieces drag or click; promotion to a queen), the foot (left: the struck guess and "not quite", or the result; below 1100px the game so far as `LineStrip`; right: Skip, then Review and Next game ↵ at the end); right rail: the toggle, "Games" and the list (`GameList`: the players, then year · result muted under them; the current one marked as the plan's current line is). Below 1100px the header's end holds a "Game 1 of 3" picker (`GamePicker`, the chapter picker's look and behaviour: Escape or a click outside closes it) and the toggle, on one row. The opponent's move plays after `OPPONENT_MS`; a wrong guess flashes its square, shows the master's move by an accented arrow (`MoveArrow` in `ForkOverlay.tsx`, the fork's "now" arrow) and plays it after `SHOW_MOVE_MS`; the last-move squares are drawn from the first move after the trunk. The live region (`guess-live`) says the opponent's move as Practice does, then "Your move", "Not quite", "{Side} replies…" or the result.
- **Records nothing.** No review, tally, streak or progress field; the record stays version 1 and e2e checks localStorage is byte-for-byte unchanged by a game.
- **ADR** `docs/adr/0019-model-games.md`.

### Two-way doors decided here

1. **Guessing starts at the trunk's end:** the trunk's moves are on the board at once, muted in the rail, and not counted; the opening's own lines are Practice's. The board's last-move squares appear from the first move after it.
2. **"At least 25 moves" is 25 full moves** (`ceil(plies / 2) ≥ 25`), counted on the whole game.
3. **The pick's order:** your side's wins, then draws, never losses; within each, games that open a chapter not yet picked first, then the rest; the later year first (then the id, for a stable pick); a pairing that reads the same as one picked ("Caruana – Carlsen · 2020") goes last, so two games never show as the same row. Wins are exhausted before any draw, even if a draw would add a chapter.
4. **How far the build looks:** the trunk's position, then the main line to depth 3, stopping as soon as three wins are in hand; the explorer returns at most 15 top games a position.
5. **The option follows the loaded file,** not a static list: every opening has games today, so the e2e for "no Masters" serves a file with no games, and a 404 for the chunk; both leave the option out.
6. **Skip counts as not guessed,** shown muted; a wrong guess counts as missed (the slip colour). One guess per move: after a wrong one the master's move plays itself. An illegal move does nothing (as in Practice).
7. **Skip is disabled while it isn't your move** (the opponent's move or a reveal in hand), rather than hidden, so the foot doesn't jump.
8. **The rails are "Moves" and "Games",** with no goal ring (nothing is counted toward the day).
9. **Below 1100px, "Game n of N"** opens the list (the ticket's chapter-picker slot; ticket 19's sheet isn't on this branch).
10. **Next game wraps** to the first after the last; with one game the button reads "Again". Enter is Next game unless a control has focus.
11. **Review shows only when the game reached a node past the root,** and opens Explore there (`reviewNode` in `App`, the generalised `reviewLine`). A game that leaves the tree on its first move after the trunk (Carlsen–Nakamura's 4.d3, where the tree teaches 4.Ng5) has no Review.
12. **Names are surnames** before the comma, as the source gives them; a name with no comma ("Ding Liren", "Wei Yi") is kept whole, so the same player can read "Ding" in one opening and "Ding Liren" in another.
13. **The muted moves are muted by colour** (`--muted`), not opacity, inside Masters: axe failed the 0.5 opacity on the cream page, as ticket 11 found for the bot game.

### Tests

- Vitest `src/practice/guess.test.ts` (18): the start and the opponent's move, a correct guess, a wrong one (reveal, then Skip → missed), an illegal one, castling `e1g1`, Skip (and none while not your move), the end at move 30 and at a short game's end, the score for White and for Black, the result's tones, `gameTitle`, `gameResult`, `lastTreeNode` on the committed Italian tree (deep, shallow, `'root'`, off the trunk). Each slice was red first.
- Vitest `scripts/masters.test.ts` (11): `candidateFromPgn` on a real PGN (81 plies, castling `e1g1`, the tags; unknown tags left out); `pickModelGames`: wins then draws, never losses; Black's wins; off the trunk and under 25 moves dropped (49 plies kept); later years, at most 3; the chapter spread; a win in a picked chapter before a draw in a new one; a repeated pairing last; each game once, only the committed keys; none when none qualify.
- Vitest `src/data/opening-masters.test.ts` (86): files only for available openings; 1–3 games, unique ids, the committed fields and types; every game replays legally through the trunk, runs ≥ 25 moves and isn't lost by your side; `loadMasters` returns each file (null for none).
- Playwright `e2e/masters.spec.ts` (6, a fixture served by `page.route` for the Italian's chunk): the whole flow (the toggle's three options, the list, the opponent's move heard, a correct guess with ✓, a wrong one struck with "not quite", the arrow to the master's move and its slip mark, Skip, "2 of 4 guessed" neutral, the record unchanged, Enter → the second game); Review → Explore on the game's last node with the result in the success tone; picking from the list and back to Lines; 390px (the picker, no sideways scroll); the committed Italian file loads; no Masters with an empty file or a failed chunk.
- `e2e/credits.spec.ts`: the masters row and its terms link. `e2e/screens.ts`: `practice-masters` and `practice-masters-end`, so `a11y.spec.ts` and `npm run shots` cover them.

### Checks (from the worktree)

`npm run lint` (clean), `npm test` (90 files, 3187 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning; each `<id>.masters` file is its own chunk; no key in `dist/`). With `E2E_PORT=5325 CI=1`: `e2e/masters.spec.ts`, `e2e/credits.spec.ts`, `e2e/practice-result.spec.ts`, `e2e/chapters.spec.ts`, `e2e/daily-loop.spec.ts` (38/38); `e2e/app.spec.ts -g ractice` (44/44); `e2e/a11y.spec.ts -g "practice|credits"` (6/6, the two Masters screens included). The full suite was not run here (other tickets run theirs at the same time).
