# 19: Phone Practice

Status: done (merged into master at 9773af5)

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

Branch `feat/ui-ux-19` (from `feat/ui-ux` at c1349ff). ADR: `docs/adr/0017-the-phone-practice-header.md`.

**What exists, where**

- `usePhone()` in `src/components/useWide.ts`: `(max-width: 760px)`, the media query the app's phone CSS already uses.
- `SiteHeader` (`src/components/SiteHeader.tsx`) takes `compact`: one row of its own classes (`.app-header--compact`, `.compact-centre`, `.compact-end`), so neither the ≤720 wrap nor the 721–1099 two-row rules reach it. It renders the brand, a hairline, the children (the h1) and `end`; no nav links and no account chip. `App` chooses it when `usePhone() && (mode === 'practice' || game !== null)`, drops the streak chip and the side chip then, and puts `app--compact` on the root (the shell is `100svh` tall).
- `ModeToggle` takes `icons`: the same two buttons (`mode-explore` / `mode-practice`, `aria-pressed`), each a 44×44 target named by `aria-label` (and `title`) with an inline SVG: Explore a small tree (a root and two children), Practice a target. The pressed one has a `--surface-2` tile behind its icon.
- `SessionSheet.tsx` (new): `SheetName`, the line's name as a button (`aria-haspopup="dialog"`, `aria-expanded`, `aria-controls`, a chevron that turns over when open), and `SessionSheet`, a modal `<dialog>` (`showModal()` on mount, the one overlay style from ticket 01, from the bottom, `max-height: 80svh`, its own scroll, the bottom safe area in its padding; it slides up unless motion is reduced). Escape (native), a tap on the backdrop, or a pick closes it; focus goes back to the name.
- `PracticeHeader` takes `sheet`: on a phone its name is the `SheetName`; with no line to name (a stop) the head shows a button labelled with the chapter (else "Lines"; in Punish "Punish"), so the sheet is always one tap away. `PlanDots` stays under it.
- `PracticePanel`: on a phone the chapter picker and the Lines / Punish toggle leave the head and are in the sheet: `KindToggle` (full-width, 44px), then (in Lines) `ChapterList`. While the sheet is open the reply and the next line wait, as for an open note.
- `ChapterList` (exported from `ChapterPicker.tsx`): the picker's list, now its own component; the popover and the sheet both render it.
- Masters (`GuessPanel`), which this ticket predates: the players' names are the sheet's button; the sheet holds the toggle and the game list (`GameList`), and a pick closes it.
- The bottom bar: on a phone `.practice-foot-actions` is `position: fixed` to the bottom (a white bar with a hairline over it, buttons right-aligned, each at least 44×44, `env(safe-area-inset-bottom)` under them); the foot's left slot stays under the board. The bot game's Resign / Play this on Lichess / Leave game (and Back) use the same bar. Below 381px the buttons are closer so the bot game's three keep one row.
- Sizing (`App.css`, phone block): `--drill-board-size` is `min(680px, 100svh − the short header − --drill-chrome-h, 100vw − the gutters)`, where `--drill-chrome-h` holds the head (`--phone-head-h`: a 44px name, a gap, the dots), the gaps, a three-line foot (60px) and the bar (`--phone-bar-h`: 44px + its padding + the hairline) and the safe area. The shell's bottom padding clears the bar.
- `index.html`: `viewport-fit=cover`; `body` is padded by `env(safe-area-inset-left/right)` (so a phone held sideways keeps every page off the notch).
- The loading shell (`StudyShell` in `LoadingShell.tsx`): Practice on a phone draws the short header (an inert icon toggle and the gear's place) and holds the board where it lands (same x, y, width, header height: `e2e/loading.spec.ts`).
- Touch: the ↵ beside Next is hidden on coarse pointers; with no hover, a bar button tints only while pressed (no sticky hover).
- The toast sits under the short header (`body:has(.app--compact) .toast-region`).
- The opening switcher (ticket 17, merged in with `feat/ui-ux`) is the name in the short header: a 44px-tall target, its pill inside it, its menu under the header from gutter to gutter (anchored to the sticky header, `.app-header--compact .opening-menu`), its name cut with an ellipsis.
- `GamePanel`'s move strip (`.game-strip`) is a focusable group named "Moves": at phone width it scrolls sideways, and axe asked for it to be reachable by keyboard (it was so before this ticket too).

**Tests**

- `e2e/phone-practice.spec.ts` (new; 390×844 with `hasTouch`): the one-row header and its 44px targets, no links / streak / account / side chip, the icon toggle's names, Explore keeps the full header; the sheet (open, Escape with focus back, tap outside, Punish, a chapter pick); the caught-up stop's fallback name; the bar (fixed, 44px, the meta, Hint / Skip, then Review / Play on / Next), the board between the header and the bar; 390×664 and 360×740 with a slip; 740×800 with the longest name and a streak (one row, the name cut with an ellipsis at 360); 768×1024 unchanged; the bot game (short header, bar, licence above the bar, Leave keeps the short header); axe at your move, the sheet open, a line's end and the bot game.
- Updated for the sheet at 390: `app.spec` ("practice at 390 × 844"), `chapters.spec` (the 390 chapters test), `masters.spec` (the old 390 picker test runs at 1000×800, a new phone test goes through the sheet), `settings.spec` (the 390 header test knows the short header), `header.spec` (the middle widths skip Practice at 740: the phone spec checks it), `loading.spec` (the 390 shell), `e2e/screens.ts` (`openMasters` taps the name first on a phone).

**Two-way doors (and why)**

- **The width: ≤ 760px, not < 760px.** The ticket says "under 760px" and "≥ 760px unchanged"; the app's phone CSS (the foot, the cue's wrap, the header's wrap) is all `(max-width: 760px)`, so 760 exactly is a phone everywhere else. One number in `useWide.ts` and the CSS blocks.
- **The chapters in the sheet are a plain list** (`ChapterList`), not the picker's toggle-and-popover: two taps to a chapter, no popover inside a modal.
- **The fallback name** at a stop ("Two Knights Defense", "Lines", "Punish"): so the sheet is never out of reach when no line is named.
- **The sheet holds the reply and the next line**, like an open note: what you were about to answer doesn't move under the sheet.
- **Masters uses the sheet too** (the ticket predates Masters): its head had the same toggle and picker rows.
- **The icons**: a three-node tree for Explore, a target for Practice. Drawn inline, 20×20 at 1.5px.
- **A hairline between the brand and the name**, so the two serif words read as two things.
- **No side mark in the short header** ("as White" / the piece): the board faces you and the name says the opening; the full header elsewhere keeps it.
- **The bar is white with a hairline, buttons right-aligned** (as the foot's were), not a tinted or floating bar.
- **The streak and account chip are absent** in the short header (the ticket's call), reachable from every other page.
- **The toast under the short header** rather than at the bottom (ui-ux 1.7 keeps it clear of Practice's foot, which is now the bar).
- **The chrome reserve** (`--drill-chrome-h`: a three-line foot, 60px): a fourth line (a long note) scrolls the page under the bar rather than shrinking the board.

**Shots and checks**

- Before/after shots: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/19/before/` and `after/` (start, your move, a slip, the end, the sheet, Black, Masters, the bot game and its end, Explore at 390×844, 390×664, 360×740, 768×1024, 1440×900); `npm run shots -- -g "practice|bot"` in `shots/ui-ux-19-after/`.
- After merging `feat/ui-ux` (tickets 17, 21, 22): `npm run lint` clean; `npm test` 3293 passed (101 files); `npm run build` built (PWA); Playwright on port 5319: phone-practice, keys, dark, header, settings, chapters, masters, loading, bots, a11y, side-mark, practice-result, sound, board (189 passed), and app.spec's Practice tests (`-g "390|toast|Practice|practice"`, 47 passed). The full suite was not run (the workflow runs touched specs only).

**After the review** (branch `fix/ui-ux-explore`, finding standards-1): the short header keeps `.app-header` (the sticky bar, its border and surface), so the ≤ 720px wrap (`align-content: flex-start`, its row gap) and the 721–1099px rows (`grid-auto-rows: 52px`) reached it: its row sat 5.5px high at 390 and 1.5px high at 740. `.app-header--compact` now sets them back (`grid-auto-rows: auto; align-content: normal; gap: 0 …`), so the row fills the bar and every control is centred in it at every phone width; `phone-practice.spec`'s one-row check also checks the centre (±1px).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
