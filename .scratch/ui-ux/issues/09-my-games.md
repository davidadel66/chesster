# 09: My Games: card-less, and the game dialog's chrome

Status: done (merged into master at 9773af5)

Blocked by: 01 (tokens, number roles, one segmented control, one overlay style), 04 (the short error text on the games error state; both touch `GamesPage.tsx`)

Size: L

E2E port: 5309 (`E2E_PORT=5309 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 16; Solution 2).
- Plan items 6.2 and 6.8, the per-screen rows "My Games" and "Overlays", the card-less rules (rule 5: the costliest habit is the page's one tinted band).
- The phone decision is replaced (owner's answer in `decisions.md`; plan 6.2): game-analysis `decisions.md:28` said "games as cards" on phones; now **hairline rows** replace them.
- **Match the prototype**: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/games-after.png` (its CSS: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/cardless.css`, "My Games" block; a prototype injected with `!important`: build it properly). Before: `.../cardless/shots/games.png`, `.../cards/shots/games.png` (24 boxes), `.../cards/shots/games-middlegame.png`, `.../cards/shots/games-out.png`; phones: `.../cardless/shots/games-mobile.png`, `games-mobile-top.png`, `games-mobile-mid.png`; the dialog: `.../cardless/shots/dialog.png`, `.../critic/shots/dialog-390.png`.
- `research.json` cards 0–8, cards 18, cardless 2, cardless 7. The plan notes: re-check on real data once Supabase is restored (not a blocker; the fake's fixtures are enough here).

## What to build

### The page (6.2)

- **Remove `.games-card`** (the rest of the shared rule `App.css:3467-3474`; ticket 08 removed `.progress-card`) from its users: `GamesPage.tsx:153` (the status row), `:174` (`StateBlock`), `GamesList.tsx:24`, `BookBody.tsx:88`, `:92`, `:98`, `:108`, `:130`, `StageViews.tsx:54`, `:77`, `:81`.
- **Status as a meta line**: the connected sites and their sync state (`games-status`, `GamesPage.tsx:152-157`) as one line of text ("Lichess DavidOnLichess synced just now · Chess.com davidcc synced just now") with Refresh at the right, a hairline under it.
- **The filters** (`GamesFilterBar.tsx`): in the one segmented style (ticket 01), on one row under a hairline; the opening select keeps its input border (rule 10: borders only on inputs).
- **The headline**: the KPI row (`.games-kpis-row`, `App.css:2800`) in the headline number role, labels above in the eyebrow style, the sentence in the serif face beside it (as the prototype).
- **The stage strip as tabs** (`StageStrip.tsx:26`; `.stage-strip`): no white rounded frame; each stage a tab topped by its stage-colour rule (`--seg`); the focused tab a light `--surface-2` tint; hairlines above and below the strip.
- **Book & after book** (`BookBody.tsx`): the opening list (`.book-opening`, `:43-62`) as rows with a 2px accent left rule on the chosen one (rule 8), no bordered buttons; the four numbers (`.book-tiles`, `:66`) as a row split by vertical hairlines, no tile boxes; **the costliest habit** (`book-habit`, `:130`) as the page's one tinted band (`--surface-2`, edge to edge of its column, no border, no radius) with its eyebrow, serif title, meta line, Show game (text/secondary) and Practise this line (the one filled button), and the played/best boards; the charts (`book-card` sections) on the page under a hairline each, titles in H3, no description lines under them.
- **Middlegame / Endgame** (`StageViews.tsx`): the four numbers (`.later-kpis`) as a hairline-split row; the blunders (`later-section`, `:54-74`) as hairline rows with their board pairs; the charts under hairlines.
- **The games list** (`GamesList.tsx`): no frame; a 1px `--text` ink rule over the table, `--border` hairlines between rows (they exist); "Show all N games" as a text button.
- **States** (`StateBlock`, `GamesPage.tsx:172-180`: signed out, loading, error, no site, empty): on the page, no box: a heading, at most one line, one button (rule 9). Signed out keeps "Connect Lichess or Chess.com to see your games here." and Sign in; its second line goes if it is a description (choose and record). The error state's line is the short text from ticket 04.
- **Phones (≤ 760px)**: the games list's rows become hairline rows (date · site, opening, result, accuracy on two lines; the stage bar under; no card per game) in place of the cards (`App.css:3320-3476`, the phone block); the strip stays a 2×2 grid of equal tabs with hairlines, not tiles; the numbers 2×2 with hairlines; no sideways scroll at 390.

### The game dialog's chrome (6.8)

`GameDialog` (`src/components/GameDialog.tsx`; CSS `App.css:3047-3200`):

- The one overlay style (ticket 01): `--radius-pop`, `--shadow-pop`, `--surface`, the one backdrop; full screen on a phone as today.
- The header's actions (`GameDialog.tsx:77-85`): the site link as a text link ("Lichess ↗" / "Chess.com ↗", `game-dialog-site`), not a bordered button; Close as a bare × icon button (`aria-label="Close"`, `game-dialog-close`), no border.
- The per-stage accuracies (`.game-dialog-acc`, `:88-97`) in the inline number role, split by hairlines; no inner boxes.

## Acceptance criteria

- [ ] Playwright (`e2e/games-book.spec.ts`, `e2e/games-stages.spec.ts`, `e2e/games.spec.ts` green; add layout checks): at 1440×900 signed in with the book fixtures, only the costliest habit has a background other than the page's; no section, tile, opening row, chart or list has a border (other than rules and hairlines and the select's input border) or a box-shadow.
- [ ] Playwright: the chosen opening row has a 2px accent left rule; the stage strip's tabs have a stage-colour top rule and no frame.
- [ ] Playwright at 390×844: the games list shows rows (no card backgrounds or borders per game); no sideways scroll; a row still opens the dialog.
- [ ] Playwright: the dialog's site link is a text link (no border), Close is an icon button named "Close" that closes it; ←/→ still step moves.
- [ ] Playwright: each state (signed out, loading, error, no site, empty) shows on the page without a box.
- [ ] `App.css` has no `.games-card` selector.
- [ ] Side by side with `games-after.png`: `npm run shots` AFTER at 1440×900 matches its layout; list differences in the As built.
- [ ] `npm run shots` BEFORE/AFTER for `#/games` (signed out; signed in with games) at all four sizes, and the dialog at 1440 and 390; `npm run lint && npm test && npm run build && E2E_PORT=5309 npm run e2e` green.

## Files likely touched

`src/components/GamesPage.tsx`, `src/components/GamesFilterBar.tsx`, `src/components/GamesAnalysis.tsx`, `src/components/StageStrip.tsx`, `src/components/BookBody.tsx`, `src/components/BookCharts.tsx`, `src/components/StageViews.tsx`, `src/components/GamesList.tsx`, `src/components/GameDialog.tsx`, `src/components/AnalysisProgress.tsx`, `src/App.css`, `e2e/games*.spec.ts`.

## As built

Branch `feat/ui-ux-09` (merged with `feat/ui-ux` after tickets 03, 07, 08 and 10). Shots (`/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/09/games.shots.ts` with its `shots.config.ts`, reduced motion; `games-out` and `games` are `e2e/screens.ts`'s screens, the same ones `npm run shots` takes, at its four sizes): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/09/before/`, AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/09/after/`. Both have `games-out` and `games` (book fixtures) and `games-middlegame` at 1440×900, 1366×650, 1100×800 and 390×844; the dialog at 1440 and 390 (`games-dialog`, `games-dialog-scrolled-390`); the states `games-loading`, `games-error`, `games-no-site`, `games-empty` at 1440 and 390. AFTER also has `games-slip-panel` (the King's Pawn Game's costliest slip and its one more hotspot) and `games-analysing-0` / `-10` (the skeleton and the progress bar).

### What the page is now

- **No `.games-card`** anywhere: the shared rule is gone (ticket 08 took `.progress-card`, so the merge deleted the whole rule) and none of its users carry the class (`GamesPage` status and `StateBlock`, `GamesList`, `BookBody`'s habit and four chart sections, `StageViews`' three sections). `src/styles.test.ts` pins it ("has no shared card rule for My Games").
- **The status** (`games-status`): one meta line, the sites joined by a muted "·" (CSS `li + li::before`, so the text the tests read is unchanged), Refresh at the right as a text button (`text-button games-refresh`, 13px; the notice sits to its left), 12px over a 1px `--border` hairline. On phones the sites stack (no dots) with Refresh beside them.
- **The filters**: unchanged markup and the one segmented control (ticket 01); one row at 1440 and 1366 between the status's hairline and their own, two rows at 1100 (they need about 1150px).
- **The headline**: the three numbers (`.games-kpis-row dd`) moved from the inline role to the headline role (serif 400, line-height 1) at `--fs-44` (28 on phones, as before), the eyebrow labels above, the W–D–L line in Inter tabular 13 muted, the insight in the serif face beside them.
- **The stage strip** (`.stage-strip`): no frame, radius, fill or shadow; a 1px `--border` hairline above and below; each tab square (`border-radius: 0`) and topped by its stage's colour: `.stage-seg-bar` is now a 4px rule flush with the tab's top edge and as wide as the tab (its padding cancelled), at 0.35 opacity, 0.6 under the pointer, 1 when focused; the focused stage's tabs are `--surface-2`. Phones keep the 2×2 grid of equal tabs between the strip's hairlines. The skeleton strip has the same shape (the rule drawn as an inset shadow at full colour).
- **Book & after book** (`BookBody`): the opening list (`.book-opening`) is rows, no border, fill or radius, a transparent 2px left rule that is `--accent` on the chosen one (`--border-strong` under the pointer), the name 500 and 600 when chosen; the column is 240px (was 260) and 32px from the body. The four numbers (`.book-tiles`) are a row split by 1px vertical hairlines. **The costliest habit** (`.book-habit`) is the page's one tinted band: `--surface-2`, no border or radius, 24/32 padding, as wide as its column (the numbers' width); Show game is a text button (its words aligned with the title above), Practise this line the page's one filled button. The charts and More hotspots (`.book-card`) sit on the page under a 1px `--border` hairline each, titles in the H3 role, no description lines. The hotspots are hairline rows (board, then the words, then Show game and Practise as text, Practise in the accent as a link).
- **Middlegame / Endgame** (`StageViews`): the four numbers a hairline-split row; each section under a hairline; the blunders hairline rows, the two boards (180px) first and the words and Show game (text) beside them; on phones the words, the boards stacked and Show game.
- **The games list** (`GamesList`): no frame, a 1px `--text` ink rule over the head, the `--border` hairlines between rows as before, rows square (the hover tint has no radius), "Show all N games" a text button. **Phones**: each game is a hairline row: date · site · speed with the result at the right, the opening with the accuracy at the right, the stage bar under them; no card, no frame.
- **States** (`StateBlock`): on the page with no box (a flex column, at most `--text-col` wide): the title in the serif face at 28 (was 24 in a card), at most one line (14, muted), one button 20px under the words. Signed out: the title and Sign in. Loading: the title. Error: the title, ticket 04's short line when there is one, Retry. No site: the title, "Your rated blitz, rapid and classical games in your openings show here.", Connect a site. Empty: the title, its line, the status line with Refresh beside it (no hairline under it there).
- **The game dialog** (`GameDialog`): the one overlay style it already had from ticket 01 (`--radius-pop`, `--shadow-pop`, `--surface`, the one backdrop; full screen on a phone). The site is a text link (`.game-dialog-site`: 14/500 accent, a `--hover` tint under the pointer), Close a bare × (`icon-button game-dialog-close`, `aria-label="Close"`), both at the top right. The per-stage accuracies (`.game-dialog-acc`, already Inter tabular) are split by vertical hairlines, 2×2 with a hairline cross on phones (four didn't fit one row at 390). The ←/→ step buttons are bare icons too.
- **New shared part**: `.icon-button` (a 32px hit area, no border or fill, muted, a `--hover` tint and `--text` under the pointer, `--border-soft` when disabled). `.text-button.text-link` gives a text button the accent for a link.
- **AnalysisProgress**: its Retry is a text button (was `btn-secondary pf-small`).

### Tests

- `e2e/cardless.ts` (new): `boxesIn(root, { exempt, fills })` walks every element under `root` and reports each box: a fill (unless it matches `fills`), a shadow, borders meeting at a corner, or a border thicker than 2px; a hairline above and one below is two rules, not a box. `GAMES_EXEMPT` names what may draw one on My Games: boards, the segmented control, the select, the charts' svg, keys and tooltip, the stage bars, the analysis bar.
- `e2e/games-book.spec.ts`: at 1440×900 with the book fixtures only the habit is tinted (`--surface-2`, no radius, as wide as its column) and nothing under `main` draws a box but the filled button and the focused tabs' tint, also with the King's Pawn Game picked (its hotspot row); one filled button, Practise this line. The chosen opening's 2px solid accent left rule (and it follows a pick); the strip's frame (none: no shadow, fill, radius or side borders, a 1px rule above and below) and each tab's rule (at its top, its full width, ≤ 4px, the stage token's colour), the focused tab's tint. The 390 test reads "a row of tabs".
- `e2e/games-stages.spec.ts`: the Middlegame view draws no box; the numbers' vertical hairlines; a hairline between blunders and over each section; a row's boards side by side with the words beside them.
- `e2e/games.spec.ts`: at 390 the list and its rows draw no box, a row's two lines and its bar, the turning point hidden, no sideways scroll, a row opens the full-screen dialog. The dialog's head, accuracies and step row draw no box; the site link reads "Chess.com ↗"; Close is found by role and name "Close", shows ×, and closes it (←/→ as before). Every state (signed out, no site, loading, error, empty) draws no box and has at most one line and one action. Signed out: the title and Sign in, no description line, never "once a day" (replaces the test that pinned the dropped line).

### Side by side with `games-after.png`

The layout matches: the status line over a hairline, the filters on one row over a hairline, the headline, the strip between hairlines, the openings with the accent rule, the hairline-split numbers, the tinted habit band with the boards, the charts under hairlines, the table under an ink rule. Differences:

1. The headline numbers are serif (the headline role, decisions #8 and this ticket), at 44; the prototype kept Inter 600 at 34.
2. The strip's colour marks are 4px rules flush with each tab's top, square; the prototype kept the 10px rounded bars inset in the tabs. The focused tabs are `--surface-2`; the prototype's were `--hover`.
3. Refresh, Show game and Show all are text buttons (rule 7); the prototype kept them bordered.
4. The opening column is 240px (the prototype's 260) and the unchosen names are 500.
5. The dialog's site and Close are text and a bare × (6.8); the prototype's dialog shot kept the bordered buttons.

### Two-way doors decided here

1. **The headline numbers in the serif face at 44**: the ticket names the headline role, which decisions #8 makes serif; 44 matches ticket 08's Progress figures.
2. **The stage rule's shape**: 4px, square, flush at the top; unfocused 0.35, 0.6 under the pointer.
3. **Every action but Practise this line is text**, including Refresh, the blunders' and hotspots' Show game, the hotspots' Practise (an accent text link), Show all and the analysis Retry: one filled button on the populated page.
4. **Signed out loses its second line** ("That needs an account: your games are synced to it whenever you visit."): it describes; the title and Sign in say what to do.
5. **No site's line is shortened** to "Your rated blitz, rapid and classical games in your openings show here." (the button says where to connect); **Empty keeps its line** (it says which games count) and shows the status line with Refresh beside it, not under a hairline.
6. **The state title is serif 28** (the H2 role's phone size; 24 before, inside a card).
7. **Phones hide the turning point** in the games list (the ticket lists date · site, opening, result, accuracy and the bar; the dialog shows the game's graded moves).
8. **Phone openings are a row of tabs with a 2px accent underline** (rule 8's other mark), still scrolling sideways inside their row.
9. **On phones the habit band reaches the screen's edges** (its column is the page).
10. **Phone numbers 2×2 with a hairline cross**: the book numbers, the later stages' numbers and the dialog's accuracies.
11. **Blunder rows put the boards first**, the words beside them (the words far right of the boards left a gap at 1440).
12. **The dialog's ←/→ are bare icons too** (not named in the ticket; the same chrome).
13. **The sites in the status line are joined by "·" in CSS**, so the status texts the sync tests read don't change; on phones they stack.

### Not done here (deferred)

- The raw sync failure texts on the status line ("The sync failed: {message}", "last sync failed: {last_error}"), deferred to 09 or 10 by ticket 04: not in this ticket's list and pinned by `synced.test.ts` and the sync e2e; a pass over sync errors should own them.
- Re-check on real data once Supabase is restored (the plan's note); the fake's fixtures were used here.

### Checks

From the worktree after the merge: `npm run lint` (clean), `npm test` (3035 passed, 3 skipped), `npm run build`; `E2E_PORT=5309 CI=1 npx playwright test e2e/games-book.spec.ts e2e/games-stages.spec.ts e2e/games-book-load.spec.ts e2e/games.spec.ts e2e/a11y.spec.ts e2e/header.spec.ts`: 107 of 108 in one run; the Endgame test of `games-stages` (a filter change under six workers) timed out once and passed alone and 3 of 3 with `--repeat-each=3` (load). Before the merge the same set plus `e2e/profile.spec.ts` passed (127). After merging ticket 10: lint, `npm test` (3035 passed, 3 skipped), the build, and `e2e/games-book.spec.ts e2e/games-stages.spec.ts e2e/games.spec.ts e2e/a11y.spec.ts e2e/profile.spec.ts` (119 passed).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
