# 18: First run: side, then opening, then Practice

Status: ready-for-agent

Blocked by: 16 (the landing's CTA logic and Progress's empty state)

Size: M

E2E port: 5318 (`E2E_PORT=5318 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 29; Solution 4).
- Plan item 4.6 (an owner call, approved: "the first-run picker now", `decisions.md` Owner's answers) and **decisions #11**: no rating question; side, then opening, then straight into Practice.
- The owner's taste: no copy beyond titles; no intro pop-ups or coach marks (plan "What to skip").
- `docs/BACKLOG.md` lists Practice onboarding as "later" (the "i" beside the chapter picker and a tutorial): this ticket is only the side and opening picker; the rest stays in the backlog.
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/competitors/shots/chessbook-home.png`, `chessbook-flow0.png` … `chessbook-flow3.png`, `chesscom-lessons.png`; `research.json` competitors 7.

## What to build

- **Who sees it**: a record with nothing practised: `hasPractised(progress)` false (`src/progress/progress.ts`, already tested; opening Practice once writes an index entry, which counts; `ProgressPage.tsx:65` uses the same check). Everyone else keeps ticket 16's targets.
- **A route** `#/start` (`src/route.ts`, `Root`; title "Start · chesster" through Root's title effect), so Back works between steps. `src/components/StartPage.tsx` with `SiteHeader current={null}`, one step at a time, keyed by a query (`#/start` then `#/start?side=black`), no copy beyond titles:
  1. **Side**: title "Play as"; two boards side by side (the start position from White's side and from Black's), each with its title "White" / "Black" under it, each a link to step 2.
  2. **Opening**: title "White openings" / "Black openings"; that side's available openings (`OPENINGS` filtered by `learner` and `AVAILABLE`) as mini boards of their trunk's end position (as `OpeningsStrip` builds them, `src/landing/OpeningsStrip.tsx:14-27`), each with its name; each a link to `learnHash(id, undefined, 'practice')`.
- No rating question, no explanations, no skip button (the header's links are the way out).
- **Entry points**: the landing's "Start learning" (both buttons, `Landing.tsx`) and Progress's empty-state button go to `#/start` when nothing is practised.
- Card-less (lines, spacing and type); boards in the one board frame; phones: the side boards stack or shrink side by side, the openings in two columns; no sideways scroll at 390.

## Acceptance criteria

- [ ] Vitest: `parseRoute('#/start')` and `#/start?side=black` (`src/route.test.ts`).
- [ ] Playwright (fresh record): the landing's "Start learning" opens `#/start`; picking Black shows the 7 Black openings as boards with their names; picking the Sicilian opens `#/learn/sicilian?mode=practice` in Practice as Black; Back returns to the side step.
- [ ] Playwright: with a practised record, "Start learning" / "Review · N due" behave as in ticket 16 (no first run).
- [ ] Playwright: Progress's empty state button opens `#/start`.
- [ ] Playwright at 390×844: both steps fit with no sideways scroll; axe passes on both steps.
- [ ] `e2e/header.spec.ts` "a fresh visitor goes straight into the Italian" changes to the first run (update it).
- [ ] `npm run shots` of both steps at all four sizes; `npm run lint && npm test && npm run build && E2E_PORT=5318 npm run e2e` green.

## Files likely touched

`src/components/StartPage.tsx` (new), `src/route.ts` (+ test), `src/Root.tsx`, `src/components/Landing.tsx`, `src/components/ProgressPage.tsx`, `src/App.css`, `e2e/header.spec.ts`, `e2e/start.spec.ts` (new).

## As built

(to fill in)
