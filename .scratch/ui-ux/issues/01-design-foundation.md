# 01: Design foundation

Status: done (merged into master at 2a03eaa)

Blocked by: none (goes first and alone: it rewrites values across `src/App.css`; decisions #1)

Size: L

E2E port: 5301 (`E2E_PORT=5301 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (Solution 1; Testing Decisions).
- Plan batch 5, items 5.1–5.7, and "The card-less system in full" → Tokens; with the verifier's corrections for 5.1, 5.2 and 5.3 (`plan.md`, last two sections).
- decisions #8 (number style), #9 (no asserted baselines yet; axe per route; `npm run shots`), #1 (order).
- chrome-walk R3 (the White side swatch reads as an unchecked checkbox).
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/scale.txt` (26 font sizes, 19 radii, counts), `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/audit.json`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/shots/*.png`, `research.json` items cards 19–28, sweep 17 (contrast), critic 14 and 16.

**Values change, layouts do not.** This ticket gives every later ticket its tokens and parts. It does not make any page card-less, move any section, or change what a page shows (tickets 02 and 05–11 do that per page). A page may look slightly different (sizes snap to the scale), never rearranged.

## What to build

### 5.1 Before shots, an axe check per route, and `npm run shots`

Do this first, before any CSS change, and take the BEFORE shots on the unchanged code.

- `npm run shots`: a capture run that writes every route below at 1440×900, 1366×650, 1100×800 and 390×844 into a git-ignored folder. Suggested shape: `playwright.shots.config.ts` (testDir `e2e/shots`, `testMatch: '*.shots.ts'`, the same `webServer`, `E2E_PORT` and fake Supabase env as `playwright.config.ts`), one `e2e/shots/routes.shots.ts`, and `testIgnore: ['**/shots/**']` in `playwright.config.ts` so `npm run e2e` never runs it. Output: `shots/<label>/<route>-<w>x<h>.png`, where `<label>` comes from `SHOTS_LABEL` (default: the current git short hash). Add `/shots/` to `.gitignore`. Use `reducedMotion: 'reduce'` (the app honours it: no replays, no reveals), wait for fonts (`document.fonts.ready`), mask the WebGL stage (`.g-canvas`) and the hero loop (`.hero-board`) so reruns compare.
- Routes and states (seed with `addInitScript` into `chess-tree:progress`, as `e2e/header.spec.ts` `storeProgress` does; accounts through `installFakeSupabase` / `presetSignedIn` from `e2e/fakes/account.ts`):
  - `#/` (the landing, scrolled to the bottom too so the lazy `StoryBelowFold` chunk renders: a second full-page shot),
  - `#/openings`, `#/openings/black`,
  - `#/learn/italian` (Explore), `#/learn/italian?mode=practice` (Practice, fresh record, and once at a line's end), `#/learn/sicilian?mode=practice` (as Black),
  - `#/progress` (empty, and with a seeded record that has openings on both sides),
  - `#/games` (signed out; signed in with games and analysis rows, reusing the fixtures `e2e/games-book.spec.ts` seeds),
  - `#/profile` (signed out; signed in with connections),
  - `#/learn/nope` (not found),
  - the bot game (Practice → a line's end → Play on, with the scripted engine `e2e/fakes/engine.ts` served the way `e2e/bots.spec.ts` does).
- Commit the script, then run `SHOTS_LABEL=before npm run shots` on the unchanged CSS and keep the folder for the As built. Run `SHOTS_LABEL=after` at the end.
- `e2e/a11y.spec.ts`: `@axe-core/playwright` (add as a devDependency; it is not on the not-allowed list) on the same routes and states at 1440×900, failing on any violation with impact `serious` or `critical`. Fix what it finds in this ticket. A rule may be excluded only for a third-party element (for example React Flow's internals), scoped with `exclude(selector)`, with a comment saying why, and listed in the As built.

### 5.2 Type scale and weights

- Tokens on `:root`: `--fs-11`, `--fs-12`, `--fs-13`, `--fs-14`, `--fs-16`, `--fs-20`, `--fs-24`, `--fs-28`, `--fs-34`, `--fs-44`, `--fs-64`, plus `--fs-52` and `--fs-68` (the landing only).
- Every `font-size` in `src/App.css` (223 declarations today) reads one of them, or `inherit` / an `em` value. Map: 12.5→12; 15→14 or 16; 17→16; 18 (5 uses)→16 or 20 by role; 22→20 or 24; 26→24 or 28; 30→28; 36→34; 40 and 48→44. The verifier's misses: the eval label's 10px (`.eval-text`, `App.css:600-607`, sized to fit the 24px bar) and the material chip's 9px (`.material-chip`, `App.css:963-972`) keep their sizes as two named tokens, `--fs-eval: 10px` and `--fs-chip: 9px`, used only there.
- Roles (shared classes or rules, used by later tickets): H1 44 serif (34 on phones), H2 34 serif (28 on phones), H3 16/600, eyebrow 11/600/0.08em uppercase, body 14, meta 13 muted, micro 12. Existing page titles and section heads move onto them (`cards` item 23 lists them: `App.css:2410-2416`, `:5616-5623`, `:2925-2953`, `:6270-6275`, `:5287-5307`, `:1383-1389`, `:2021-2028`, `:3606-3616`, `:4820-4825`).
- Weights 400/500/600 only. Add the base rule `strong, b, h3 { font-weight: 600 }`. The two 700s (`App.css:606`, `:971`) become 600. Instrument Serif stays 400 with `font-synthesis-weight: none` (`App.css:189`).

### 5.3 Number style (decisions #8)

- Two rules, one each: **headline numbers** in the serif face (as design-v2 and the prototype the owner saw: "12 of 20", "16 moves due"), at `--fs-34` (or `--fs-44` where a page's one headline sits); **numbers in rows, tables and inline stats** in Inter 600 with `font-variant-numeric: tabular-nums` (the body already sets tabular-nums, `App.css:130`). Define them as two classes (for example `.num-headline` and `.num`) or token sets, and apply them to the eleven big-number styles `cards` item 22 lists: `.games-kpis-row dd` (`App.css:2800`), `.stage-seg-value` (`:2909`), `.game-dialog-acc dd` (`:3114`), `.progress-tally-count, .progress-due-count` (`:3531`), `.practice-counter-value` (`:1598`; gone in ticket 11, leave it), `.g-value` (`:4916`), `.later-kpis dd` (`:5013`), `.book-tiles dd` (`:5277`), `.pf-stat-value` (`:6214`), `.pf-tile-count strong` (`:6385`). Decide per element which role it has (a page's one big figure is a headline; a figure in a row or tile is inline) and record the list in the As built.

### 5.4 Spacing, radius and shadow tokens

- Spacing `--space-1` … `--space-9` = 4, 8, 12, 16, 24, 32, 48, 64, 96. Every `gap`, `row-gap`, `column-gap`, `padding*` and `margin*` length in `App.css` reads one, except `0`, `auto`, 1–3px hairline offsets, percentages, `calc()` built from tokens, and the board-size formulas. Off-scale values snap to the nearest step (6→4 or 8, 10→8 or 12, 14→12 or 16, 18 and 20→16 or 24, 28→24 or 32, 40→32 or 48, 56→48 or 64, 72→64, 112 and 120→96), keeping "the gap between groups is at least twice the gap inside a group".
- Radius `--radius-board: 4px`, `--radius-control: 8px`, `--radius-pop: 12px`, `--radius-pill: 999px`, plus `--radius-mini: 3px` for mini boards. Every `border-radius` (124 today) reads one (or `50%` for circles, `0`).
- Shadows: `--shadow-board`, `--shadow-pop`, `--shadow-segment` (keep `--shadow-sm` only if a control still needs it). Retire `--shadow-md`, `--shadow-card`, `--shadow-node`, `--shadow-chip-sm`, `--shadow-branch`, `--shadow-root`, `--shadow-hot`, `--shadow-chip` (the "0 8px 24px" family, `App.css:58-74`): where the element floats (dialogs, popovers, the toast, a tooltip) it takes `--shadow-pop`; where it is a card a later ticket removes, it takes `--shadow-pop` for now (the page ticket deletes it). Every `box-shadow` reads a token or `none` (the inset hint ring in `PracticePanel.tsx:60` is a TS style, not CSS: leave it).

### 5.5 One chip, one segmented control, one overlay; the side marker

- **One chip**: radius pill, no border, a tinted fill (`--surface-2` neutral, `--success-bg` success), 12/600. Apply to the eleven kinds `cards` item 19 lists: `.streak-chip` (`App.css:3949`), `.side-chip` (`:710`), `.success-chip` (`:1227`), `.eval-chip`, `.main-line-badge` (`:655`), `.cue-new` (`:1889`), `.pf-since`, `.eyebrow-pill` (`:4053`), `.lt-pill` (`:4263`, `:4345`), `.node-toggle` (`:934`), `.toast` (`:3974`). Keep each class name (tests and later tickets read them); fold their shared declarations into one rule.
- **The side marker** (chrome-walk R3; plan per-screen "Header chips"): a small king of your colour in place of `.side-swatch` (the bordered square, `App.css:1033-1044`). One component, e.g. `src/components/SideMark.tsx`, rendering react-chessboard's cburnett `defaultPieces.wK()` / `defaultPieces.bK()` at about 14px, `aria-hidden`. Replace all five uses: `src/App.tsx:298` (the study header's `side-chip`; its text stays "as White" / "as Black", `e2e/app.spec.ts:3465-3476` and `:3573`, `:3646` must still pass), `src/components/MaterialRow.tsx:25`, `src/components/GamePanel.tsx:250` and `:266`, `src/components/ProgressPage.tsx:87`. Delete `.side-swatch`.
- **One segmented control**: the borderless `.games-segmented` (`App.css:2558-2581`). Fold `.button-group` (`App.css:674-706`) into it, keeping the class names used by `ModeToggle.tsx:10`, `PracticeHeader.tsx:8`, `ProgressPage.tsx:204`, `gallery/Gallery.tsx:130` and `GamesFilterBar.tsx`.
- **One overlay style**: `--radius-pop` + `--shadow-pop` + `--surface`, for `.progress-dialog` (`App.css:3912`), `.game-dialog` (`:3047`), the Profile confirm dialog, `.chapter-list` (`:1749`, the popover form below 1100px), `.pf-menu-list`, `.win-tip` (`:3200`) and `.toast`. One `::backdrop` (`--backdrop`).

### 5.6 One grid, one background, one board frame

- Tokens `--page-max: 1180px`, `--page-gutter: var(--space-6)` (16px on phones), `--text-col: 760px`. The page bodies that already set their own max width (`.simple-page-body`, `.progress-body` `App.css:2425`, the Games and Profile bodies) read them; nothing is re-laid out (Progress becomes centred at 760 in ticket 08).
- One page background, `--bg`, on every page; Practice's tint (`--surface-2`, `App.css:1623`) and Explore's tree canvas are the deliberate exceptions.
- One main-board frame: `--radius-board` + `--shadow-board` (`.board-wrapper`, `App.css:457-462`, and the landing's and gallery's boards); one mini-board radius (`--radius-mini`).

### 5.7 Contrast, aliases, dead CSS

- **One `:root` block**: fold the blocks at `App.css:5195-5205` (charts) and `:5576-5609` (Profile) into the first (`App.css:3-109`), keeping their comments.
- **Aliases**: duplicates point at one value (for example `--progress-track: var(--hover)`; `--eval-black` and `--text` stay separate tokens: ticket 22 needs them apart).
- **Contrast** (sweep 17, WCAG 2.2 non-text 3:1): `--border-strong` to about 3:1 on `--surface` (around `#8f877b`) where it carries meaning (the W/D/L draw segment, the dashed "+N" chip, the disabled arrow glyph); add a lighter decorative token if something used it only as decoration. Coordinates: raise their colour contrast (they are set in `src/components/StudyBoard.tsx:19-20`; ticket 12 moves them onto tokens, so only check they pass here).
- **Dead CSS**: delete the rules no component uses. The cards audit found about 125 lines: `App.css:3787-3910` ("Your games (gamification 02)": `.progress-games*`, `.games-hotspot*`), and the two-column `.progress-dashboard` grid (`App.css:2429-2445`) that `--one` always overrides. Check each selector with `grep -rn` over `src/` before deleting (`/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/dead.mjs` is the audit's script).

### A guard: the style test

`src/styles.test.ts` (Vitest, node; it reads `src/App.css` as text the way the data tests read JSON): exactly one `:root {` block outside `@media`/attribute overrides; outside `:root`, every `font-size` is `var(--fs-…)`, `inherit` or an `em`; every `font-weight` is 400, 500, 600 or `inherit`; every `border-radius` is `var(--radius-…)`, `50%` or `0`; every `box-shadow` is a `var(--shadow-…)` or `none` (an `inset … var(--…)` ring allowed); every spacing length is a `var(--space-…)` or one of the exceptions above. Keep the parser small (a regex over declarations is enough).

## Acceptance criteria

- [ ] BEFORE shots taken on the unchanged code with `npm run shots`; AFTER shots at the end; both folders named in the As built.
- [ ] `npm run shots` writes every listed route and state at 1440×900, 1366×650, 1100×800 and 390×844 into `shots/<label>/` (git-ignored); `npm run e2e` does not run it.
- [ ] `e2e/a11y.spec.ts` passes: no serious or critical axe violation on any listed route; any exclusion is third-party, commented and listed.
- [ ] Vitest `src/styles.test.ts` passes (one `:root`; type, weight, radius, shadow and spacing through tokens).
- [ ] The side marker is the king of your colour in the study header, the moves panel, the bot game and on Progress; `.side-swatch` is gone; the side chip still reads "as White" / "as Black".
- [ ] No page is rearranged: compare BEFORE and AFTER at 1440×900 and 390×844 route by route; differences are sizes and spacing snapping to the scale, chips and segmented controls in their one style, overlays in their one style.
- [ ] Practice at 1440×900 looks as it did (the template), apart from the side marker and the snapped values.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5301 npm run e2e` green.

## Files likely touched

`src/App.css`, `src/styles.test.ts` (new), `src/components/SideMark.tsx` (new), `src/App.tsx`, `src/components/MaterialRow.tsx`, `src/components/GamePanel.tsx`, `src/components/ProgressPage.tsx`, `playwright.config.ts`, `playwright.shots.config.ts` (new), `e2e/shots/routes.shots.ts` (new), `e2e/a11y.spec.ts` (new), `package.json` (`shots` script, `@axe-core/playwright`), `.gitignore`.

## As built

Branch `feat/ui-ux-01`. Values changed, layouts did not: no page is rearranged.

### Shots and axe (5.1)

- `npm run shots` = `playwright.shots.config.ts` (the suite's config, plus `testDir: 'e2e/shots'`, `testMatch: '*.shots.ts'`, `reducedMotion: 'reduce'`, a 3-minute timeout) running `e2e/shots/routes.shots.ts`: every screen at 1440×900, 1366×650, 1100×800 and 390×844 into `shots/<SHOTS_LABEL or git short hash>/<screen>-<w>x<h>.png` (git-ignored `/shots/`), after `document.fonts.ready`, with `.g-canvas` and `.hero-board` masked. `playwright.config.ts` ignores `**/shots/**`, so `npm run e2e` never runs it.
- The screens live in `e2e/screens.ts`, shared by the shots and the axe check: `landing`, `landing-full` (scrolled to the bottom so the lazy chunk renders, full page), `gallery-white`, `gallery-black`, `explore`, `practice` (fresh, `?seed=42`), `practice-end` (a line played to its end), `practice-black` (Sicilian), `progress-empty`, `progress` (seeded: Italian and Queen's Gambit as White, Sicilian as Black, a 3-day streak), `games-out`, `games` (signed in, the `games-book` fixtures with analysis rows), `profile-out`, `profile` (signed in, Lichess and Chess.com connected), `not-found` (`#/learn/nope`), `bot-game` (a line's end → Play on, the scripted engine).
- BEFORE: `shots/before/` in the worktree (64 images, on the unchanged code; copy in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/01/before/`). AFTER: `shots/after/` (copy in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/01/after/`).
- `e2e/a11y.spec.ts`: `@axe-core/playwright` (devDependency) on all 16 screens at 1440×900, failing on any serious or critical violation. **No exclusions.** What it found on the unchanged code, fixed here:
  - every board piece was an unnamed `role="button"` (react-chessboard's drag handle, `aria-command-name`): `StudyBoard` now renders the cburnett pieces with `role="img"` and a name ("White knight"), so every board in the app names its pieces;
  - the Hint ladder's rung text (`.hint-rung`, `--edge` on white, 2.9:1): now `--muted`;
  - the Profile sign-in board's segment labels (4.4:1 because `.pf-signin-visual` was faded to 0.92): the fade is gone;
  - My Games' eval dumbbell (`BookCharts`): an `svg role="img"` holding focusable rows (`nested-interactive`) and row labels that didn't contain their visible text (`label-content-name-mismatch`): the svg is a `role="group"`, each row's label starts with its visible text ("Queen's Gambit as White · 4 games: …"), and a space text node separates the two `<text>` lines so the visible name reads as words.

### Type (5.2)

- `--fs-11 12 13 14 16 20 24 28 34 44 64`, `--fs-52` / `--fs-68` (landing only), `--fs-eval: 10px` (`.eval-text`) and `--fs-chip: 9px` (`.material-chip`). All 223 sizes read a token, `inherit` or an `em`. `--fs-64` is defined but unused now (see the titles below).
- Mapping calls (by role): the brand 26→28; large buttons and the gallery's nav 15→16; `.panel-opening` 22→24; 12.5→12; `.practice-title` 36→34; Progress's tally and due count 30→34 (headline); `.hero-sub` 18→16 (20 broke the hero's line lengths); the landing story body 17→16; landing opening cards 26→24; the games insight sentence and dialog accuracy 22→24; `.stage-seg-value` 22→20 (24 overflowed the After-book tab at 1440); later-section and book-card h3 15→16; Profile `pf-rating strong` 18→20, `pf-stat-value` 30→28, `pf-section` 30→34, `pf-tile-count` 26→24, `pf-avatar` 40→44 (28 on phones), `pf-teaser-seg` 10→11.
- Roles in one section of `App.css` ("Type roles"): `.type-h1` (44 serif; 34 ≤ 760px) also on `.simple-page-body h1, .pf-title, .g-stats h1`; `.type-h2` (34 serif; 28 ≤ 760px) on `.games-stage-panel h2, .games-list-section h2, .pf-section`; `.type-h3` (16/600) on `.book-card h3, .later-section h3`; `.type-eyebrow` (11/600/0.08em uppercase) on `.micro-label, .eyebrow, .practice-rail h3, .progress-group-title, .games-kpis-row dt, .game-dialog-meta, .game-board-caption, .book-habit h3, .g-eco`; `.type-body` 14, `.type-meta` 13 muted, `.type-micro` 12. **The gallery title (`.g-stats h1`) and the Profile title (`.pf-title`) drop from 64 to the H1's 44** (both were page titles at 64; the H1 role is 44).
- Weights: 400/500/600 only; the two 700s are 600; base rule `strong, b, h3 { font-weight: 600 }`.

### Numbers (5.3, decisions #8)

Two rules beside the type roles: **headline** (`.num-headline`: serif 400, line-height 1) and **inline** (`.num`: Inter 600, `tabular-nums`). Per element:

| Element | Role | Size |
| --- | --- | --- |
| `.progress-tally-count` ("12 of 20"), `.progress-due-count` ("8 moves due") | headline | 34 |
| `.g-value` (gallery stat tiles) | headline (kept serif: design-v2's tiles) | 34 |
| `.practice-counter-value` | headline (ticket 11 removes it) | 28 |
| `.games-kpis-row dd` (My Games' accuracy, score, games) | inline (a row of three, not one figure) | 34 (28 ≤ 760px) |
| `.stage-seg-value` | inline | 20 |
| `.game-dialog-acc dd` | inline | 24 (20 on phones) |
| `.later-kpis dd` | inline | 28 (24 on phones) |
| `.book-tiles dd` | inline | 24 (20 on phones) |
| `.pf-stat-value` | inline | 28 (24 on phones) |
| `.pf-tile-count strong` | inline | 24 |
| `.goal-ring b` | inline | 16 |

### Spacing, radius, shadow (5.4)

- `--space-1 … --space-9` (4 … 96). 384 lengths snapped to the nearest step, ties rounded up (6→8, 10→12, 14→16, 20→24, 28→32, 40→48, 56→64), negatives as `calc(-1 * var(--space-n))`. Two ties rounded down on purpose: `.study`'s top padding and gap (28→24, 14→12) and the matching `--board-size` formula, so Explore's board doesn't shrink at 1366×650. Layout aliases on `:root` read the scale: `--board-gap`, `--study-pad-x`, `--drill-pad-x` (16 on phones). Practice's ≥ 1100px column gap is `--space-7` (40→48) and its board formula uses the same token.
- Radius: `--radius-mini 3` (mini boards and ≤ 3px), `--radius-board 4`, `--radius-control 8` (6–9px controls), `--radius-pop 12` (≥ 10px containers and overlays), `--radius-pill` (every chip; `inherit` on a pill child became pill). `.pf-mark`'s 22% is `--radius-control`.
- Shadows: `--shadow-board`, `--shadow-pop` (0 8px 24px / 0 2px 6px), `--shadow-segment`, `--shadow-sm` (kept: control hover lift), plus named rings and pulses (`--shadow-focus`, `--shadow-frame`, `--shadow-avatar`, `--shadow-pulse-live(-out)`, `--shadow-pulse-invite(-out)`). Retired md/card/node/chip-sm/branch/root/hot/chip (→ `--shadow-pop`) and `--shadow-cta` (→ `--shadow-sm`). Two 1px "rings" drawn with box-shadow (the white material chip, the selected book opening) are `outline: 1px solid` now.

### Parts (5.5)

- **One chip** (`.chip` plus the eleven class names, one rule): inline-flex, pill, no border, `--surface-2` fill, `--muted`, 12/600, line-height 16, nowrap; the success tone (`--success-bg` / `--success`) on `.chip[data-tone='success']`, `.streak-chip`, `.success-chip`, `.main-line-badge`, `.toast`. Kept per kind: `.cue-new` stays 11px uppercase on `--hover` (it tags a cue, not a status); `.pf-since` keeps the dark card's fill; `.node-toggle` is white (it sits on the tree canvas) with no dashed border; `.lt-pill` is white with `--text` on the landing tree's tinted showcase; **`.toast` is a pill on `--surface` with `--shadow-pop`** (it floats).
- **Side marker**: `src/components/SideMark.tsx`, the cburnett king of your colour at 14px, `aria-hidden`, in the study header's side chip, both material rows, Progress's group titles and both of the bot game's player rows. `.side-swatch` is gone. `e2e/side-mark.spec.ts` covers all five.
- **One segmented control**: `.button-group, .games-segmented` share one rule (the borderless one: 3px inset on `--surface-2`, pressed = `--surface` + `--shadow-segment` + 600); `.button-group--mode`'s own rule is gone (the class stays on `ModeToggle`).
- **One overlay**: `.overlay, .progress-dialog, .game-dialog, .chapter-list, .pf-menu-list, .win-tip` read one rule (no border, `--radius-pop`, `--surface`, `--shadow-pop`); one `dialog::backdrop` (`--backdrop`). The toast takes the shadow through the chip rule.

### Grid, background, frame (5.6)

- `--page-max: 1180px`, `--page-gutter: var(--space-6)` (`--space-4` ≤ 760px), `--text-col: 760px`. Progress and Games bodies cap at `--page-max`; `.simple-page-body` and the Profile states size by the gutter token (their 560 / 880 / 1080 maxima stay: tickets 08 and 10 change them); the phone width overrides that repeated the gutter are gone. Progress's dashboard is one column capped at `--text-col` (its look is unchanged; ticket 08 centres it).
- Backgrounds: `--bg` everywhere except Practice's tint and Explore's canvas; the bot game keeps Practice's tint (ticket 11).
- Board frame: `.board-wrapper` (Explore, Practice, the bot game, the landing's engine board) is `--radius-board` + `--shadow-board`; the gallery's 2D fallback board too; mini boards `--radius-mini`.

### Contrast, aliases, dead CSS (5.7)

- One `:root` block (the chart and Profile blocks folded in, comments kept); the ≤ 760px `:root` override holds only the phone gutter and Practice padding.
- Aliases: `--progress-track: var(--hover)`, `--chart-better: var(--stage-book)`, `--day-off: var(--card-ink-line)`. `--eval-black` and `--text` stay apart.
- `--border-strong: #8f877b` (3.5:1 on `--surface`) where an edge means something: the W/D/L draw, the end-of-line dashed box, the gallery's disabled arrow, the session's state marks, inputs. New `--border-soft: #b5ada2` (the old value) where it is decoration: chart midlines (`.win-mid`, `.later-base`), the quiet Delete-account underline, the empty-progress dashed box, Practice's disabled foot text.
- Board coordinates: react-chessboard drew each in the other square's colour (2.3:1). `StudyBoard` sets `lightSquareNotationStyle` / `darkSquareNotationStyle` to two tokens, `--coord-on-light: #5c3f26` (7:1) and `--coord-on-dark: #2b1b0e` (5.3:1). Ticket 12 can move them.
- Dead CSS removed (each checked with `grep -rn` over `src/`): the "Your games (gamification 02)" block (`.progress-games*`, `.games-hotspot*`, `.simple-page-body .games-unpractised`, `.simple-page-body .progress-games-intro/-status`, 125 lines) and `.progress-dashboard--one` (the two-column grid it always overrode is now the one rule). The `progress-games-accuracy` test id in `ProgressPage` is a different element and stays.

### The guard

`src/styles.test.ts` (Vitest, a small brace walker over `src/App.css`): exactly one top-level `:root`; outside `:root` and `@font-face`, every `font-size` is a `--fs-` token, `inherit` or `em`; every `font-weight` 400/500/600/inherit; every `border-radius` part a `--radius-` token, `50%` or `0`; every `box-shadow` layer a `--shadow-` token, `none` or an inset ring of a colour token; every gap/padding/margin part a `--space-` token, an alias whose `:root` value is one, `0`/`auto`/`inherit`, a percentage, a 1–3px hairline, or a `calc`/`min`/`max`/`clamp` of those and viewport units.

### Deviations and notes

- Landing and gallery at 390×844 were broken before this ticket (the hero text and the gallery stats squeezed beside a fixed stage) and still are; their tickets (06, 07) own the phone layouts.
- The axe check runs at 1440×900 only (the ticket's wording); the shots cover the other sizes.
- `--fs-64` is unused after the two titles moved to the H1; kept as the scale's top step for the landing and later tickets.
- Checks run from the worktree: `npm run lint`, `npm test`, `npm run build`, and with `E2E_PORT=5301 CI=1`: `e2e/a11y.spec.ts`, `e2e/side-mark.spec.ts`, `e2e/header.spec.ts`, `e2e/app.spec.ts` (99 passed), and chapters, gallery, games-book, games-stages, games, bots, profile, tally, progress-eras (138 of 139 in one run; gallery B3, the Black CTA's Back, timed out on the first, cold run of the lazy gallery chunk and passed 14 of 14 when run again alone).

### After the review (branch `fix/ui-ux-explore`)

- Explore's moves panel (and its loading twin) lost its `--surface` fill (spec-2), so "`--bg` everywhere except Practice's tint and Explore's canvas" now holds.
- The guard grew: a colour literal now also means `hwb`/`lab`/`lch`/`oklab`/`oklch`/`color-mix`/`color()` and a named colour in a value (outside `var()` and quotes); and every token the light `:root` defines must be read somewhere in `App.css` or `src/` (a name built in code, `var(--mark-${colour})`, counts for each token it can make), except `--fs-64`, kept for new text. It still doesn't check the one chip, one segmented control or one overlay: those are one shared rule each, by review.

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
