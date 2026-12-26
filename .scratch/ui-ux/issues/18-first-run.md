# 18: First run: side, then opening, then Practice

Status: done (merged into master at 9773af5)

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

Branch `feat/ui-ux-18`. Before/after shots (shot by `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/18/first-run.shots.ts`, copied into `e2e/shots/` to run with `playwright.shots.config.ts`, then removed): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/18/before/` (a fresh landing, Progress's empty state, and `#/start` before it existed, which was the landing), AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/18/after/` (the same, plus both steps and White's openings at 1440×900, 1366×650, 1100×800 and 390×844, full-page phone shots, 760 and 900 wide, the hover and the keyboard focus ring). `npm run shots` of both steps (the two new `SCREENS` entries) at the four sizes: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/18/npm-shots/`.

### What exists now

- **The route** (`src/route.ts`): `{ name: 'start'; side?: Side }`. `#/start` is the side step; `#/start?side=white` / `?side=black` that side's openings (lowercased like every route, so `#/Start?Side=BLACK` too); any other `side` value, or none, is the side step; `#/start/`, `#/start/black` and `#/starts` stay the landing (exact segments). `startHash(side?)` writes both. `sameRoute` compares the side, so the step change re-renders (and gets the route's view transition) and each step is its own history entry: Back goes from Practice to the openings, then to the side step.
- **The title** (`src/title.ts`): "Start · chesster" on both steps, through Root's title effect.
- **`sideOpenings(side, available = AVAILABLE)`** (`src/openings.ts`): one side's available openings in catalogue order. The landing's strip (`OpeningsStrip.tsx`) now reads it too, in place of its own two filters.
- **The page** (`src/components/StartPage.tsx`, in Root's chunk like Landing and Progress): `SiteHeader current={null}` (no link marked; the header's links are the way out, no skip), then one step:
  1. **"Play as"**: two links in a list (`start-sides`; `start-side-white`, `start-side-black`), each the start position as a `MiniBoard` from that side (Black's turned round) with "White" / "Black" under it in the serif at 28px, to `startHash(side)`.
  2. **"White openings" / "Black openings"**: the side's `sideOpenings` as links (`start-opening`, `data-opening`), each a `MiniBoard` of the trunk's end position facing you with the trunk's last move tinted (as the strip builds it), and the name under it (16/600), to `learnHash(id, undefined, 'practice')`.
  No paragraph, no button, no rating question. Each board sits in the one board frame (`--radius-board`, `--shadow-board`); everything else is type and spacing.
- **Entry points**: the landing's `startAction` (`Landing.tsx`, both `nav-start` and `cta-start`) returns "Start learning" to `#/start` while `hasPractised(progress)` is false, before ticket 16's targets; everyone else keeps ticket 16's ("Review · N due", else the opening practised last in Explore, else the Italian). Progress's empty state (`ProgressPage.tsx`) is "Start learning" to `#/start` (it shows only while nothing is practised).
- **Layout** (`App.css`, "The first run"): the body is `simple-page-body start-body`, centred, up to `--page-max`. The side boards are `min(360px, half the width less the gutters and a 64px gap, 100vh − 280px)` side by side; the openings 168px boards in centred rows of at most `--per-row` (set from the count: five in one row, seven as four over three), each item 16px wider than its board so "Scandinavian Defense" stays one line. At ≤ 480px both steps are two equal columns (the sides about 171px each at 390, the openings a two-column grid). It fits 1366×650 without scrolling (Black's two rows end at about 640px).

### Two-way doors decided here

1. **Progress's empty-state button reads "Start learning"** (was "Browse openings"): it now opens the first run, and the landing's button with the same target says the same. The test id `progress-openings` stays, so the other specs' locators hold.
2. **The side boards stay side by side on a phone** (the ticket allows stacking or shrinking): both choices are in view at once at 390×844 without scrolling.
3. **Seven openings as four over three, centred** (not one long row like the landing strip, not a left-aligned grid): a block that fits 1366×650 and reads as one picker. At 760 wide that becomes three, three, one (centred); on a phone two columns, the last one in the left column (the ticket's "two columns").
4. **Names: the side names in the serif (28px), the opening names in Inter 16/600** (the strip's style), all centred, underlined on hover like the strip's.
5. **The names use proportional figures** (`font-variant-numeric: normal` on `.start-name`): the body's global `tabular-nums` widens Inter's hyphen by about 3px, which read as "Caro - Kann". The landing strip's names (`.opening-card-name`) still have the wide hyphen; that is ticket 06's area, left for ticket 29 or the owner.
6. **No `key` on StartPage**: it has no state, so the route alone picks the step.
7. **Tests**: the new behaviour in a new file, `e2e/start.spec.ts` (6 tests); the first run added to header.spec's `SURFACES` (so the one-header, chip, geometry and middle-width tests cover it) and to `e2e/screens.ts` (`start`, `start-black`: `npm run shots` and the axe pass at 1440). Assertions this change made false were updated: header.spec's fresh-visitor test (now "gets the first run"), app.spec's navigation test (nav-start and cta-start open `#/start`), app.spec's landing-story hrefs, app.spec's Progress empty-state test (its button opens `#/start`) and progress-page.spec's button text.

### Not changed (noted)

- A visitor who opens Practice and leaves before playing a move counts as practised (the index entry, as the ticket says), so the first run won't show again; their "Start learning" then falls back to ticket 16's last-practised rule, which reads reviews, so with none it is the Italian in Explore, even after picking a Black opening. Small, and ticket 16's rule; asked of the owner below.
- Signed in on a new browser, the landing reads the browser's record until the account's merges, so "Start learning" can point at `#/start` for that moment (as it pointed at the Italian before).
- Two quick Backs in a row log Chrome's "Transition was skipped" rejection from the route's view transition (`route.ts` never handles the transition's promises); harmless and older than this ticket.

### Tests

- Vitest: `src/route.test.ts` ("'start' → the first run": the side step for `#/start`, `#start`, `/start`, `#/Start`, an empty query, an empty or unknown side; each side's step and `startHash`'s round trip; `#/start/`, `#/start/black`, `#/starts` are the landing), `src/title.test.ts` ("Start · chesster" on both steps), `src/openings.test.ts` (`sideOpenings`: the five and the seven in catalogue order; one not available is left out). All red first.
- Playwright `e2e/start.spec.ts`: a fresh visitor's "Start learning" (both buttons) is `#/start`; "Play as", White and Black boards facing their sides (by the corner pieces), no paragraph, no button, no current link; Black shows the seven names with their boards and Practice links; the Sicilian opens Practice "as Black" on a board facing Black; Back returns to Black's openings, then to the side step. White: the five, the Italian into Practice as White. Progress's empty state: "Start learning" to `#/start`. Opening Practice once (an index entry, no reviews) counts: no first run on the landing or Progress (this one guards; it held before). No boxes on either step but the boards' one frame (`boxesIn`). At 390×844 no sideways scroll on either step, the sides side by side and whole on screen, the openings in two columns inside the screen, and axe passes on both steps. Five red before the page.

### Checks (from the worktree)

After merging `feat/ui-ux` (ticket 15's credits page: the `credits` route, title, Root case and CSS sit beside this ticket's; conflicts in `route.ts`, `title.ts`, `Root.tsx`'s doc comment and `App.css`, each kept both): `npm run lint` (clean), `npm test` (87 files, 3072 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning). With `E2E_PORT=5318 CI=1`: `e2e/start.spec.ts`, `e2e/header.spec.ts`, `e2e/progress-page.spec.ts`, `e2e/landing.spec.ts`, `e2e/credits.spec.ts` (47/47); `e2e/app.spec.ts -g` the navigation, landing story, landing reduced-motion and Progress empty-state tests (4/4); `e2e/a11y.spec.ts -g` start, progress-empty, landing and credits (6/6). `npm run shots -- e2e/shots/routes.shots.ts -g start` wrote both steps at the four sizes. The full suite was not run here (other tickets run theirs at the same time).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
