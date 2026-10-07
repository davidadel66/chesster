# Spec: Gamification that makes you better: slips teach, your games, deviation drills, bot games, readiness

Status: ready-for-agent

Agreed with David on 2026-10-06 from an assessment of the progress feature (no full grilling session; the decisions are recorded here). The companion spec is `.scratch/harness/spec.md` (the coaching backend); this spec needs no backend and ships first.

## Problem Statement

Progress (`.scratch/progress/spec.md`) is a habit layer: it remembers your moves, serves what's due, and keeps a goal and a streak. Everything it measures is recall of book moves. You can reach 100% Known in the Italian and still not know why 4…Nf6 is met by 5.d3, what to do when the opponent plays something outside the five replies, or how to play move 9 when the line ends. Three gaps:

1. **A slip teaches nothing.** A wrong attempt in Practice says "That's not the book move here", although every taught move has a why-note and every position has an eval.
2. **Nothing connects study to real games.** The app never sees the games you play, so it can't say where you leave book, which replies your opponents actually play, or whether the study is paying off.
3. **The opponent never leaves the book.** The tree keeps up to five replies; the sixth, and the common mistakes, never appear. Memorising replies is not the same as punishing mistakes or playing on when the line ends.

Streaks hook people. Seeing their own games improve is what keeps them.

## Solution

Five pieces, each shippable on its own, in this order:

1. **Slips teach.** A wrong attempt shows the note for the taught move and a one-line consequence of the move you tried, from the evals.
2. **Your games.** Give the app a Lichess username. It imports your recent games (public API, no sign-in), matches them against the trees, and tells you where you leave book, how often, which of your opponents' replies you've never practised, and how you score from each opening. Hotspots link straight to Practice.
3. **Deviation drills.** `build-tree` keeps, at each position, the opponent's common mistakes and the engine's punishing move. Practice gets a Punish mode: the opponent leaves the book and you must find the punishment. Punishing moves are your moves like any other, so they enter spaced repetition, mastery and due counts unchanged.
4. **Bot games.** At the end of a line, "Play on": a game against Stockfish 19 lite in a Web Worker, at a strength matched to the level. Your first eight moves past book are scored by the engine, giving an out-of-book accuracy per opening that feeds progress.
5. **Readiness and a fuller day.** Each opening shows a Ready score (0–100) that combines Known share, punish coverage and recent out-of-book accuracy. The Today card gains two extras beside reviews: one punish drill and one game. The streak rule is unchanged; a day with all three is a "full day".

No XP, no leaderboards, no badges. The audience is self-improvers, and the two quiet toasts remain the only celebrations plus one new one for a full day.

## User Stories

**Slips teach**
1. As a learner, when I play a wrong move in Practice, I want to see the note for the taught move, so that the slip teaches me why the book move is right.
2. As a learner, when my wrong move has an eval in the data, I want one line of consequence ("After 5…Nxe4 the engine has White ahead by about a pawn"), so that I see what it costs.
3. As a learner, when my wrong move is actually fine for me (the eval is within 0.3 of the taught move), I want the app to say so ("Also playable, but the tree teaches 5.d3 because it's what works at your level"), so that I'm not told a good move is a mistake.
4. As a learner, I want the note to stay visible until I play the right move or take a hint, so that I can read it at my pace.

**Your games**
5. As a learner, I want to enter my Lichess username on the progress page, so that the app can read my public games.
6. As a learner, I want "Import games" to fetch my last 100 rated blitz, rapid and classical games, so that I see recent, serious play.
7. As a learner, I want each game matched to an opening I study (by my side and the trunk), so that only games in my openings count.
8. As a learner, I want to see, per opening and side: games played, my score from that opening, how often I stayed in book until the opponent left it or the line ended, and how deep I got on average, so that I know whether the study pays off.
9. As a learner, I want to see the positions where I left book most (my hotspots), each with a Practise link that drills that line, so that I fix what actually goes wrong.
10. As a learner, I want to see the opponents' replies that are in the tree but still New for me, so that I practise what my opponents actually play.
11. As a learner, I want to see how often opponents play moves that aren't in the tree at all, so that I know how much deviation to expect.
12. As a learner, I want imported games to appear in the Your games section within a few seconds, with a clear error if the username doesn't exist or Lichess is unreachable, so that import never feels broken.
13. As a learner, I want to re-import later and have only new games added, so that the list grows without duplicates.
14. As a learner, I want the username and the imported games kept in my browser only (the progress record), so that nothing leaves my device.
15. As a learner, I want "Forget my games" to remove the username and every imported game, so that I stay in control.

