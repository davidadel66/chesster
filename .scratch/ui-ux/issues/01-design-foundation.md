# 01: Design foundation

Status: ready-for-agent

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

(to fill in: the BEFORE/AFTER shot folders, the number roles per element, axe exclusions, dead selectors removed, deviations)
