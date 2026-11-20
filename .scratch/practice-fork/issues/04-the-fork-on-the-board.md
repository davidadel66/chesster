# 04: The fork on the board

Status: ready-for-human (built on `pf/04-fork`; left for a human: the merge into `feat/practice-fork`. As built notes are in decisions.md under "The fork arrows and labels are the app's own overlay")

Blocked by: 03 (the replay it decorates)

Size: M

## Spec

`.scratch/practice-fork/spec.md` ("3. The fork (pure)", "4. Replay timing": the pause, arrows and labels); prototype reference `src/proto/practice/VariantC.tsx` on `prototype/practice` (read only) and the screenshots `c-1-new-line-fork.png`, `d-2-new-line-starts-with-cue.png`.

## What to build

When a line leaves the most similar line you already played this session, the board shows it: the replay pauses for a second with the earlier line's reply as a faded arrow and a struck-through label ("4…Bc5"), then the new reply is played with an accented arrow and "Now · 4…d5". Both stay until you play your next move.

- `forkOf(completed, next)` (pure): the longest common prefix by moves against the lines completed this session; ties to the most recently completed; null for the first line and when the most similar line is the same line; skipped lines are not compared against. Returns the other line, the ply, this line's reply and the earlier one.
- The overlay is the app's own (SVG arrows and positioned labels inside the board wrapper), coloured by tokens on `:root`, placed by square and orientation. Labels are clamped inside the board; when both replies end on one square the earlier label sits on its origin square.
- Skipping the replay, or reduced motion, shows the fork position with both arrows and labels at once.
- When the replay stopped before the fork (a slipped move in the shared part), the fork reply arrives later at normal pace, with its arrows and labels.
- From Black's side the labels read like "Now · 3.d4" and sit on the right squares.

## Acceptance criteria

- [x] Vitest (`forkOf`): no completed line → null; two candidates with equal prefixes → the later one; the same line → null; a longer prefix earlier in the session beats the previous line; a skipped line is ignored; a transposition fixture forks where the moves first differ.
- [x] Playwright (seeded Italian): on line 2, an element "Now · {label}" and a struck-through element with the earlier reply's label are on the board, each with an arrow whose ends are the move's squares; before the fork reply is played only the earlier one shows; after your next move none shows.
- [x] Playwright: line 1 shows no fork element; a line tagged "again" shows none.
- [x] Playwright (Sicilian as Black): the labels' positions match their squares with the board flipped (compare bounding boxes with the squares').
- [x] Playwright (reduced motion; and Space during the replay): both labels are shown on the fork position.
- [x] No colour literal is added outside `:root` (the `App.css` rule).
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/practice/fork.ts` (+ test), `src/components/ForkOverlay.tsx` (new), `src/components/PracticePanel.tsx`, `src/App.css` (tokens for the two arrows and labels), `e2e/app.spec.ts` or a new `e2e/practice.spec.ts`.

## Tests

Vitest for the computation; Playwright for what is on the board, both sides, reduced motion.
