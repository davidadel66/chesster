# 05: Also good, and what a move costs, in Practice

Status: done (merged into master at 13d9cc2)

Blocked by: 03 (the cost table), 04 (shared files)

Size: M

## Spec

`.scratch/easier-learning/spec.md` (Solution 3); `decisions.md` (David's slip rule: no slip on a New move, a neutral-tone slip on a Learning or Known move; 20 cp); ticket 03's table and reader; ticket 02's ladder.

## What to build

- `consequence()` (`src/practice/consequence.ts`) uses the tree evals when both are there (as now) and the cost table otherwise, and gains the kind `equal` for a loss of at most 20 cp: "{san} is also good · this line plays another". The other kinds and their texts stay. It never names the taught move.
- `PracticePanel`, a tried move that is `equal`:
  - shown in a neutral tone: not struck through, no "not quite", no red flash (a neutral token if a mark is needed; colours are tokens in `src/App.css`);
  - on a New move: no slip. The move is shown (ticket 02's move rung, without the slip) and you play it; the review is clean (`cleanReview` learns this case);
  - on a Learning or Known move: a slip, still in the neutral tone; the ladder climbs as for any wrong try.
- Any other tried move: as now (struck through, "not quite", the cost), now in every opening.
- Punish follows the same rules.
- The visually hidden status says the same thing ("Also good" vs "Not quite").
- Docs: `CLAUDE.md` (Cues and hints: what a wrong attempt shows; the gamification sentence about a wrong attempt), `CONTEXT.md`'s Slip ("…an equally good move on a New move is not a slip"), `docs/BACKLOG.md` (the simple engine verdict: Practice part done, the Explore part left), and a new ADR `docs/adr/0014-moves-as-good-as-yours-are-accepted.md`.

## Acceptance criteria

- [x] Vitest (`consequence.test.ts`): the table path for each kind, `equal` at 0/20/21 cp, the evals path still preferred, null when neither has it.
- [x] Vitest (`hint.test.ts`): `cleanReview` with an also-good try on a New move is clean; on a Learning move it is not.
- [x] Playwright (fresh record, Italian, Practice): on 1.e4 (New), 1.d4 reads "also good", is not struck, the move is shown, and after playing 1.e4 the line's result counts it clean. Pick another pair if 1.d4 isn't within 20 cp in the data; name the pair from the data in the test.
- [x] Playwright (a record where that move is Learning): the same try is a slip in the neutral tone.
- [x] Playwright: a clearly bad move in an opening that had no costs before (e.g. the London) shows "costs about …".
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/practice/consequence.ts` (+ test), `src/practice/hint.ts` (+ test), `src/components/PracticePanel.tsx`, `src/App.css`, `e2e/app.spec.ts` or a new spec, `CLAUDE.md`, `CONTEXT.md`, `docs/BACKLOG.md`, `docs/adr/0014-…`.

## As built

- `consequence()` (`src/practice/consequence.ts`) takes the table's verdict as an optional last argument (`fromTable`, from `readCost`) and reads it only when either eval is missing; both paths go through `costVerdict`, so a loss of at most 20 cp is `equal` from either: "{san} is also good · this line plays another". The other kinds and texts are unchanged; the evals-path pins that were 20 cp or less (13, −30, −100 cp, a mate in 5 for a mate in 2) now read `equal`. `CostKind` is gone (`ConsequenceKind` has `equal`).
- `cleanReview(move, tries, asked)` (`src/practice/hint.ts`, `Tries` = `{ missed, alsoGood }`): clean = no miss, no press, and no also-good try unless the move was New. `ladder()` is unchanged: an also-good try counts as a wrong try (`wrongAttempts`), so it shows the move on a New move and climbs a rung on a Learning or Known one.
- `PracticePanel`: a legal wrong try is judged at once (`judge`: SAN and its consequence, from the evals or the table). Its tries at the ply (`tries`, replacing `wrongPly`) decide the review and the session's slip through `cleanReview`: a try or press that turns the review from clean to not is the one `onSlip`. An also-good try: no red flash, the selection kept, the line "{san} is also good · this line plays another" in place of "not quite" (`slip-consequence`, `data-kind="equal"`, 16px in `--muted`), then the cue; the hidden status reads "Also good". Any other try: as before (struck, "not quite", the cue), now with its cost in every opening. Punish shares the code path.
- CSS: `.slip-consequence[data-kind='equal']` (tokens only).
- Tests: `consequence.test.ts` (the table path for each kind, `equal` at 0/20/21 cp both ways, the evals path preferred, null with neither); `hint.test.ts` (`cleanReview`: also good on a New move clean, on a Learning move not; a miss or a press still not clean). e2e (`e2e/app.spec.ts`): "practice also good on a New move" (clocked: 1.d4, 2 cp in the table, reads also good in `--muted`, not struck, no flash, e2/e4 ringed, nothing played after 1.5 s; played by hand, the line ends "m of m clean" and the review is clean), "practice also good on a Learning move" (the same 1.d4 is a slip in the neutral tone; the idea, then 1.c4, also good, rings the piece), "practice cost in every opening" (London 1.g4, 158 cp: "g4 costs about a pawn." in `--danger`). Updated, not deleted: the wrong-move test (g2→g4 for e2→e3, now with its cost line), the illegal-move test and the miss on a New move (1.f3 for 1.d4), the Learning misses test (1.a4, 1.f3, 1.g4 for 1.d4, 1.c4, 1.Nf3), the progress slip (1.f3 for 1.e3), fits-one-screen (1.g4, with the cost line), the slip test's search (skips also-good moves). Each changed miss asserts its cost from the table.
- Docs: CLAUDE.md ("Cues and hints", the gamification sentence, the cost table gotcha), CONTEXT.md's Slip, `docs/BACKLOG.md` (the simple engine verdict: Practice part done, Explore left), ADR 0014. Six build decisions in `decisions.md`.
- Checks: lint, `npm test` (2971 passed, 3 skipped), build green. The whole e2e suite (`CI=1 npm run e2e`, load average about 12): 242 of 252; the 10 failures were outside Practice (gallery G3/G5/G6/G7, branch replay ×2, route view transition, zoom control, games-book load: lazy-chunk timeouts) and all 10 passed on one rerun. The New also-good e2e test was checked to fail ("7 of 8 clean") when `cleanReview` drops the New exemption.
- Deviation: none from the ticket.

## Comments

- 2026-12-13: merged into master at 13d9cc2 (merge of `feat/easier-learning`, at David's request); closed.
