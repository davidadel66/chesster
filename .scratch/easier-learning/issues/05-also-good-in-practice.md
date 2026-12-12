# 05: Also good, and what a move costs, in Practice

Status: ready-for-agent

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

- [ ] Vitest (`consequence.test.ts`): the table path for each kind, `equal` at 0/20/21 cp, the evals path still preferred, null when neither has it.
- [ ] Vitest (`hint.test.ts`): `cleanReview` with an also-good try on a New move is clean; on a Learning move it is not.
- [ ] Playwright (fresh record, Italian, Practice): on 1.e4 (New), 1.d4 reads "also good", is not struck, the move is shown, and after playing 1.e4 the line's result counts it clean. Pick another pair if 1.d4 isn't within 20 cp in the data; name the pair from the data in the test.
- [ ] Playwright (a record where that move is Learning): the same try is a slip in the neutral tone.
- [ ] Playwright: a clearly bad move in an opening that had no costs before (e.g. the London) shows "costs about …".
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/practice/consequence.ts` (+ test), `src/practice/hint.ts` (+ test), `src/components/PracticePanel.tsx`, `src/App.css`, `e2e/app.spec.ts` or a new spec, `CLAUDE.md`, `CONTEXT.md`, `docs/BACKLOG.md`, `docs/adr/0014-…`.
