# 09: My Games: card-less, and the game dialog's chrome

Status: ready-for-agent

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

(to fill in)
