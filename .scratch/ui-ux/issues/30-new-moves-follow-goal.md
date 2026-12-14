# 30: New moves per session follow the daily goal

Status: ready-for-agent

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

(to fill in)