**Deviation drills**
16. As a learner, I want the tree to know the opponent's common mistakes at each position (played by at least 2% of players, at least 300 games, and at least a pawn worse after the engine's best answer), so that Practice can serve them.
17. As a learner, I want a Punish mode in Practice where the opponent plays one of those mistakes and I must find the punishing move, so that I learn to exploit errors rather than just recite lines.
18. As a learner, I want each punishing move to be one of my moves with its own key, so that it is New, Learning or Known on the same schedule, counts as a review toward my goal, and shows in mastery and due counts.
19. As a learner, I want Punish mode to pick due punishes first, then New ones, within the same session allowance, so that it feels like Practice.
20. As a learner, I want the note for a punishing move to name what the mistake allowed ("…h6 lost a tempo; Nxe5 now wins a pawn"), so that I understand the pattern.
21. As a learner, I want Explore to show mistakes as a dimmed "common mistakes" row under the reply chips, so that I can see them without them cluttering the tree.

**Bot games**
22. As a learner, at the end of a line in Practice (and from Explore's "End of line" row), I want "Play on" to start a game from that position against a bot at my level, so that I learn what comes after the book.
23. As a learner, I want the bot's strength to follow the level (under 1400: Skill 0; 1400–1800: 1600 Elo; 1800+: 2000 Elo, labelled approximate), with a short thinking delay, so that it feels like a game.
24. As a learner, I want to resign, and the game to end naturally on mate, stalemate or draw, so that games finish cleanly.
25. As a learner, after the game I want my first eight moves past book scored (average centipawn loss and blunders of 200 or more), with the worst move shown on a mini board, so that I see where the game turned.
26. As a learner, I want each finished bot game saved in progress (opening, level, result, out-of-book accuracy, the game's moves), so that readiness and the Your games section can read it.
27. As a learner, I want "Play this on Lichess" as a secondary link that opens the position against the Lichess computer, so that I can play elsewhere if I prefer.
28. As a learner, I want the engine to load only when a game starts, so that study pages stay fast.
29. As a learner without WebGL or WebAssembly, I want a clear message instead of a broken board.
30. As a visitor, I want the engine's licence and source link visible on the game screen (GPL-3.0), so that the app complies with the licence.

**Readiness and a fuller day**
31. As a learner, I want each opening and level to show Ready N (0–100) in the gallery and on the progress page, combining Known share (50%), punish coverage (25%) and out-of-book accuracy from my last five games (25%), so that one number says whether I can play it.
32. As a learner, I want "Not started" to stay for openings with no index entry, and parts with no data to be left out of the score (re-weighted), so that the number is honest.
33. As a learner, I want the Today card to show reviews against the goal plus two extras: a punish drill done today and a game played today, so that I see a fuller day.
34. As a learner, I want the streak to keep its rule (reviews against the goal), so that my habit isn't broken by a change.
35. As a learner, I want a day with all three done marked as a full day, with a quiet toast "Full day" once a day, so that the extra effort is noticed.

**Maintainer**
36. As the maintainer, I want the progress record to stay version 1, with the new fields defaulting when absent, so that stored records keep loading.
37. As the maintainer, I want every rule in pure modules with the time passed in, so that Vitest covers them.
38. As the maintainer, I want the engine served as a separate worker file that `src/` never imports, so that the GPL engine stays a separate program.

## Implementation Decisions

**Slips teach** (`PracticePanel`)
- On a wrong attempt, the sub-line becomes a card: the taught move's note (from the notes table, which is already loaded for the opening) plus a consequence line when both the position after the wrong move and the position after the taught move have evals.
- The wrong move's eval is looked up by the position key after the wrong move. Most wrong moves won't have one (evals cover tree positions only). Then the card shows the note alone.
- Consequence wording from the eval difference, in your view: ≥ 1.0 pawn worse: "costs about a pawn"; 0.3–1.0: "gives up some of your edge"; < 0.3: the "also playable" sentence. Mate scores: "allows a forced mate" / "misses a forced mate". Wording lives in a pure function with tests.
- A hint or Show move replaces the card as today. The card stays until the right move is played.

**Your games**
- **Fetch:** `GET https://lichess.org/api/games/user/{username}?max=100&rated=true&perfType=blitz,rapid,classical&moves=true&opening=false` with `Accept: application/x-ndjson`, straight from the browser (Lichess allows cross-origin reads; no token). A second import passes `since` = the newest imported game's time. One request per import, never on page load.
- **Matching** (pure module `src/games/match.ts`): for each game, the side you played decides which trees apply. Replay the moves with chess.js. The game belongs to the opening whose trunk it matches longest (Black openings match on your move-1 reply; White openings on their trunk). Then walk the tree by position key: at your turn, compare your move to the taught move; at the opponent's, find the child whose reply matches. Record: depth reached (plies in book), who left first (you, the opponent, or "line ended"), the position key where that happened, the move played there, and the result.
- **Stored in progress** (version 1, new fields with defaults): `lichess: { username, importedAt } | null` and `games: Record<gameId, GameSummary>` where a summary is `{ source: 'lichess' | 'bot', playedAt, openingId, side, bandId, result, inBookPlies, leftFirst, atKey, playedUci, oobLoss?, oobBlunders? }`. Game moves are kept only for bot games (needed for the worst-move mini board); imported games keep the summary only.
- **Your games section** on `#/progress`, per opening and side: games, score, book-adherence, average depth; hotspots (positions where you left first, grouped by key, count ≥ 2 first, linking to `#/learn/<id>` with the line selected); unpractised replies (opponent replies that are in the tree and New for you, by count); off-tree share.
- **Errors:** 404 → "No Lichess player called {username}"; network or 429 → "Lichess didn't answer, try again in a minute". The username field keeps its value.
- **Chess.com too** (ticket 06, added 2026-10-06): a Lichess / Chess.com switch above the field. Chess.com's public monthly archives (`api.chess.com/pub/player/{username}/games/{YYYY}/{MM}`, open CORS, no login) are read newest first until 100 new games or 12 months; rated blitz, rapid and classical standard games; PGN parsed by chess.js; the result from the players' result codes. A re-import skips stored ids. The record keeps a `chesscom` account beside `lichess`; Forget works per account.

**Deviation drills**
- **Data:** `TreeNode` gains `mistakes: Mistake[]` (default `[]`): `{ san, uci, share, games, punish: { san, uci }, gain }`. `build-tree` collects, at each node that has a taught move, opponent moves with share ≥ 0.02 and games ≥ `minGames` that are not already replies, evaluates the position after each with the existing `PositionEvaluator` (MultiPV 1 is enough: the best move and its score), and keeps up to three whose best answer leaves you ≥ 1.0 pawn better than the node's eval. The punishing move is the engine's best move. A forced mate counts as a gain of 10.
- **Keys:** a punish is `moveKey(fenAfterMistake, punishUci)`, so it's distinct from taught moves, works in `recordReview` unchanged, and the membership index lists punish keys alongside taught keys under the same opening and level (a separate `punishKeys` array per level, so mastery can report both).
- **Notes:** punish keys are showable moves for `notes-todo`, so they get notes the same way.
- **Practice Punish mode:** a mode toggle in the Practice header (Lines / Punish). Punish picks a node with mistakes from the level, prefers due punishes, then New within the session allowance, then "All caught up"; the board plays the line to the node, the opponent plays the mistake, you have the usual wrong-attempt, Hint and Show move flow. One review per punish.
- **Explore:** a "Common mistakes" row of dimmed chips under the reply chips; clicking one plays the mistake and your punish on the board (not a tree move).
- **Evals:** `build-evals` also evaluates the positions after each mistake and after each punish, so the slip card and the study board work there.

**Bot games**
- **Engine files:** `stockfish-19-lite-single.js` and `.wasm` copied from the devDependency into `public/engine/` by a `prepare-engine` script (not committed), with `Copying.txt` and a `SOURCE.md` pointing at the nmrugg/stockfish.js v19.0.0 tag and a mirror we control. Loaded as `new Worker('/engine/stockfish-19-lite-single.js')` only when a game starts. `src/` never imports it; it speaks UCI over postMessage.
- **Strength:** per level as in `.scratch/bot-games/research.md`: Skill Level 0; `UCI_LimitStrength` + `UCI_Elo 1600`; `UCI_Elo 2000`. A 600–1500 ms delay before the bot's move. Labelled "about 1600" and so on.
- **Game screen:** the Practice board, with Resign, the move list, and the material rows. The game is a chess.js instance in component state; the engine wrapper is a small pure-ish module (`src/game/engine.ts`) with a mockable interface for Playwright.
- **Scoring:** after the game, the same worker evaluates the positions around your first eight moves past book at a fixed depth (12). Loss per move = eval before minus eval after, in your view, clamped at 0. Average loss and the count of losses ≥ 200 are stored. The worst move is shown on a mini board with the engine's better move drawn as an arrow.
- **Lichess link:** `https://lichess.org/?fen=<fen with spaces as _>&color=<side>#ai`.
- **CLAUDE.md and docs/decisions.md** get reworded: evals stay precomputed; the engine is served as a separate worker file for bot games only and is never imported from `src/`.

**Readiness and a fuller day**
- Pure function `readiness(progress, openingId, bandId, now)` in `src/progress/readiness.ts`: parts = Known share of taught keys (weight 50), Known share of punish keys (25, left out when the level has no punish keys), out-of-book accuracy over the last five games of that opening and level (25, left out when there are none; accuracy = clamp(1 − avgLoss / 150, 0, 1)). Score = weighted mean over the present parts, rounded.
- Gallery "Known N%" becomes "Ready N"; the per-level bars on the progress page show Ready with Known, Punish and Games as three sub-bars.
- The day tally gains `punishes` and `games` counts; "full day" = goal met and both ≥ 1. The "Full day" toast uses a new celebration flag `fullDay` (last date shown).

**Terms** (add to `CONTEXT.md`): Mistake (an opponent move the tree keeps because the engine punishes it), Punish (your move that exploits a mistake; one of your moves), Out-of-book (your moves after the line ends), Readiness (the one score per opening and level), Full day, Hotspot (a position where you left book in your own games).

## Testing Decisions

- **Pure modules (Vitest):** the consequence wording; the game matcher (fixture games against the Italian and Sicilian trees: stayed in book, you left, opponent left with a tree reply, opponent left off-tree, line ended); the import merge (no duplicates, `since`); readiness with parts missing; the day tally extras and full day; the Punish picker (due first, allowance, caught up); the `mistakes` collection in `build-tree` with a fake evaluator (threshold, cap of three, not already a reply).
- **Data tests:** every mistake's `punish` is legal from the position after the mistake; punish positions have evals; `AVAILABLE` trees validate the new field.
- **Playwright:** the slip card shows the note; the Lichess import against a stubbed route (Playwright `page.route`) fills Your games, shows the 404 message, and re-imports without duplicates; Punish mode serves a mistake and records a review; a bot game with the engine worker stubbed (a fake worker script that answers UCI with a fixed move) plays to a resign and stores a summary; Ready appears in the gallery and on the progress page; the Full day toast.

## Out of Scope

- Accounts, sync and the coaching backend (`.scratch/harness/spec.md`).
- Human-like bots (Maia) and Lichess OAuth challenges.
- Changing the taught move rules or the levels.
- Puzzles outside the openings.

## Further Notes

- The matcher uses position keys, so a transposition into a tree position counts as being in book.
- Imported games don't record reviews and don't touch the schedule; only Practice and Punish mode do. Game summaries are the only new input to progress.
- The `.scratch/bot-games/research.md` recommendations are adopted as written, except that the top-N "human-like" picker is deferred until playtesting says the low levels feel robotic.
