# 02: A miss on a New move shows the move

Status: ready-for-agent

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

- [ ] Vitest (`hint.test.ts`): New with a cue: idea shown free, next is 'move'; one press or one wrong try shows the move; New without a cue: one press or wrong try shows the move. Learning/Known: idea, piece, move by presses; wrong tries 1/2/3 show idea / idea+piece / all three; presses and tries combine by the max.
- [ ] Playwright (fresh record, Italian, Practice): a wrong first move rings e2 and e4 (or the taught move's squares) at once; after 1.5 s the move has not been played; playing it continues the line; the line's result counts it as not clean.
- [ ] Playwright (a record where the move is Learning): the second wrong try rings the piece, the third the target, then the move plays by itself after `SHOW_MOVE_MS`.
- [ ] Existing hint e2e tests updated to the new ladder, not deleted.
- [ ] `npm run lint && npm test && npm run build`, and the Practice e2e specs, green.

## Files likely touched

`src/practice/hint.ts` (+ test), `src/components/PracticePanel.tsx`, `src/landing/StoryBelowFold.tsx`, `e2e/app.spec.ts` (and any other spec with hint steps), `docs/adr/0013-…`, `CLAUDE.md`, maybe `CONTEXT.md`.
