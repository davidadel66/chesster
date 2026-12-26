# 02: A miss on a New move shows the move

Status: done (merged into master at c4fa784)

Blocked by: 01 (shared files: `PracticePanel.tsx`, `e2e/app.spec.ts`)

Size: M

## Spec

`.scratch/easier-learning/spec.md` (Solution 1, "The ladder" and "No auto-play on a New move"); `decisions.md` (David's approval, and Learning/Known keeping the auto-play); practice-fork spec §6 and its decisions on the ladder (amended here). Evidence: the review's §1 and the screenshots `31-line1-wrong-first.png`, `05-line1-hint-2.png`, `06-line1-end.png` in `/private/tmp/claude-501/s/352680249200/scratchpad/learning-ux/`.

## What to build

- `ladder()` (`src/practice/hint.ts`): on a New move the rungs are the idea (when the move has a cue; shown by itself, free, as now) and the move. The first wrong try, or the first Hint press, reaches the move. Without a cue a New move's only rung is the move.
- On a Learning or Known move the rungs stay idea, piece, move, but the rungs shown are at least as many as the wrong tries at the move (`DrillState.wrongAttempts`): the first wrong try shows the idea (as now), the second the piece, the third the move.
- `PracticePanel`: the move rung rings the from- and to-squares (as now). On a New move nothing plays by itself: the `SHOW_MOVE_MS` timer runs only for a move that wasn't New when the review started. You play it; the review is a slip (the existing `cleanReview`), so it stays due and the slipped line comes back after two others.
- The Hint button names the next rung as now, and is gone when there is none.
- Punish keeps working: a punish that is New follows the same rule.
- Copy: the landing's "Miss a move and you'll see the right one…" (`src/landing/StoryBelowFold.tsx`) must be true after this; fix it if it isn't.
- Docs: `CLAUDE.md` (Cues and hints; the idea-cue gotcha's "two-rung ladder"), `CONTEXT.md` if a term changes; a new ADR `docs/adr/0013-a-miss-on-a-new-move-shows-it.md` (amends practice-fork's ladder), short, in the house style.

## Acceptance criteria

- [x] Vitest (`hint.test.ts`): New with a cue: idea shown free, next is 'move'; one press or one wrong try shows the move; New without a cue: one press or wrong try shows the move. Learning/Known: idea, piece, move by presses; wrong tries 1/2/3 show idea / idea+piece / all three; presses and tries combine by the max.
- [x] Playwright (fresh record, Italian, Practice): a wrong first move rings e2 and e4 (or the taught move's squares) at once; after 1.5 s the move has not been played; playing it continues the line; the line's result counts it as not clean.
- [x] Playwright (a record where the move is Learning): the second wrong try rings the piece, the third the target, then the move plays by itself after `SHOW_MOVE_MS`.
- [x] Existing hint e2e tests updated to the new ladder, not deleted.
- [x] `npm run lint && npm test && npm run build`, and the Practice e2e specs, green.

## Files likely touched

`src/practice/hint.ts` (+ test), `src/components/PracticePanel.tsx`, `src/landing/StoryBelowFold.tsx`, `e2e/app.spec.ts` (and any other spec with hint steps), `docs/adr/0013-…`, `CLAUDE.md`, maybe `CONTEXT.md`.

## As built

- `ladder()` (`src/practice/hint.ts`): `HintMove.wrong` is now the number of wrong tries at the move (was a flag). A New move's rungs are the idea (with a cue, shown by itself) and the move; one wrong try or one press reaches the move. A Learning or Known move keeps idea, piece, move (piece, move without a cue); its k-th wrong try reaches the k-th of idea, piece, move, combined with presses by the max. `press` and `cleanReview` are unchanged.
- `PracticePanel`: the ladder gets the misses at the ply (`DrillState.wrongAttempts`, at least 1 after any miss, so an illegal try still counts as one, as it did for the slip). The move rung rings both squares (a New ladder has no piece rung to ring the from-square). The `SHOW_MOVE_MS` timer skips a New move: you play it, and the review is a slip through the existing `cleanReview`. The Hint button is removed when no rung is left; while the opponent moves it stays, disabled, and names no rung (it read "Hint piece", which would now flicker between two "Hint move"s on a fresh line). The dead `button:disabled .hint-rung` CSS rule went with it.
- Punish needs nothing more: a New punish has no cue, so its one rung is the move, shown on the first miss or press and played by hand.
- Landing: "Miss a move and you'll see the right one, then the line comes back until you get it" is true now (a New move at once; a Learning one by the third miss; a slipped line comes back after two others), so it is unchanged.
- Tests: `hint.test.ts` (12, the New ladder with and without a cue, the climb on wrong tries with and without a cue, presses and tries by the max). e2e (`e2e/app.spec.ts`): new "practice miss on a New move" (clocked: 1.d4 rings e2 and e4 at once, no Hint, nothing played 1.5 s later, played by hand, the line one slip short, the review a slip) and "practice misses on a Learning move climb the ladder" (idea, piece, target, then the move plays itself at 700 ms; checked to fail when every miss counts as one). Updated, not deleted: the hint ladder test (now New: one press shows the move, the button goes, nothing plays, played by hand; the disabled button reads "Hint" while Black replies), the New and Learning cue tests, the slip test (the miss rings the move instead of a Hint press), the 1440 shell's foot ("Hint move", "Skip") and fits-one-screen (no Hint after a miss on a New move).
- Docs: ADR 0013 (amends practice-fork's ladder and its move rung), CLAUDE.md "Cues and hints" (the one place the ladder is described) and the cue gotcha's sentence (now points there), CONTEXT.md "Hint". Three build decisions in `decisions.md`.
- Checks: lint, `npm test` (2868 passed), build green; the hint and wrong-move e2e tests green. The whole suite ran once under heavy load (load average 20 to 50, other worktrees busy): 237 of 247; none of the 10 failures is in Practice. Rerun once, 6 passed; then branch replay and navigation passed (navigation twice on the branch and the base). Zoom control (`app.spec.ts:1185`) and gallery G3 wheel (`gallery.spec.ts:318`) fail the same way on the base commit (ticket 01) under the same load, and neither reaches the changed code. Worth one rerun on a quiet machine.
- Deviation: none from the ticket. Two readings the ticket left open (a cue-less Learning move's first wrong try, an illegal try) are decided in `decisions.md`.

## Comments

- 2026-12-13: merged into master at c4fa784 (merge of `feat/easier-learning`, at David's request); closed.
