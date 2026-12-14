# 23: Review across openings

Status: done (merged into master at 2a03eaa)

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

Branch `feat/ui-ux-23`. Before/after shots (shot by `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/23/next-opening.shots.ts`, copied into `e2e/shots/` to run with `playwright.shots.config.ts`, then removed): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/23/before/`, AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/23/after/`. States, each with nothing left due in the Italian and 3 Ruy Lopez moves due, at 1440×900, 1366×650, 1000×800 and 390×844: the cap stop after a played plan ("Session done · 2 of 2 clean", Learn 10 more), "All caught up in Paris Defense" (Next chapter), and "All caught up" (Review anyway).

### What exists now

- **`nextDueOpening(p, now, currentId, openingIds)`** (`src/progress/progress.ts`, beside `reviewTarget`): `reviewTarget` over `openingIds` without `currentId`, so the current opening never competes however much it has due: the other opening with the most moves due (`dueCount`, punishes included) and that count, ties to the one practised last; null when no other opening has a move due.
- **`App`** (`src/App.tsx`, `nextOpening`): at a Lines stop with nothing left due here (`stop` is `'cap'`, `'chapter-done'` or `'caught-up'`; `'more'` and Punish give null), `nextDueOpening(progress, pickedAt, config.id, AVAILABLE)` with the opening's name from `OPENINGS` (`openingById`), passed to `PracticePanel` as `nextOpening: { openingId, name, due } | null`. `pickedAt` is the time the stop itself is computed at (`planEnd`), so both read the record at one moment.
- **The session end** (`src/components/PracticePanel.tsx`): with `nextOpening`, the stop's one action is a link, `<a data-primary data-testid="practice-next-opening">Next: {name} · {N} due ↵</a>` to `learnHash(id, undefined, 'practice')`, last in the foot; Learn 10 more, Next chapter and Review anyway stay beside it as plain text buttons (no `data-primary`, no ↵). Enter (ticket 16's one effect, with its focused-control filter) follows the link (`location.hash`), so Root mounts Practice on that opening as any Practise link does. Without `nextOpening` every stop is as ticket 16 left it. The plan, the stops, the stop lines and the session text are unchanged; so is Punish.
- **CSS** (`src/App.css`): the foot's text-button rules read `.practice-foot-actions :is(button, a)`, so the link looks and hovers like the buttons (accent as the primary). `.practice-foot-actions` wraps (`flex-wrap: wrap`, flush right, `max-width: 100%`): at 390 a stop's five actions no longer run off the screen; the link takes a row of its own under the others. A stop's line now sizes to its content like the line's result (`.practice-foot-left:has(> :is(.practice-outcome, .practice-stop))`), so "All caught up" stays beside its two actions at 1000 instead of taking a row of its own.
- `PracticeFoot`'s doc comment names the link.

### Two-way doors decided here

1. **A new function, not an `except` argument** on `reviewTarget`: a one-line wrapper whose name says what the session end asks, and `reviewTarget`'s callers (the landing, Progress) are untouched.
2. **"Not counted" means "never the answer"**: the current opening is left out of the candidates; a move it shares with another opening still counts in that opening's own count, as `reviewTarget` counts it. At a Lines stop a shared move of yours can't be due (the step rule would have planned it), so only a shared punish could, the same edge the landing's "Review · N due" already has (its N includes punishes, which Practice opens in Lines).
3. **The openings offered are all of `AVAILABLE`**, both sides: a Black opening due after a White session is offered, as the landing's target does.
4. **The computation is in `App`** (the ticket's "keep pure computation out of the panel"); the panel gets a ready `{ openingId, name, due }` and builds only the href.
5. **The link is last** in the foot, where the primary action sits after a line (Next) and at every stop.
6. **Tests in a new file, `e2e/next-opening.spec.ts`**, not `e2e/app.spec.ts` (other tickets edit it at the same time), as ticket 16 did with `daily-loop.spec.ts`.
7. **The wrap and the stop line's width** (CSS above) are layout fixes the longer action needed; nothing else in the foot moves.

### Tests

- Vitest (`src/progress/progress.test.ts`, "the next opening due"): no opening but the current one due → null (a fresh record too); the current opening with the most due is never the answer, the other one is, with its own count (both ways round); two others due → the most due wherever it is in the order; equal counts → the one practised last, and a later review moves it. The first was red before `nextDueOpening` existed; the others were checked red against a variant without the filter or with "the first other opening with anything due".
- Playwright `e2e/next-opening.spec.ts` (7 tests; the four that need the link were red before the change, the three guards passed before and after): the seed-42 plan played to the cap stop with 3 Ruy Lopez moves due → "Next: Ruy Lopez · 3 due ↵" is the one `data-primary` (accessible name without ↵, href `#/learn/ruy-lopez?mode=practice`), Learn 10 more ("Learn 10 more", no ↵), Review and Play on plain, the session text as before, and Enter opens Practice on the Ruy Lopez (heading, Practice pressed, a line under way); "All caught up in Paris Defense" → the link primary, Review anyway and Next chapter plain, a click opens Practice there; "All caught up" → the link primary, Review anyway plain, Enter follows it; Next chapter in focus + Enter goes to the next chapter, not the Ruy Lopez; the Ruy Lopez due only next week → the stop as before (Next chapter ↵ primary, no link); Keep going (more due here) unchanged with the Ruy Lopez due; Punish caught up with the Ruy Lopez due → Review anyway ↵, no link.

### Checks (from the worktree)

Before the merge: `npm run lint` (clean), `npm test` (85 files, 3044 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning). With `E2E_PORT=5323 CI=1`: `e2e/next-opening.spec.ts`, `e2e/daily-loop.spec.ts`, `e2e/practice-result.spec.ts`, `e2e/chapters.spec.ts`, `e2e/tally.spec.ts`, `e2e/a11y.spec.ts`, `e2e/header.spec.ts` (77/77); `e2e/app.spec.ts` in full (99/99).

The merge of `feat/ui-ux` (tickets 11, 12, 15 and 18) had two conflicts, both comments: `PracticeFoot`'s doc comment (kept both: the next opening's link and ticket 11's `after` row) and the comment over `.practice-foot-actions :is(button, a)`, a rule both sides had written alike (ticket 11 puts the bot game's Lichess link in the foot), now naming both links. The wrap on `.practice-foot-actions` also covers the bot game's foot, which shares it; it changes nothing where the actions fit.

After the merge: `npm run lint` (clean), `npm test` (89 files, 3096 passed, 3 skipped), `npm run build` (ok). With `E2E_PORT=5323 CI=1`: `e2e/next-opening.spec.ts`, `e2e/daily-loop.spec.ts`, `e2e/practice-result.spec.ts`, `e2e/chapters.spec.ts`, `e2e/a11y.spec.ts`, `e2e/bots.spec.ts`, `e2e/tally.spec.ts` (68/68); `e2e/app.spec.ts` in full and `e2e/header.spec.ts` (123/123). The AFTER shots were taken again on the merged tree. The full suite was not run here (other tickets run theirs at the same time).

### After the review (decisions #16)

`nextDueOpening` ranks the other openings by your moves due only (`dueCount` no longer counts punishes, ticket 16's note), so "Next: {opening} · N due" never sends you to an opening whose only due items are punishes, which Lines would show as "All caught up" (the review found two such openings sending you back and forth). Vitest: "never is an opening with only punishes due".

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
