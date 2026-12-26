# 30: New moves per session follow the daily goal

Status: done (merged into master at 9773af5)

Blocked by: 16 (the session end's primary action, whose "Learn 10 more" text this changes)

Size: S

E2E port: 5330 (`E2E_PORT=5330 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 37; Solution 4).
- **The owner's answer** (`decisions.md`, "Owner's answers to the four product questions", 2026-12-13): "New moves per session follow the daily goal ('Follow the goal'): the New allowance equals the goal (10/20/30/50), so a first session reaches it. Built as ticket 30 after ticket 16; ADR 0012 gets an addendum."
- The problem (plan 4.2's verifier correction and "Missing from the plan (verifier)"): a first session ends at "10 of 20 today": the New allowance is 10 (`NEW_PER_SESSION`, `src/practice/session.ts:54`) and the default goal 20 (`DEFAULT_GOAL`, `src/progress/progress.ts:24`). "The biggest daily-loop issue in the evidence."
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/advance-d-3-line2-yourmove.png`; `research.json` critic 1.
- Ticket 23 also edits the stop's actions in `PracticePanel.tsx`; whichever lands second rebases.

## What to build

- **The allowance is the goal**: `newSession()` (`session.ts:56-…`, `newAllowance: NEW_PER_SESSION` at `:62`) takes the allowance: `newSession(allowance)`, called with the record's goal (`progress.goal`) where App starts a session (`App.tsx:103`, `:106`, `:191`). "Learn more" adds the goal: `learnMore(s, by)` (`session.ts:194-197`), `App.tsx:362` passes the goal. Remove `NEW_PER_SESSION` or keep it only as the default argument (10 is no longer a rule anywhere).
- **A goal changed mid-session** (on Progress, in another tab) applies to the next session and the next "Learn more"; the running session's allowance doesn't shrink.
- **The text**: the button reads "Learn {goal} more" (`PracticePanel.tsx:620-624`, which imports `NEW_PER_SESSION` at `:24`; the prop's doc at `:94`); the stop's status "That’s {n} new moves this session" (`:439`) already reads the session's allowance.
- **Punish**: `punish.ts:94` reads `newAllowance` already; no change beyond the tests.
- **ADR 0012 addendum** (`docs/adr/0012-learn-one-chapter-at-a-time.md`): a dated paragraph "The session's New allowance equals the daily goal (10/20/30/50), and Learn more adds the goal, so a first session can reach the goal (owner, 2026-12-13)."
- Comments and tests that say "10" or "NEW_PER_SESSION" (`session.test.ts:6`, `:213`, `:244`, `:427`, `:616`; `plan.test.ts:377-381`; `punish.test.ts:65`; e2e tests that click "Learn 10 more") follow.

## Acceptance criteria

- [ ] Vitest (`session.test.ts`, `plan.test.ts`): a session started with goal 20 allows 20 New moves before 'cap'; with goal 10, 10; `learnMore(s, 30)` raises it by 30; a fresh record's first plan at goal 20 can introduce up to 20.
- [ ] Playwright (`e2e/app.spec.ts`): with the default goal (20), a fresh Italian session introduces 20 New moves before the cap stop ("Keep going" plans in between are fine), the goal ring reads at least "20 of 20 today" there, and the cap's primary action reads "Learn 20 more"; with the goal set to 10 on Progress first, the cap comes after 10 New moves and reads "Learn 10 more".
- [ ] The ADR 0012 addendum is written.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5330 npm run e2e` green.

## Files likely touched

`src/practice/session.ts` (+ test), `src/practice/plan.test.ts`, `src/practice/punish.test.ts`, `src/App.tsx`, `src/components/PracticePanel.tsx`, `e2e/app.spec.ts`, `docs/adr/0012-learn-one-chapter-at-a-time.md`.

## As built

Branch `feat/ui-ux-30`. Before/after shots of a fresh seed-42 Italian session played to the New allowance's stop (a temporary capture spec, run on the old code with the change stashed, then on the new, then removed), in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/30/`: `before-cap-1440.png` / `before-cap-390.png` (the stop after 2 lines: "10 of 20 today", "Learn 10 more"), `after-cap-1440.png` / `after-cap-390.png` (the stop after 10 lines: "20 of 20 today", the 1-day streak earned, "Learn 20 more"), `after-keep-going-1440.png` (the first plan of 8 lines done: "18 of 20 today", Keep going), and the visual baselines' `visual-practice-before.png` / `visual-practice-after.png` / `visual-practice-end-diff.png`.

### What exists now

- **`newSession(allowance)`** (`src/practice/session.ts`): a session's New allowance is the number it is started with; `NEW_PER_SESSION` is gone (no default argument either, so every caller says which goal it starts with). **`learnMore(s, goal)`** adds the goal given.
- **App** (`src/App.tsx`): every new session (a Practise link's, entering Practice, Lines ↔ Punish, the Explore-time placeholder) is `newSession(progress.goal)`; Learn more is `learnMore(session, progress.goal)`. A goal changed mid-session (Progress, another tab) reaches the record and so the next session and the next Learn more; the running session's allowance only grows. A chapter pick keeps the session and its allowance, as before.
- **The button** (`src/components/PracticePanel.tsx`) reads "Learn {goal} more" from `today.goal` (the same record's goal: `setGoal` writes today's tally with it and a merge takes both from the account). The stop's status "That’s {n} new moves this session" already read `session.newAllowance`. Punish reads the same allowance (`punish.ts`), unchanged.
- **ADR 0012 addendum** (`docs/adr/0012-learn-one-chapter-at-a-time.md`, "the New allowance follows the daily goal").
- What the learner sees at the default goal (20): a fresh Italian's first plan holds 8 lines (it held 2), so the session list shows 8 rows and the phone header 8 dots; after them Keep going plans 2 more and the cap comes at 20 New moves with the ring full ("20 of 20 today"). Measured on the committed trees (clean play, seed 2026): the first stop at goal 10 / 20 / 30 / 50 comes after 2 / 10 / 15 / 30 lines in the Italian, 3 / 13 / 18 / 35 in the Ruy Lopez, 3 / 5 / 9 / 28 in the Sicilian, 5 / 13 / 21 / 28 in the London (at 50 every one of the London's 40 moves of yours is learned first: "All caught up").

### Decisions made here (two-way doors)

1. **No default argument.** The ticket allowed keeping 10 as `newSession`'s default; a default would let a caller (the e2e plan predictions especially) silently plan with 10 while the app plans with 20. Required, the type checker found every caller.
2. **The e2e predictions start with the record's goal** (`newSession(parseProgress(text).goal)`, `emptyProgress().goal`), so they fold `pickLine` exactly as the app does; `seededLine` takes an optional goal.
3. **The two e2e tests that reach the cap within one plan** (`e2e/daily-loop.spec.ts` "Learn 10 more is the primary action", `e2e/next-opening.spec.ts` "the New allowance used up with the Ruy Lopez due") now store a record with the goal at 10, which keeps them to one plan and their own subject; the default goal's path through Keep going to the cap is `e2e/app.spec.ts`'s.
4. **Tests that took a fresh plan to be 2 lines** now read its length from `freshPlan` (the fold the app makes): "practice skip" skips through all of it before "Session done" and Keep going (Line n + 1); the two replay tests and "practice end of a line" pass `last` only when the plan has 2 lines, and the last one expects Next after Line 2 while the plan has more.
5. **The real-tree smoke test** (`session.test.ts`, "a fresh session at the default goal (20) …") moved to goal 20; its bound "a beginner is stopped after a few lines" (< 5 lines, true at 10) became "stops well before every line is learned" (under half the lines; 10 of 37 at 20).

### Tests

- Vitest `src/practice/session.test.ts`: `newSession(goal)` for goals 10/20/30/50: New lines while one under the goal, `'cap'` at it (red before: the goal was ignored); at goal 20 not capped after 10; `learnMore(s, goal)` adds the goal given (+10 twice, +30 onto 20) and a goal lowered mid-session never shrinks what the session allowed (red before: `learnMore` took no goal); the room after the cap counts against the raised allowance. The rest of the file's calls pass 10, the goal they were written for.
- Vitest `src/practice/plan.test.ts`: at goal 10 the fresh record's plan ends `'cap'` and Learn 10 more plans; at the default goal (20) the first plan introduces more than 10 New moves and at most 20, and plans played out with Keep going between them stop at `'cap'` with exactly 20 introduced, Learn 20 more raising it to 40 (both checked red with the allowance pinned back to 10). `punish.test.ts` and `src/data/first-line.test.ts` pass their goal.
- Playwright `e2e/app.spec.ts` (replacing "progress New allowance: … Learn 10 more …"): for the default goal 20 and for a goal of 10 picked on Progress first (a record with a past day's tally, so Progress shows the picker; no moves, so all New), a fresh seed-42 session played cleanly, Keep going pressed between plans, stops at Learn more only once the goal's New moves are introduced (not before the last line), the ring reads at least "{goal} of {goal} today", the button "Learn {goal} more ↵"; nothing follows by itself; Learn more goes on to a line with new New moves. The default-goal one was red before the App change (the cap at 10).
- Visual baselines: `practice` and `practice-end` at 1440×900 (light and dark) and 390×844 regenerated (the longer session list; 8 plan dots). The 390 ones still passed within the 0.1% tolerance (six small dots), so they were rewritten with `--update-snapshots=all` to keep them true.

### Checks (from the worktree)

- `npm run lint` clean, `npm test` 104 files / 3360 passed (after merging feat/ui-ux at 41e7461, ticket 26), `npm run build` green.
- E2E with `E2E_PORT=5330 CI=1`, every spec, in two runs while other worktrees' suites loaded the machine (load average up to 120 on 11 cores): the specs this ticket touches or that cover Practice (app, chapters, daily-loop, next-opening, phone-practice, practice-result, keys, tally, masters, progress-page, start) 173 passed and 15 failed; 11 of those were 5-second waits on cold loads (Explore, navigation, zoom) and passed on a rerun at load 9; the other 4 were tests that assumed a two-line first plan (decision 4), fixed and green. The rest (a11y, account, board, board-extras, bots, credits, dark, explore-sizes, gallery, gallery-layout, games ×4, header, landing, loading, profile, progress-eras, settings, side-mark, sound, visual) 355 passed, 1 failed (gallery "B4 switching sides", a count read mid-switch; 3 of 3 on its own). After the merge: visual's Practice screens, daily-loop and next-opening 9 passed.

### Not done here

- At 1440 the session list's chapter heading wraps once its count has two digits ("Two Knights / Defense · 10 of 13"): the rail is 236px and long names wrap by design (ui-ux 6.7). A first session now reaches 10 learned lines, so it shows sooner. Left for the owner.
- At 390 the foot's "Play on" and the "↵" of "Learn {goal} more ↵" wrap to a second line; the same before this ticket (ticket 19's foot).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
