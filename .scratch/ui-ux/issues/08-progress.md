# 08: Progress: the card-less template

Status: done (merged into master at 9773af5)

Blocked by: 01 (tokens, the number roles, the side marker)

Size: M

E2E port: 5308 (`E2E_PORT=5308 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 15; Solution 2).
- Plan item 6.1 (the template; approved by the owner, decisions "Owner's answers"), the plan's per-screen row "Progress (template)", the card-less rules 1–10.
- **Match the prototype the owner saw**: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/progress-after.png` (its CSS: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/cardless.css`, the first two blocks: a prototype injected with `!important` over the real app; build it properly, never copy it). Before: `.../cardless/shots/progress.png`, `.../cards/shots/progress.png`, `.../cards/shots/progress-empty.png`; phone: `.../cardless/shots/progress-mobile.png`.
- chrome-walk R1 (left-aligned 760 column, the right 40% empty), R2 (three bordered cards; dense stat line), R4 (Reset is a prominent bordered button). `research.json` cards 9–10, cardless 0–1, sweep 14, competitors 17.

## What to build

`ProgressPage` (`src/components/ProgressPage.tsx`) and its CSS (`App.css:2423-2452`, `:3455-3730`).

- **Remove the shared card rule for Progress**: `.progress-card, .games-card` (`App.css:3467-3474`). Progress's elements drop `progress-card` (`ProgressPage.tsx:165`, `:227`, `:252`); the rule keeps only `.games-card` until ticket 09 removes it.
- **A centred column**: the h1 and the dashboard centred at `--text-col` (760px) in the page (`.progress-body` is 1180 wide, `App.css:2425-2427`; `.progress-dashboard--one`, `:2448-2451`).
- **The summary band** (`.progress-summary`, `ProgressPage.tsx:74-77`): Today on the left (about two thirds), the moves due on the right (one third), a vertical 1px `--border` hairline between them, a 1px `--border` rule under the band, as in the prototype:
  - Today: "12 of 20" in the headline number role (serif, decisions #8; the prototype shows it at about 48px) with "reviews today" small beside it; "8-day streak" at the right in the success colour; the goal bar under it (accent fill on a light track); the extras as one line of small marks ("○ A punish drill  ○ A bot game"; `ProgressPage.tsx:185-200`); the full-day item shows only once the day is full ("Full day"): its "Goal, a punish and a game make a full day" line goes (minimal text); "Daily goal" with the one segmented control (10 · 20 · 30 · 50).
  - Due: "16" in the headline number role in the accent with "moves due" beside it; "across your openings" under it only when some are due; "You’re all caught up" when none (`DueTotal`, `ProgressPage.tsx:225-233`). No box (the prototype's band; ticket 16 later makes the due count open Review).
- **The openings under AS WHITE / AS BLACK**: the group title (`ProgressPage.tsx:86-89`) in the eyebrow style with the side marker (the king from ticket 01), then a 1px `--text` ink rule; each opening a row (`OpeningProgress`, `:243-301`) with 1px `--border` hairlines between rows, no card: the name in the serif face (about 26px in the prototype; use `--fs-28` or `--fs-24`), the due count beside it in the accent ("10 due"; muted "0 due" or hidden at 0, choose and record), Practise as a text link at the right (`progress-practice`, today `btn-secondary`); under them the 6px bar (Known dark, Learning light, the track lighter) with the stats at the right: "Ready 18", "Known 10 of 57" strong, "Learning 20" muted, Punish and Games as today. Keep every `data-testid`.
- **Reset** (`ProgressPage.tsx:97-106`): a quiet text button under a hairline at the end, not a bordered button (chrome-walk R4; the prototype still showed the bordered one: the plan's per-screen row wins). The confirm dialog keeps its surface (the one overlay style).
- **The empty state** (`ProgressPage.tsx:65-72`): on the page, no dashed box: a heading ("Practise any opening to start your streak.") and one button ("Browse openings"); the paragraph goes (card-less rule 9; competitors 17). Ticket 16 later changes where the button goes.
- **The storage notice** (`:56-61`): one muted line, no box.
- **Phones (≤ 640px)**: the band stacks (Today, then Due, the hairline horizontal); rows keep the name and due on one line, Practise under or beside them; no sideways scroll at 390.
- Delete the CSS the page no longer uses (the `progress-card` declarations, the dashed empty box, the two-column grid if ticket 01 left it).

## Acceptance criteria

- [ ] Playwright (`e2e/tally.spec.ts` / `e2e/progress-eras.spec.ts` / `e2e/app.spec.ts` Progress tests green; add layout checks in one of them): at 1440×900 with a seeded record with openings on both sides, the h1 and the summary band are centred (left and right margins equal within 2px) and at most 760px wide; no element in the page body has a border other than the rules and hairlines named above or a box-shadow (the confirm dialog excepted).
- [ ] Playwright: the group titles carry the king marker; each opening row has its name, due count, Practise link (an `<a>` not styled as a button), bar and stats; Reset is a text button and still opens the confirm dialog.
- [ ] Playwright: the empty state shows a heading and one button, no paragraph; the storage notice (storage blocked) is one line.
- [ ] Playwright at 390×844: no sideways scroll; the band stacks.
- [ ] `App.css` has no `.progress-card` selector.
- [ ] Side by side with `progress-after.png`: `npm run shots` AFTER at 1440×900 matches its layout (column, band, ink rules, rows); list any difference in the As built.
- [ ] `npm run shots` BEFORE/AFTER for `#/progress` (empty and seeded) at all four sizes; `npm run lint && npm test && npm run build && E2E_PORT=5308 npm run e2e` green.

## Files likely touched

`src/components/ProgressPage.tsx`, `src/App.css`, `e2e/tally.spec.ts`, `e2e/app.spec.ts` (Progress tests), `e2e/progress-eras.spec.ts`.

## As built

Branch `feat/ui-ux-08`. Before/after shots of `#/progress` (`npm run shots`: `progress` seeded with the Italian and the Queen's Gambit as White and the Sicilian as Black, and `progress-empty`, at 1440×900, 1366×650, 1100×800, 390×844): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/08/before/`, AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/08/after/`. AFTER also has four states at 1440 and 390 (`progress-caught-up-full-day-*`: nothing due, a muted "0 due", "You’re all caught up", a full day; `progress-reset-dialog-*`; `progress-storage-blocked-*`), shot by `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/08/scripts/progress-extra.shots.ts` (copied into `e2e/shots/` to run with `playwright.shots.config.ts`, then removed).

### What the page is now

- **One centred column** (`src/App.css`, the Progress block): `.simple-page-body.progress-body` is `--text-col` (760) wide and centred by the shared `.simple-page-body` (its gutters 32, 16 on phones). The title, the band, the groups and Reset are its direct children; the `.progress-dashboard` / `.progress-col` wrappers (a one-column grid) are gone from the markup and the CSS.
- **The summary band** (`.progress-summary`, test id `progress-summary`): a `2fr | 1fr` grid, 32px apart, 32px of padding over a 1px `--border` rule under it, then 48 to the openings. Today (`progress-today`) on the left: "12 of 20" in the headline number role (serif, `--fs-44`; decisions #8) with "reviews today" (14, muted) beside it and the streak at the right (success, 600); the goal bar (6px, accent fill, success once met) on `--progress-track`; the extras as one line of 13px marks ("○ A punish drill  ○ A bot game", "✓ 1 punish drill" when done); "Daily goal" with the one segmented control at the right. Due (`.progress-summary-due`, was `.progress-due-card`) past a 1px `--border` vertical hairline (`padding-left` 32): "8" in the same role, accent when some are due, "moves due" beside it, and under it "across your openings" or "You’re all caught up". No box.
- **"Full day"** is an item of the extras only once the day is full (`today-full`, success 600); the "Goal, a punish and a game make a full day" line is gone (minimal text). Its colour lost to the done marks' `--text` before (a specificity slip); now `.progress-extras li.progress-extra-full`.
- **The openings**: each group's title is the eyebrow (`.progress-group-title`, with ticket 01's `SideMark` king) 8px over the list, whose top is a 1px `--text` ink rule; each opening (`.progress-opening`) is a row with 16px above and below and a 1px `--border` hairline under it. Its head: the name in the serif face at `--fs-28`, the due count beside it (14; accent 600 when some are due, muted "0 due" at 0), Practise at the right as a text link (`.progress-practice`: 14/500 accent, no padding, frame or fill; it was `btn-secondary`). Under them the mastery: the bar (6px, Known `--success`, Learning `--success-border`, on `--progress-track`) with the Punish and Games bars 3px under it (gamification spec "sub-bars"; was 4px), and the counts at its right (13: "Ready N" and "Known x of y" in `--text` 600, Learning, Punish and Games muted). The counts' column is `minmax(max-content, 50%)`, so every row's bar is the same length (half the row) unless a row's counts need more. On phones (≤ 640px) the counts go over the bar, left-aligned.
- **Reset** (`.progress-reset`): a 1px `--border` hairline, then "Reset progress" as a quiet text button (`.progress-reset-button`: 13/500 muted, no frame; on hover `--hover` behind it and the danger colour), pulled 8px left so its text lines up with the column. The confirm dialog is unchanged (the one overlay style).
- **The empty state** (`progress-empty`): a `<section>` with an `<h2>` "Practise any opening to start your streak." (serif 28) and the one button, "Browse openings" (`btn-primary`, to `#/openings`); the paragraph and the dashed box are gone.
- **The storage notice** (`progress-storage-notice`): one muted 13px line under the title, no box: "Progress can’t be saved in this browser, so it lasts until you close this tab." (shortened from the version naming private windows and blocked site data, so it fits one line in the column).
- **Phones (≤ 640px)**: the band is one column, Due under Today with a 1px `--border` rule over it in place of the vertical one (24 of padding); at ≤ 760px the headline figures are 34, never bigger than the H1 (34 there). No sideways scroll at 390.
- **Dead CSS removed**: `.progress-card` (the shared card rule now holds only `.games-card` until ticket 09), `.progress-notice`'s box, `.progress-empty`'s dashed box and `.progress-empty-title`, `.progress-dashboard`, `.progress-col`, the duplicate `.progress-openings` rule, the old `max-width: 340px` on the counts.
- Every `data-testid` kept; `progress-summary` added.

### Side by side with `progress-after.png`

The layout matches: the centred column, the band with its vertical hairline and the rule under it, the ink rules under AS WHITE / AS BLACK, the hairline rows with the serif name, the accent due count, Practise at the right and the bar with its counts. Differences:

1. The side marker is ticket 01's king, not the prototype's square.
2. Reset is a text button (the plan's per-screen row), not the prototype's bordered button.
3. The headline figures are `--fs-44` (the prototype's injected 48 isn't on the type scale; 52 is the landing's only) and the names `--fs-28` (the prototype's 26 isn't on the scale).
4. The bars are half the row and the same length in every row; the prototype's ran to its (shorter) counts, so their length varied per row. The seeded record has punishes, so the counts include "Punish 0 of N" and the thin Punish bar shows under each bar (the prototype's record had none).
5. The bar tracks and the goal bar's track are `--progress-track` (the prototype kept `--surface-2`, which nearly vanishes on the page's `--bg` without the white card under it).
6. Two hairlines before Reset (the last row's and Reset's own), as in the prototype; the gap between them is the group's 48.

### Two-way doors decided here

1. **"0 due" stays, muted** (not hidden at 0): a row reads the same at every count, and the existing e2e (`expectLevelCard`, "progress page, filled") reads "0 due".
2. **Name at `--fs-28`** (the ticket allowed 28 or 24); it reads closest to the prototype's 26.
3. **Equal bars**: the counts take half the row (`minmax(max-content, 50%)`), not their own width, so the bars line up row to row like a table.
4. **The Punish and Games sub-bars stay** (gamification spec: "Ready with Known, Punish and Games sub-bars"), thinner (3px) so the main bar leads.
5. **Headline figures 34 at ≤ 760px**, so "12 of 20" is never bigger than the page title.
6. **Reset's hover** turns the text the danger colour on the `--hover` fill (Practice's foot buttons use the same fill); at rest it is muted.
7. **The empty heading is an `<h2>` at serif 28**, under the 44 title, with 24 to the button.
8. **The storage notice's text is shorter** so it is one line at desktop widths (it wraps on phones).
9. **The layout checks live in a new `e2e/progress-page.spec.ts`**, not in `tally.spec.ts` / `progress-eras.spec.ts` / `app.spec.ts` as the ticket suggested: those are about tallies, record eras and flows; `app.spec.ts` is edited by other tickets at the same time, so a new file avoids merge conflicts. It reuses `e2e/screens.ts`'s `progress` and `progress-empty` screens (the same seeds as `npm run shots`).

### Tests

- `src/styles.test.ts`: "has no card rule for Progress": no `.progress-card` selector in `App.css` (red before the rule was split).
- New `e2e/progress-page.spec.ts` (8 tests; all 8 failed on `feat/ui-ux` before this change, run in a throwaway worktree): at 1440×900 the h1, the band and the first group are at most 760 wide with equal margins (within 2px); every border and shadow in the page body (the dialog left out) is exactly the band's bottom hairline, Due's left hairline, the ink rule over each list, the hairline under each opening, Reset's hairline and the segmented control's pressed segment, and the band, Today, Due, the groups, rows and Reset have no fill; each group title carries its king and is uppercase, each row has its name, "N due" beside it, Practise as an `<a>` with no border, padding or fill at the row's right edge on the name's line, then the bar under the name and Ready / Known / Learning; Reset has no frame or fill, comes after the last opening and opens the dialog (Cancel focused); the empty state has one heading, no `<p>`, one link ("Browse openings"), no box and no lines; with storage blocked the notice is one muted line (shorter than twice its font size, `--muted`) with no box; the extras read "○A punish drill", "○A bot game" and no full-day line, then on a full day "✓1 punish drill", "✓2 games played", "Full day" in the success colour (red before the specificity fix); at 390×844 no sideways scroll, Due under Today starting at the same x with a top hairline and no left one, each row's name on one line with its due count beside it and Practise inside the width.
- Existing assertions unchanged: the Progress tests of `e2e/app.spec.ts`, `e2e/tally.spec.ts`, `e2e/progress-eras.spec.ts`, `e2e/side-mark.spec.ts`, `e2e/header.spec.ts`, `e2e/a11y.spec.ts` and the sign-in merge tests of `e2e/account.spec.ts` pass as they were.

### Checks (from the worktree)

`npm run lint` (clean), `npm test` (85 files, 3019 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning), after merging `feat/ui-ux` (tickets 02, 03, 05). With `E2E_PORT=5308 CI=1`: `e2e/progress-page.spec.ts` + `e2e/tally.spec.ts` + `e2e/progress-eras.spec.ts` + `e2e/side-mark.spec.ts` + `e2e/a11y.spec.ts` + `e2e/header.spec.ts` (51/51), the `#/progress` tests of `e2e/app.spec.ts` (`-g "progress (empty|survives|slip:|with storage|page, filled|reset|goal picker|streak|daily goal|in the gallery)"`, 10/10; before the merge all 16 `progress|goal|streak` tests, 16/16) and the four sign-in merge tests of `e2e/account.spec.ts` (4/4). The full `npm run e2e` was not run here (other tickets run theirs at the same time); it is left for the integration branch.

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
