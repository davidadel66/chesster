# 23: Review across openings

Status: ready-for-agent

Blocked by: 16 (the review target helper and the stop's primary action on Enter)

Size: M

E2E port: 5323 (`E2E_PORT=5323 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 26; Solution 4).
- Plan item 8.1 ("Review all across openings", high, L), approved by the owner (`decisions.md` Owner's answers), narrowed by **decisions #10**: a session still runs inside one opening (ADR 0011, ADR 0012); when it ends with nothing left due here and another opening has moves due, the session end's one action is "Next: {opening} · N due". (The "Review · N due" link of ticket 16 already opens the opening with the most due.)
- Evidence: `research.json` critic 1 (no step from one opening's end to what's due elsewhere); `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/advance-d-3-line2-yourmove.png`.

## What to build

- **A pure helper** beside ticket 16's `reviewTarget` in `src/progress/progress.ts`, e.g. `nextDueOpening(p, now, currentId, openingIds)`: the opening other than `currentId` with the most due moves (`dueCount`), ties by practised last; null when no other opening has a move due. (Or give `reviewTarget` an `except` argument: choose the smaller change.)
- **The session end** (`PracticePanel.tsx`, the stop actions `:610-639`; Lines only, not Punish): at a stop where nothing is due here (`stop` is `'cap'`, `'chapter-done'` or `'caught-up'`; `'more'` means more is due here and keeps "Keep going") and `nextDueOpening` finds one, the primary action (`data-primary`, ↵, and Enter from ticket 16) is a link-button **"Next: {opening name} · N due"** (`data-testid="practice-next-opening"`) to `learnHash(id, undefined, 'practice')`. The stop's own actions (Learn 10 more, Next chapter, Review anyway) stay beside it as plain text buttons, not primary.
- The opening's display name from `OPENINGS` (`src/openings.ts`); N is that opening's due count.
- `App` passes `progress` and `now` down already (or the panel gets a `nextDue` prop computed in `App`: keep pure computation out of the panel if it is simpler).
- Nothing else changes: the plan, the stops, the session text ("Session done · n of m clean").

## Acceptance criteria

- [ ] Vitest (`progress.test.ts`): `nextDueOpening`: no other opening due → null; the current opening's own due moves are not counted; two others → the most due; a tie → practised last.
- [ ] Playwright (`e2e/app.spec.ts`): seed a record whose Ruy Lopez index has due moves; finish an Italian session to the cap stop (as the existing "Learn 10 more" test does): the foot's primary action reads "Next: Ruy Lopez · N due" with ↵, Enter opens `#/learn/ruy-lopez?mode=practice` in Practice; "Learn 10 more" ("Learn {goal} more" once ticket 30 has landed) is still there as a plain text button.
- [ ] Playwright: with no other opening due, the stop is as before (ticket 16's primary).
- [ ] Playwright: Punish is unchanged (no "Next:" action).
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5323 npm run e2e` green.

## Files likely touched

`src/progress/progress.ts` (+ test), `src/components/PracticePanel.tsx`, `src/App.tsx`, `e2e/app.spec.ts`.

## As built

(to fill in)
