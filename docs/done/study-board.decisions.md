# Decisions: study-board

## Layout: tree sidebar 380px on the left, then the eval bar and a big board in the center, then a 300–380px info column on the right (David picked this)
**Why:** The board is the thing you study; the tree is navigation.
**Date:** 2026-10-03

## Board size `min(100vh − 140px, 100vw − 380px − 380px − 120px, 720px)`, so about 560px at 1440×900
**Why:** Largest board that leaves room for the sidebar and info column.
**Date:** 2026-10-03

## Notes: one sentence, 15–25 words, about 200 characters at most, plain English, one note per unique (position, move), shared across bands (David picked this)
**Why:** Readable at the board; sharing cuts the count to about 260.
**Date:** 2026-10-03

## An opponent-move note explains Black's idea without naming White's reply
**Why:** Practice shows it before you answer; naming the reply would give it away.
**Date:** 2026-10-03

## Notes are written by a Claude subagent grounded in that move's eval (before and after), its Lichess share and the opening name
**Why:** LLM chess prose drifts; anchoring it to engine numbers keeps it honest. David skims a review file.
**Date:** 2026-10-03

## Evals: Stockfish 19, depth 20, Threads 1, Hash 64, a pool of 4 processes; stored in White's view, keyed by position key (the first 4 FEN fields)
**Why:** Deterministic; about 5 min once, then incremental.
**Date:** 2026-10-03

## `npm run build-evals` is separate from `build-tree`, needs no Lichess key, and only evaluates keys missing from the existing evals file
**Why:** Re-running is free; a tree refresh only evaluates the new positions.
**Date:** 2026-10-03

## Eval bar: vertical, White's share filling from the bottom (the board is White-oriented), with text `+0.3` / `#3`
**Why:** Matches the lichess convention David knows.
**Date:** 2026-10-03

## Explore: ⏮/⏭ buttons (and the Home/End keys) jump to the line's start or end; the tree is untouched (David picked this)
**Why:** "Back to start" without losing your place in the tree.
**Date:** 2026-10-03

## Practice: Restart moves to the top of the info column, styled as the primary button
**Why:** It was easy to miss below the board.
**Date:** 2026-10-03

## S1: `learnerRepliesTo` first-seen order is the trunk, then bands in order, then `Object.keys(nodes)` order
**Why:** §4.1 says "first-seen order" without naming the traversal; this is the same walk as `showableMoves` (the trunk lines come first there too), and the S1 tests pin band order.
**Date:** 2026-10-03

## S1: `lineMoves` now returns `replayUcis(ucis)`
**Why:** Its final replay was the exact body of the new `replayUcis` (§4.1); one replay path keeps `san`/`fen` consistent between Explore, Practice and the annotation helpers.
**Date:** 2026-10-03

## S2: the tree contains a checkmate, so evals gain `{ result }` and mates are allowed (approved 2026-10-03)
**Why:** §1.3 assumed no game-over positions, but the Under 1400 Fried Liver line ends `…8.Bxd5 Nd4 9.Qf7#`, and three positions in it score as forced mates (#1 after 8…Nd4, #3 after 7…Kg8, #2 after 8.Bxd5+). The engine can't evaluate a mated position (`bestmove (none)`), so `build-evals` classifies game-over positions with chess.js; pruning the line was rejected because punishing a blunder is worth teaching.
**Date:** 2026-10-03

## S2: the first `italian.evals.json` was seeded from a depth-20 probe run
**Why:** The fail-fast run stopped on the checkmate; a probe with the same client, depth, Hash, Threads and pool size had already evaluated the other 256 positions (deterministic per §1.3). Seeding the file and running `build-evals` added only the game-over entry (`evaluated 1 new, kept 256, total 257`).
**Date:** 2026-10-03

## S2: `Engine.close()` SIGKILLs the process if it hasn't exited 5 s after `quit`
**Why:** §4.2 says close awaits exit; a wedged engine would otherwise hang `build-evals` forever. Stockfish normally exits in ~13 ms, so the fallback never fires in practice.
**Date:** 2026-10-03

## S2: `-0` scores are stored as `0`
**Why:** Negating a Black-to-move `cp 0` gives `-0`, which `toStrictEqual({ cp: 0 })` rejects; `|| 0` normalizes it.
**Date:** 2026-10-03

## S3: `notes-todo` treats a missing `italian.notes.json` as `{ notes: {} }`
**Why:** The content subagent's first run happens before the file exists; every move is then missing (`# 260/260 notes missing`). A missing evals entry still throws, since `italian.evals.test.ts` guarantees coverage.
**Date:** 2026-10-03

## S3: `italian.notes.d.json.ts` lands with the CLI, before the notes JSON exists
**Why:** The test-writer's `italian.notes.test.ts` (red until content lands) imports the JSON, and `tsc -b` includes it; the declaration keeps `npm run build` green meanwhile. `NOTES` in `tree.ts` waits for the content, since Vite would fail to resolve the missing file.
**Date:** 2026-10-03

## S4: `.app-body` also sets `grid-template-rows: minmax(0, 1fr)`; `section.study` gets a white background
**Why:** §4.6 only names the columns; without a bounded row the React Flow canvas can't size to the panel height. The white study area lets the `#f8fafc` note card read as a card.
**Date:** 2026-10-03

## Review fix: `drill-status` takes its own full-width row in `.drill-header`
**Why:** With status and buttons sharing one wrapping row, longer statuses ("Opponent is thinking…", "Not the line — try again") wrapped the buttons onto a second line and the info column jumped ~40px, then snapped back. A fixed two-row header (status, then Restart / Next line) keeps the height constant; a new e2e test measures the `move-note` top across those statuses (it failed at 157 vs 117 px before the fix).
**Date:** 2026-10-03

## Review fix: engine waits time out (`EngineOptions.timeoutMs`, default 120 s)
**Why:** A wedged engine would hang `build-evals` forever. Each wait (uciok / readyok / bestmove) now has a timer; on timeout the process is SIGKILLed, and the pending call rejects with a "timed out" error once the process has exited (so no child is left behind), and later calls reject too. 120 s is far above the measured 9 s worst case at depth 20. Tested with a silent fixture engine (`scripts/__fixtures__/silent-engine.mjs`).
**Date:** 2026-10-03

## Known gaps at close-out
- **The tree teaches 7 White moves that Stockfish rates ≥ 1.0 worse.** The learner-move rule (most played with ≥ 45% score) doesn't consult the engine. Three of them flip the evaluation:
  - 4…Nxe4 5.Nxf7: +3.1 → −0.5
  - 4…Nxe4 5.Nxe4: +3.1 → −1.5
  - 6…d6 7.Nc3: −0.2 → −1.8
  - Their notes say "mistake" and name the stronger move, but Practice still only accepts the taught move. Fixing this means adding an engine veto to `build-tree`'s learner choice; see `docs/BACKLOG.md`.
- About 12 learner-move notes name a better alternative (all checked with Stockfish), which edges into the §3 "engine's preferred move" fence. They stay for honesty until the engine veto lands.
- Tree-node legibility in the 380px sidebar is unchanged (fenced out in §3).
- Vite still warns that a chunk is > 500 kB (`dist/` is 692 KB in total, the eval/note JSON included).
**Date:** 2026-10-03
