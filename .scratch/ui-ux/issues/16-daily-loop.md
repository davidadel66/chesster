# 16: The daily loop: Review · N due, one action, Punish it

Status: done (merged into master at 2a03eaa)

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

Branch `feat/ui-ux-16`. Before/after shots (shot by `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/16/daily-loop.shots.ts`, copied into `e2e/shots/` to run with `playwright.shots.config.ts`, then removed): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/16/before/`, AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/16/after/`. States: the landing and Progress with 10 moves due (1440×900, 390×844; AFTER adds `progress-due-hover-1440x900.png`), Practice's three stops (Keep going and "All caught up in Paris Defense" at 1440×900 and 1000×800, "Learn 10 more" at 1440×900) and the start of a punish (1440×900, 1000×800).

### What exists now

- **`reviewTarget(p, now, openingIds)`** (`src/progress/progress.ts`): of the openings given, the one with the most moves due (`dueCount`, punishes included) with that count; between equal counts the one practised last; null when none has a move due. "Practised last" is `lastPractisedOpening`'s rule (the latest review among the opening's indexed moves), now one private helper (`lastReviewIn`) that both use; a review two openings share ties to the earlier in the order given (`AVAILABLE`'s).
- **The landing** (`src/components/Landing.tsx`, `startAction`): with a target, the nav's `nav-start` and the hero's `cta-start` both read "Review · N due" and go to `learnHash(target, undefined, 'practice')`; N is `dueTotal(progress, now)`, the same number Progress shows. Without one, "Start learning" to the opening practised last (else the Italian), in Explore, as before. `now` is fixed per visit (`useState(Date.now)`, as Progress does); the page remounts on every route change.
- **Progress** (`src/components/ProgressPage.tsx`, `DueTotal`): with some due, "N moves due" is one link (`progress-due-link`, inside `progress-due-total`) to Practice on the same target. At rest it reads as before (the accent serif count, the muted words), with the words on a soft `--border-soft` underline (the pattern of Profile's quiet link); on hover and focus the words and the underline go to `--text`. Its accessible name is "Review N moves due" (the visible text inside it). With nothing due it stays plain text, "0 moves due" over "You’re all caught up". The empty state is unchanged ("Browse openings").
- **A stop's one action** (`src/components/PracticePanel.tsx`): Keep going, Learn 10 more, Next chapter, and Review anyway when caught up (Lines and Punish) carry `<kbd aria-hidden="true">↵</kbd>` (one `ENTER_KEY` element, shared with Next) and stay `data-primary` text buttons; Review anyway beside Next chapter stays plain, with no ↵. One Enter effect serves both: after a line Enter is Next, at a stop it is the stop's action (`stopAction`), with Next's filter (a focused button, link, input, select or textarea keeps the key). The allowance, the goal and the plan are unchanged.
- **"Punish it"** (`PracticePanel.tsx`, `punishIt`): at ≥ 1100px, in Punish, while the status is "Punish it" (your move; not while the opponent plays the mistake) and before any wrong attempt, the foot's left slot shows the status as a `p.practice-cue` (`practice-punish-it`), in the chain after the cue and before the result. A wrong try puts the wrong-move line there, a right one the result; a Hint press keeps it (no try yet); an open note wins as before. Below 1100px the LineStrip stays.
- `PracticeFoot`'s doc comment names both.

### Two-way doors decided here

1. **Progress: the count is the link** (the ticket's "choose the calmer"): no word added, and the soft underline under "moves due" says it is a link without a "Review" beside it. The caption "across your openings" stays (ticket 08's). Asked of the owner below.
2. **N on the landing is the whole index's due total** (`dueTotal`, the Progress number), the target only from `AVAILABLE`. All twelve openings are available today, so the two agree.
3. **The tie-break reads moves, not punishes**, as `lastPractisedOpening` does, so "practised last" means one thing on the landing.
4. **Enter at "caught up"** presses Review anyway (the stop's one action), also in Punish, also when the tree has no mistakes ("No mistakes to punish here yet"), where it finds nothing and stops again, as the click does.
5. **"Punish it" follows the status title**, so it shows exactly while the hidden live region says "Punish it" and no wrong attempt was made; it uses the cue's class (16px, no "New" tag) and the status's own text.
6. **New tests in a new file, `e2e/daily-loop.spec.ts`** (the stops' Enter and ↵, Enter on a focused button, Punish's caught-up stop, "Punish it" at 1440 and the LineStrip at 1000), not `e2e/app.spec.ts`, which other tickets edit at the same time. The landing and Progress tests are in `e2e/header.spec.ts` beside the Practise-link test that shares its records. In `app.spec.ts` only the four text assertions that the ↵ changes were edited ("Review anyway ↵" ×2, "Learn 10 more ↵", "Keep going ↵").
7. **The stops in the e2e**: Keep going by skipping every planned line of a fresh seed-42 session; "Learn 10 more" by playing the seed-42 plan (two lines) cleanly; "All caught up in Paris Defense" from a seeded record (the band line and the Paris Defense chapter Known, the chapter picked).

### Tests

- Vitest (`src/progress/progress.test.ts`, "the review target"): nothing due → null (fresh, started but never reviewed, reviews not yet due); one opening due → it and its count; two with different counts → the most due wherever it is in the order; equal counts → the one practised last (a review in neither opening changes nothing; re-indexing moves the latest review); a move two openings share counts in each one's own count. The tie-break test was red before `lastReviewIn`.
- Playwright `e2e/header.spec.ts`: with `SICILIAN_LAST` (one due in each; the Sicilian practised last) both landing buttons read "Review · 2 due", go to `#/learn/sicilian?mode=practice`, are the landing's only button-styled links, and open Practice; with `NOTHING_DUE` (the same record due in 2099) "Start learning" opens the Sicilian in Explore; on Progress, with two due in the Italian and one in the Sicilian (practised last), "3 moves due" links to `#/learn/italian?mode=practice` and opens Practice; with nothing due, no link. Red before the change (the first and third).
- Playwright `e2e/daily-loop.spec.ts` (8 tests; 6 red before the change; the 1000px LineStrip one and the focused-button one already held, as they guard what must not change): Keep going shows ↵ and Enter starts the next plan; Learn 10 more shows ↵ and Enter presses it; Next chapter shows ↵, Review anyway beside it none, Enter goes to the next chapter; Review anyway in focus + Enter reviews this chapter instead; Punish caught up: Review anyway ↵ and Enter starts a punish; at 1440 "Punish it" in the foot until a wrong try (then the slip line) and until a right one (then "1 of 1 clean"); at 1000 the LineStrip and no "Punish it".

### Checks (from the worktree)

`npm run lint` (clean), `npm test` (85 files, 3040 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning). With `E2E_PORT=5316 CI=1`: `e2e/daily-loop.spec.ts`, `e2e/header.spec.ts`, `e2e/landing.spec.ts`, `e2e/progress-page.spec.ts`, `e2e/tally.spec.ts`, `e2e/chapters.spec.ts`, `e2e/practice-result.spec.ts`, `e2e/a11y.spec.ts` (86/86); `e2e/app.spec.ts -g` the stops, plan, Punish, landing, navigation, Progress, mastery-toast, end-of-line Enter, reply-chip keyboard and replay tests (24/25: "branch replay: cancel and replay", an Explore test this ticket doesn't touch, failed once under four workers and passed alone: load). The full suite was not run here (other tickets run theirs at the same time).

### After the review (decisions #16)

Review practice-spec-1: "Review · N due" counted due punishes and ranked by them, but it opens Lines, which never drills punishes, so an opening with only punishes due opened on New moves. `dueTotal` / `dueCount` (`src/progress/progress.ts`) now count only your moves (`entry.moves`), and `reviewTarget` ranks by them: the landing's N and target, Progress's "N moves due" link and each opening's "N due" row (whose Practise opens Lines too, so the rows still add up to the total), the switcher's counts and ticket 23's "Next: {opening} · N due" all follow. Due punishes stay with Punish, which picks them first. Tests: `progress.test.ts` (an opening with only punishes due is never the target; the due count never counts a punish), `games.test.ts`, and `e2e/header.spec.ts` (two punishes due in the Italian, one move in the Sicilian: "1 move due", the Italian's row "0 due", "Review · 1 due" to the Sicilian, which opens on the due move with no New cue); red before.

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
