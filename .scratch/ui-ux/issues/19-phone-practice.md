# 19: Phone Practice

Status: ready-for-agent

Blocked by: 02 (Practice's foot and result), 03 (the header's media queries), 11 (the bot game on the same shell), 14 (the gear in the study header)

Size: L

E2E port: 5319 (`E2E_PORT=5319 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 30; Solution 5).
- Plan item 7.1 (an owner call, approved: "the phone Practice header", `decisions.md` Owner's answers; it breaks CLAUDE.md's one-header rule for phone Practice only).
- ADR to write: `docs/adr/0017-the-phone-practice-header.md` (under 760px Practice has its own short header; why; what moved where; the one-header rule holds everywhere else).
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/competitors/shots/app-practice-mob.png`, `lichess-puzzle-mobile.png`, `lichess-analysis-mobile.png`; `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/practice-s-0-start.png`, `practice-s-a-yourmove.png`, `practice-s-g-end.png`; `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/verify/b-390-__learn_italian_mode_practice.png` (the account chip on the third row); `research.json` competitors 3.

## What to build

Practice under 760px today: `SiteHeader` wraps to two or three rows (brand and links, the h1 and side chip, the streak, mode toggle, account chip and gear); `PracticeHeader` adds rows for the chapter picker, `PlanDots` and the Lines/Punish toggle (`PracticePanel.tsx:493-502`; `App.css:2236-2311`); the board is `100vw − 32px`, sized by `100vh` (`--drill-board-size`, `App.css:107`); the foot's text buttons sit under the board.

Under 760px, in Practice (and the bot game on the same shell):

- **A short header** (one row): the brand (links home), the opening's name (the switcher from ticket 17 if merged; ellipsis when long), and an icon-only Explore/Practice toggle (two icons with `aria-label`s, `aria-pressed`), plus the gear (ticket 14) at the end. The three nav links, the streak chip and the account chip are not shown here (the brand and Explore lead out). Implement as a `compact` variant of `SiteHeader` chosen by App under 760px in Practice (a media-query hook, as `useWide` in `PracticePanel.tsx:127-136`), so the other pages and Explore keep the one header (`e2e/header.spec.ts`'s 390 geometry test uses Explore: it must still pass).
- **The line name opens the session controls**: `PracticeHeader`'s name (`PracticeHeader.tsx:38-57`) becomes a button; it opens a sheet (the one overlay style, from the bottom) with the chapter picker (`ChapterPicker`) and the Lines/Punish toggle (`KindToggle`). `PlanDots` stays under the name.
- **A bottom action bar**: the foot's actions (Why, Hint, Skip; Review, Play on, Next; a stop's action; the bot game's Resign / Lichess / Leave) pinned to the bottom of the viewport, padded with `env(safe-area-inset-bottom)`; the foot's left slot (cue, slip, note, result) stays under the board, above the bar. Add `viewport-fit=cover` to `index.html`'s viewport meta (`index.html:6`).
- **Sizing**: `100svh` in place of `100vh` for the board size and the shell under 760px (the address bar), with the header and the bottom bar's heights subtracted; the board is as wide as the screen allows.
- **Targets**: every control at least 44×44px (the bar's buttons, the icon toggle, the gear, the name button).
- Desktop and tablet (≥ 760px) are unchanged.

## Acceptance criteria

- [ ] Playwright (390×844, `hasTouch`): Practice's header is one row (brand, opening name, the icon toggle, the gear); no nav links or account chip in it; Explore at 390 still has the full one header (`e2e/header.spec.ts` green).
- [ ] Playwright (390×844): tapping the line name opens the sheet with the chapter picker and Lines/Punish; picking Punish switches; Escape or a tap outside closes it.
- [ ] Playwright (390×844): Hint and Skip sit in a bar fixed to the bottom; after a line, Review, Play on and Next are there; each is at least 44px tall; the board is fully visible between the header and the bar without scrolling; no sideways scroll.
- [ ] Playwright (390×664, a shorter phone): the board shrinks so the cue and the bar still fit.
- [ ] Playwright (360×740 and 768×1024): no overlap; at 768 the desktop layout without side panels.
- [ ] The bot game at 390 uses the same short header and bottom bar.
- [ ] axe passes on phone Practice.
- [ ] `docs/adr/0017-the-phone-practice-header.md` written.
- [ ] `npm run shots` BEFORE/AFTER for Practice at 390×844 (start, your move, a slip, the end, the sheet open); `npm run lint && npm test && npm run build && E2E_PORT=5319 npm run e2e` green.

## Files likely touched

`src/components/SiteHeader.tsx`, `src/App.tsx`, `src/components/PracticePanel.tsx`, `src/components/PracticeHeader.tsx`, `src/components/PracticeFoot.tsx`, `src/components/GamePanel.tsx`, `src/components/ModeToggle.tsx`, `src/App.css`, `index.html`, `e2e/phone-practice.spec.ts` (new), `e2e/header.spec.ts`, `docs/adr/0017-the-phone-practice-header.md` (new).

## As built

(to fill in)
