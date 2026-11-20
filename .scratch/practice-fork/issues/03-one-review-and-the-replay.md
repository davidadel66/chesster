# 03: One review per move, and the replay

Status: ready-for-human (built on `pf/03-replay`; left for a human: the merge into `feat/practice-fork`. As built notes are in decisions.md under "A retry with nothing left for you to play is dropped")

Blocked by: 02 (`settled` and the plan)

Size: M–L

## Spec

`.scratch/practice-fork/spec.md` ("2. Settled moves and who plays a ply", "4. Replay timing" without the arrows); ADR 0011.

## What to build

You play each of your moves once per session. From the second line on, the moves you already played clean replay by themselves at the start of the line, fast, and you take over at the first move that is new to this session. No arrows or labels yet (ticket 04).

- The ply rule (pure): the opponent's ply plays itself; yours plays itself when its key is settled, else it waits for you. A self-played move records no review and does not count in the line's result.
- A clean review settles the move; a slip unsettles it, so a slipped move is played by hand the next time it comes up, in any line. A line back after a slip replays up to the first move you slipped on and is tagged "again".
- A retry whose moves are all settled when its turn comes is dropped from the plan.
- Timing: the first self-played ply after 500 ms, then 260 ms a ply (180 ms animation) while nothing has waited for you yet; the normal 550 ms after that.
- Skip the replay: Space, Enter, → or a click or tap on the board puts the board at the first ply that waits for you. It records nothing.
- Reduced motion: that jump happens by itself when the line starts; no piece animation.
- Works from Black's side: on the first line White's first move plays at normal pace; later lines replay both sides' moves.
- The line's result counts your moves played by hand ("Line complete!" sub-line: "{n} of {m} clean" in place of the slip count).

## Acceptance criteria

- [x] Vitest (the ply rule): opponent ply → self; settled key → self; unsettled or never reviewed → you; a transposition fixture (the same position reached by another move order after the lines part) → self.
- [x] Vitest (session): a clean review adds to `settled`, a slip removes; a retry with every move settled is dropped; with one unsettled it stays.
- [x] Playwright (seeded Italian): on line 2 the shared moves appear with no click and the first click needed is your first move not yet played this session; after both lines, today's tally equals the distinct moves of yours played by hand, and the stored record has each of them once.
- [x] Playwright: Space during the replay shows the take-over position at once; so does a click on the board; neither records a review or a slip.
- [x] Playwright (reduced motion emulated): line 2 opens on the take-over position.
- [x] Playwright (Sicilian as Black): line 1 starts with White's move played for you; line 2 replays to your first new move with the board facing Black.
- [x] Playwright: a wrong attempt on a move shared with the next line → the next line's replay stops before that move and you play it; the slipped line later returns tagged "again" and replays up to its slipped move.
- [x] The progress e2e tests that count reviews (daily goal, mastery toast, slip comes back) are updated to the new tallies with their intent kept.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/practice/session.ts` (+ test), `src/practice/plan.ts` (+ test), `src/drill.ts` or a small `src/practice/ply.ts` (+ test), `src/components/PracticePanel.tsx` (the timers, the skip, "again"), `src/App.tsx` (reviews only for hand-played moves), `src/App.css`, `e2e/app.spec.ts`.

## Tests

Vitest for the rule; Playwright for the replay, the skip, reduced motion, Black, and the tally.
