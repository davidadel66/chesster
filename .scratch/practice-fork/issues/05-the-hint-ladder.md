# 05: The hint ladder

Status: ready-for-agent

Blocked by: none (it touches the same panel as 01–04; build it after them if one agent runs the tickets in order)

Size: M

## Spec

`.scratch/practice-fork/spec.md` ("6. Hint ladder and the clean rule", "8. Screen and components": the slip); decisions.md (the slip card; amends gamification "Slips teach").

## What to build

One Hint button that gives help a rung at a time, and says what the next press gives. Without cue data yet, the ladder has two rungs: "Hint piece" rings the piece; "Hint move" rings both squares and plays the move after 700 ms. The Show move button is gone; Skip stays.

- A pure ladder module: the rungs for a move (idea, piece, move; no cue → piece, move), the rung shown by itself (the idea, for a New move with a cue), the next rung, and whether the review is clean (no wrong attempt, no press).
- Any press makes the review a slip, once per move for the line's result. The move rung records the slip review when it plays the move, as Show move did.
- The slip card goes. After a wrong attempt the panel shows the tried move struck through, "not quite", and the consequence line; the cue will join it in ticket 06. The "also playable" sentence no longer names the taught move.
- Works in Punish mode (two rungs).

## Acceptance criteria

- [ ] Vitest (ladder): with a cue and New → the idea is shown by itself, next is piece, a first-try move is clean; with a cue and Learning or Known → nothing shown, next is idea, pressing makes it not clean; without a cue → next is piece; after the last rung there is no next.
- [ ] Vitest (`consequence`): the "playable" text does not contain the taught move's SAN; the other kinds are unchanged.
- [ ] Playwright: the button reads "Hint piece"; one press rings only the from-square and it then reads "Hint move"; a second press rings both squares, the move is played 700 ms later, the review is a slip and the line's result is not clean; no element with the Show move test id exists.
- [ ] Playwright: a wrong attempt shows the struck move, "not quite" and (where the data has both evals) the consequence; no note and no move label of the taught move is on screen.
- [ ] Playwright: Punish mode: two presses solve the punish, recorded as a slip.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/practice/hint.ts` (+ test), `src/practice/consequence.ts` (+ test), `src/components/PracticePanel.tsx`, `src/App.css`, `e2e/app.spec.ts` (the hint, show move and slip card tests).

## Tests

Vitest for the ladder and the wording; Playwright for the button, the rings and the slip.
