# 16: The daily loop: Review · N due, one action, Punish it

Status: ready-for-agent

Blocked by: 02 (Practice's foot), 06 (the landing's CTAs), 08 (Progress's due band and empty state)

Size: M

E2E port: 5316 (`E2E_PORT=5316 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (stories 25–27; Solution 4).
- Plan item 4.1 with its verifier note (holds: the CTA uses `learnHash(id)` with no mode, App defaults to Explore, DueTotal is plain text; define the tie-break: most due, then practised last; `e2e/header.spec.ts`'s `SICILIAN_LAST` record has one due move in each of two openings, so its "Start learning" expectations change). decisions #10 (the link opens the opening with the most due; ties: the one practised last).
- Plan item 4.2 with its correction: keep a `data-primary` **text** button (a filled button would depart from Practice's text-button foot); add Enter and ↵ for the stop's one action (today Enter works only when `complete && !stopped`, `PracticePanel.tsx:300-311`). The allowance-vs-goal question is answered (`decisions.md`, "Owner's answers to the four product questions": the New allowance follows the goal) and built in ticket 30, after this one: do not change the allowance or the goal here.
- Plan item 4.5 with its note: at ≥1100px the foot's left slot is empty when a punish starts (Punish has no cues); below 1100px it already shows the LineStrip. "Punish it" applies at desktop width.
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/advance-d-3-line2-yourmove.png` (Session done, the next step a small link), `punish-d-0.png`; `research.json` critic 1, sweep 7, sweep 16.

## What to build

### "Review · N due" (4.1)

- A pure helper in `src/progress/progress.ts` (Vitest), e.g. `reviewTarget(p, now, openingIds)`: the opening with the most due moves (`dueCount`, `progress.ts:461`), ties broken by the one practised last (as `lastPractisedOpening`, `:369-382`), with its count; null when nothing is due. And the total due (`dueTotal`, `:469`).
- **The landing** (`src/components/Landing.tsx:23`, the nav's `nav-start` `:31-33` and the hero's `cta-start` `:51-53`): when something is due, both read "Review · N due" (N = the total due across your openings, the Progress number) and go to `learnHash(target, undefined, 'practice')`; otherwise "Start learning" as today (the opening practised last, else the Italian; ticket 18 later sends an empty record to the first run). `e2e/header.spec.ts:103-130` (the one-button rule, `SICILIAN_LAST`) changes: with that record the button reads "Review · 2 due" and opens `#/learn/sicilian?mode=practice` (both have one due; the Sicilian was practised last). Choose a record with nothing due for the "Start learning" assertions.
- **Progress** (ticket 08's due band, `DueTotal`): when some are due, the count links to the same target ("16 moves due" as a link, or a "Review" text link beside it: choose the calmer; record).
- **Progress's empty state** (ticket 08): its one button stays "Browse openings" to the gallery while nothing is practised (nothing can be due); ticket 18 replaces it with the first run.

### One clear next step at the session end (4.2)

- In Practice's foot (`PracticePanel.tsx:610-639`), a stop's one primary action (Keep going, Learn 10 more, Next chapter, or Review anyway when caught up) is a `data-primary` text button with `<kbd aria-hidden="true">↵</kbd>`, as Next is (`:611-613`); the secondary one (Review anyway beside Next chapter) stays plain.
- **Enter** presses the stop's primary action, with the same filter as Next's handler (a focused button, link, input, select or textarea keeps the key). Today the Enter effect (`:302-311`) returns when `stopped`.
- No change to the allowance, the goal or the plan.

### "Punish it" (4.5)

- In Punish at ≥1100px (`wide`), when a punish starts and before your first try, the foot's left slot shows "Punish it" (the status title, `PracticePanel.tsx:447`) in the cue style. It goes on your first try (the wrong-move line or the result take its place). Below 1100px the LineStrip stays as today.

## Acceptance criteria

- [ ] Vitest (`progress.test.ts`): `reviewTarget`: none due → null; one opening due → it; two with different counts → the most due; equal counts → the one practised last; a move shared by two openings counts in each opening's own count.
- [ ] Playwright (`e2e/header.spec.ts`): with `SICILIAN_LAST`, the landing's two buttons read "Review · 2 due" and open `#/learn/sicilian?mode=practice` in Practice; with a record with nothing due, "Start learning" opens the opening practised last in Explore (as before); the "one button" rule still holds (both buttons read the same).
- [ ] Playwright: Progress's due count opens Practice on the target opening.
- [ ] Playwright (`e2e/app.spec.ts`): at a "Session done" stop with more due ("Keep going"), Enter starts the next plan; at the cap stop, Enter is "Learn 10 more"; at "All caught up in {chapter}", Enter is Next chapter; the primary button shows ↵; focus on another button keeps Enter for that button.
- [ ] Playwright (1440, Punish): the foot's left slot reads "Punish it" before the first try and not after it; at 1000px wide the LineStrip shows instead.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5316 npm run e2e` green.

## Files likely touched

`src/progress/progress.ts` (+ test), `src/components/Landing.tsx`, `src/components/ProgressPage.tsx`, `src/components/PracticePanel.tsx`, `src/App.css`, `e2e/header.spec.ts`, `e2e/app.spec.ts`, `e2e/tally.spec.ts`.

## As built

(to fill in)
