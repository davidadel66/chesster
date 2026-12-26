# 22: Dark theme that follows the system

Status: done (merged into master at 9773af5)

Blocked by: 05, 06, 07, 08, 09, 10 (every page's card-less pass, so dark is checked once on the final surfaces), 12 (the board presets and the board reading tokens)

Size: M

E2E port: 5322 (`E2E_PORT=5322 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 33; Solution 5).
- Plan item 8.9 ("dark theme that follows the system; low, M; you prefer light"), approved by the owner (`decisions.md` Owner's answers), and **decisions #13**: it follows `prefers-color-scheme`; no in-app toggle; light stays the default look.
- `research.json` cardless 11 (the measured override): a ~30-token override turned the landing, Explore, Practice and Progress dark with no other change; what broke is every place where `--text` doubles as **the black side** (the "As Black" marker and the Black material marker vanish dark-on-dark; the eval bar's black half merges into the page), the bright wood board glares, and hard-coded colours remain in the 3D gallery (`src/gallery/stage/colors.ts`) and the reply arrows (`src/components/replyOptions.ts:50-51`). Apple's HIG: no app-specific appearance setting; at least 4.5:1 contrast (7:1 for small text).
- The prototype's token set: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/dark.css` (12 lines; a starting point, not a spec). Its shots: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/explore-dark.png`, `progress-dark.png`, `practice-new-dark.png`, `landing-dark.png`.
- ADR to write: `docs/adr/0018-dark-theme-follows-the-system.md` (no toggle; the black-side split; the dark board; the stage's second palette).

## What to build

1. **Split the black side from the ink first** (a light-theme no-op): new tokens `--piece-white` and `--piece-black` (and their edges if needed) for everything that means a side, not text: the side marker (ticket 01's king), the material row markers, the material chip on mini boards (`App.css:963-985`, `.material-chip[data-side='black']`), the eval bar's halves and labels (`--eval-black` and its users, `App.css:575-630`), the W/D/L bar's black part (`.g-wdl-black`, `:4889`), and any chart that draws Black. In light they equal today's values; grep `var(--text)` (64 uses) and `var(--eval-black)` for side meanings.
2. **One `@media (prefers-color-scheme: dark)` block** right after `:root` (and the second `:root` blocks, if ticket 01 left any) overriding the colour tokens only: page, surfaces, borders, text, muted, accent, success/danger and their tints, the overlays and backdrop, the skeleton, the chart and stage tokens, the Profile tokens, the grade colours, the shadows (none or deeper), and `color-scheme: dark`. `--piece-black` stays dark and gets a light edge so it reads on the dark page.
3. **A dark board**: in dark mode the default board preset is a darker wood (squares, last-move tint and coordinates); the other presets (ticket 12) get dark variants or stay as they are if they read well (check each).
4. **The reply arrows**: `replyOptions.ts:50-51` hard-codes the ink and accent as RGB strings because react-chessboard draws arrows with SVG attributes; read them from the computed tokens (`getComputedStyle(document.documentElement)`) when the options are built, with today's values as fallbacks, so dark mode gets light arrows.
5. **The gallery stage**: a second palette in `src/gallery/stage/colors.ts` (the one exception file) for dark mode, chosen when a stage starts (`matchMedia('(prefers-color-scheme: dark)')`): the background, floor, card face and text, piece materials as needed.
6. **Things that must stay as they are**: Google's sign-in button follows Google's own dark variant rules or stays light (check `GoogleButton`'s branding notes); the player card on Profile is already dark: keep it distinct (a slightly different surface or a border).
7. **Check every screen** (landing, both galleries, Explore, Practice, the bot game, Progress, My Games and its dialog, Profile signed out and in, Credits, the first run) for contrast with axe under dark, and by eye in `npm run shots` with a dark run (add `SHOTS_SCHEME=dark` to ticket 01's script, or a second project).
8. **Theme colour**: `<meta name="theme-color">` gets a dark variant (`media="(prefers-color-scheme: dark)"`) if ticket 21 added the light one.

## Acceptance criteria

- [ ] Playwright (`e2e/dark.spec.ts`, `test.use({ colorScheme: 'dark' })`): on each main route the page background is the dark token; axe (serious and critical) passes; the "as Black" side marker and the Black material marker have at least 3:1 contrast against the page (compute from the computed colours); the eval bar's black half differs from the page background.
- [ ] Playwright: in dark mode the Practice board's squares are the dark preset's; the reply arrows in Explore are not the light theme's ink.
- [ ] Playwright: with `colorScheme: 'light'` every computed colour checked in ticket 01's tests is unchanged (light is untouched).
- [ ] The style test (`src/styles.test.ts`, ticket 01) allows colour literals in the dark override block and nowhere else outside `:root`.
- [ ] `npm run shots` in dark at all four sizes for every route; any screen with a contrast or glare problem is fixed or listed in the As built.
- [ ] `docs/adr/0018-dark-theme-follows-the-system.md` written.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5322 npm run e2e` green.

## Files likely touched

`src/App.css`, `src/components/replyOptions.ts`, `src/gallery/stage/colors.ts`, `src/gallery/stage/Stage.ts`, `src/gallery/stage/cards.ts`, `src/components/SideMark.tsx`, `src/components/MaterialRow.tsx`, `src/components/EvalBar.tsx`, `src/styles.test.ts`, `e2e/shots/*`, `e2e/dark.spec.ts` (new), `index.html`, `docs/adr/0018-dark-theme-follows-the-system.md` (new).

## As built

Branch `feat/ui-ux-22`. ADR: `docs/adr/0018-dark-theme-follows-the-system.md`. Light is untouched: every light token keeps its value, and the new ones are aliases or transparent in light.

### The sides split from the ink (1)

- `--eval-white` / `--eval-black` are renamed `--piece-white` / `--piece-black` (no alias kept; `styles.test.ts` fails on the old names). Their users: the eval bar's halves and labels, the mini boards' material chips, the gallery's W/D/L bar. Nothing else meant a side: the 74 `var(--text)` uses are all ink or rules (the section rules, the chart labels, the dumbbell's ring).
- `--piece-black-outline` (`none` in light) and `--piece-black-edge` (its colour; transparent in light): Black's pictures on the page, i.e. the side mark's black king (`.side-mark[data-side='black']`) and the Black pieces White has taken in a material row (`.material-icon[data-side='black']`, `MaterialRow` now sets `data-side` on each icon), take `filter: var(--piece-black-outline)`, in dark a 1px edge drawn as four unblurred `drop-shadow`s. The outline is a token, `none` in light, because even a transparent drop shadow changed the light rendering of the black king by a few pixels (the light before/after diff caught it). A blurred halo was tried first; at 3× (`built/22/halo/`) it read as a glow, the 1px edge as an outlined piece.
- `--segment-on` (new, `var(--surface)` in light): the pressed segment of the one segmented control. In light the pressed segment is white above a tinted track; with dark's surfaces it would have been darker than its track, so dark makes it a step lighter (`#3a352f`).

### The dark block (2)

- One `@media (prefers-color-scheme: dark)` right after the board presets, before every other media query: a `:root` of colour tokens only (with `color-scheme: dark`) and dark variants of the three board presets. Values: page `#161412`, surfaces `#1e1b18` / `#26221e`, hover `#302b26`, border `#36312b`, `--border-strong` `#7a7369` (3.7:1 on the surface), text `#ece7df` (13.9:1), muted `#a39b8f` (6.2:1 on the surface, 5.2:1 on hover), accent `#7aa2ff` (6.9:1) with `--on-accent` `#0b1020` (7.6:1 on it), success `#6fcf8f` on `#1c2a20`, danger `#f87171`, the backdrop 60% black, the skeleton and its shine, the progress shine, the Profile streak, the Lichess tile, the sheen and the soft focus ring.
- **Sides**: `--piece-white` `#e8e3da`, `--piece-black` `#3a3530` (a dark grey 1.5:1 above the page, so the eval bar's black half is a shape of its own; 9.5:1 with `--piece-white` either way round for the bar's labels and the chips), `--piece-black-edge` `#a39b8f` (6.7:1 on the page) and `--piece-black-outline` (the four 1px drop shadows in it).
- **Charts**: re-stepped with the dataviz palette checker against the dark `--surface` (in band, CVD-separated, ≥ 3:1): the stages book `#3d87e0`, middlegame `#8574ec`, endgame `#c08a00` (after book `#1baf7a` passes as it is); the grades inaccuracy `#c29400`, error `#de4f1d`, blunder `#c94fb0`. The book-exit chart's red and green and `--edge` pass unchanged, so dark doesn't restate them.
- **Shadows**: `--shadow-board` and `--shadow-pop` deeper (black at 50%), `--shadow-segment` the same, `--hero-shadow` deeper, `--shadow-sm` a transparent shadow (`0 0 0 0 transparent`, a valid shadow so it can sit in a list).
- **Profile**: the player card's `--card-ink` / `--card-ink-2` become `#25211d` / `#3a332c`, a step above the page (decision 6: a slightly different surface, no border). **Google's button** takes Google's own dark theme from the branding guidelines (fill `#131314`, stroke `#8e918f`, text `#e3e3e3`).
- `index.html` declares `<meta name="color-scheme" content="light dark">`, so a dark system's first paint is dark before the CSS arrives. **For ticket 21**: there is no `theme-color` yet; when 21 adds the light one, add a second with `media="(prefers-color-scheme: dark)"` and `#161412`.

### The dark board (3)

- Wood in dark: `#cdb08a` / `#9c7553` (black pieces 5.1:1 on the dark square), coordinates `#3f2a19` (6.5:1) / `#120a03` (4.8:1); the hero frame `#7d5b3d` / `#654a31`. Presets in dark: green `#cfd1b0` / `#6a8a4c` (coords 5.7 / 4.7:1), blue `#c9d0d4` / `#7f95a1` (6.0 / 5.7:1), grey `#d0ccc4` / `#958f86` (6.4 / 5.7:1); each still darker than its light self and ≥ 5:1 for black pieces on the dark squares. Green keeps its yellow last-move tint (inherited from the light preset block). The move dots and capture rings go from 20% to 28% ink in dark, so they hold on the darker squares.
- The squares are set on the named preset tokens (`--board-wood-light` … `--board-grey-dark`, ticket 14's) in the dark `:root`, and each preset's block in dark sets only its coordinates: the settings' swatches read those named tokens, so in dark they show the dark boards a pick gives (`e2e/dark.spec.ts` checks the Green swatch against the board it makes).
- Every board follows by itself: react-chessboard's squares and coordinates, the mini boards, the landing's boards and the gallery stage all read the tokens (ticket 12).

### The reply arrows (4)

- `arrowColours(read?)` in `src/components/replyOptions.ts` reads `--text` and `--accent` from `getComputedStyle(document.documentElement)` (hex, short hex or `rgb()`; anything else, and no document, gives the light values) when `optionArrows` builds the arrows (a third, optional argument). Dark draws the replies in the light ink and the hovered one in the dark accent. On the dark wood they read like Lichess's ghost arrows; the least played are faint on the light squares, as they are in light.

### The gallery stage (5)

- `src/gallery/stage/colors.ts`: `StagePalette` (frame, piece materials, the hemisphere and sun lights, the ground shadow's opacity, the curves, the card's eight colours), `LIGHT_STAGE` (today's constants, which stay exported) and `DARK_STAGE` (the dark tokens on the cards, the dark `--frame-wood`, a darker ground light `0x5a5046`, a 0.4 ground shadow, the dark accent on the hot curve; the pieces unchanged). `prefersDark(match?)` asks `matchMedia('(prefers-color-scheme: dark)')`; `stagePalette(dark?)` picks. `Stage` reads it once per stage (a class field beside `readBoardColours`), `PieceKit` takes it in its constructor, `drawCard` / `cardTexture` take the card's colours as a fourth argument. The stage's background is the page's CSS gradient behind a transparent canvas, so it needed nothing.

### What stays (6)

- Google's button: Google's dark variant (above). The player card: a lighter step than the page, kept distinct (shot `profile-*`).

### Checking every screen (7)

- `e2e/dark.spec.ts` (`colorScheme: 'dark'`): every screen of `e2e/screens.ts` (21) is on `--bg` and dark, with no serious or critical axe violation; My Games' game dialog under axe; the "as Black" king's and a taken Black pawn's edge ≥ 3:1 on the page (read from the computed `filter`); the eval bar's black half isn't the page; Practice's squares are the dark tokens and not the light wood; Explore's arrows are the dark `--text`, not the light ink. With `colorScheme: 'light'`: the page, the ink, the eval bar's halves, the wood squares, the arrows' ink and a transparent edge compute as before.
- The dialog check found a violation that was there in light too: the winning-chances chart was an `svg role="img"` holding focusable dots (`nested-interactive`). It is a `role="group"` now, as ticket 01 did for the dumbbell. The dialog stays out of `e2e/screens.ts` so the other tickets' axe and shots lists don't change under them.
- `npm run shots` takes `SHOTS_SCHEME=dark` (`playwright.shots.config.ts` sets `colorScheme`). Shots in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/22/`: `before/` (light, the unchanged code, every screen at 1440×900, 1366×650, 1100×800, 390×844); `after-light-all/` (the same in light after the change, plus the Masters screens ticket 25 brought in); `after-dark-all/` (every screen, Masters included, in dark at the four sizes); `after-dark/` and `after-light/` (what `npm run shots` masks or doesn't open, in each theme: the landing hero, both gallery stages, the game dialog, a hovered reply, a material row with a Black piece, Explore as Black, the three presets in Practice, the settings popover open, the study's loading shell; script `extra.shots.ts`, `SCHEME=light|dark LABEL=<dir> npx playwright test -c .../built/22/playwright.config.ts extra` against a dev server on :5322); `halo/` (the edge variants at 3×).
- Looked at by eye, every screen in dark: nothing glares or disappears. Left as they are: the landing hero's upright black pieces on the back rank stick out over the dark page with only their white detail lines (decorative, on a moving board; an edge on board pieces would differ from every other board); the empty goal ring's track is as faint in dark as in light (1.4:1 against 1.2:1).

### Two-way doors decided here

- **No alias for the old eval tokens**: nothing outside `App.css` read them.
- **`--piece-black` lighter than the page** (a dark grey), not darker: a near-black bar half on a near-black page only differs by 1.1:1.
- **A crisp 1px edge** for Black's pictures instead of a blurred halo (3× shots compared).
- **Light arrows**, as the ticket asks, though the board stays a light wood (see owner questions).
- **The blunder grade is magenta-red in dark** (`#c94fb0`): no red inside the dark lightness band stayed far enough from the error orange (the checker's normal-vision floor); the grades are always named and grow with the grade.
- **The dark player card is a lighter surface**, not a bordered one.
- **`--segment-on`**, a new token, so the pressed segment is raised in dark too.
- **`color-scheme` meta** in `index.html` (a first-paint fix; a light system is unaffected because `:root` sets `color-scheme: light`).
- **The dark move dots at 28%** (from 20%).
- **The dark stage keeps the piece materials** (the board under them is what changes; the cards and lights follow the theme).

### Checks

- Light is unchanged: `before/` against `after-light-all/` (a byte diff of the PNGs, `tools/diff.mjs`): 62 of 84 identical; the rest are My Games' and Profile's dates (the shots straddled midnight) and the landing's lazy band and phone sizes, which differ by the same amount between two runs of the same code. The first after-light run showed the transparent drop shadow on the black kings (practice-black, progress, the bot game, 0.001%); after the outline became a `none` token those are identical too.
- Before merging `feat/ui-ux`: `npm run lint` clean; `npm test` 89 files, 3110 passed (3 skipped); `npm run build` clean. `E2E_PORT=5322 CI=1`: `dark`, `a11y`, `side-mark`, `board`, `gallery`, `gallery-layout`, `games-book`, `games-stages`, `landing`, `progress-page`, `profile` (156 passed); `app`, `bots`, `explore-sizes`, `start`, `credits` (127 tests: 103 passed, 24 failed when the dev server went away mid-run, 21 of them `ERR_CONNECTION_REFUSED`; all 24 passed on `--last-failed`).
- After merging `feat/ui-ux` at ticket 25 (tickets 13 and 25 in; clean merge, no new colour tokens): `npm run lint` clean; `npm test` 95 files, 3265 passed (3 skipped); `npm run build` clean; `dark` (now 23 screens with the two Masters ones, plus the dialog), `a11y`, `masters`, `side-mark`, `board`: 71 passed.
- After merging `feat/ui-ux` at ticket 14 (tickets 14 and 20 in; clean merge; ticket 14 named the preset squares `--board-<preset>-light|dark` for its swatches, so the dark block now sets those, and the swatch check was added red first: it fails on the merge's CSS, the swatch showing the light green): `npm run lint` clean; `npm test` 97 files, 3274 passed (3 skipped); `npm run build` clean; `E2E_PORT=5322 CI=1 npx playwright test e2e/dark.spec.ts e2e/settings.spec.ts e2e/board.spec.ts e2e/loading.spec.ts e2e/a11y.spec.ts e2e/side-mark.spec.ts e2e/masters.spec.ts`: 95 passed; then `dark`, `settings`, `loading` with the swatch check: 53 passed.

### Owner questions

- **The reply arrows in dark** are the light ink, as this ticket asked; the board stays a (darker) wood, so dark ink would also read there. Kept light; one token read if you'd rather have them dark.
- **The blunder grade in dark** is a magenta-red: the palette checker found no red in the dark band far enough from the error orange.

### After the review (branch `fix/ui-ux-explore`)

- **The last-move tint was checked on the dark wood and kept** (spec-6): the light `--last-move`, `rgba(155, 199, 0, 0.42)`, is translucent, so on the darker squares it is darker too, and it reads on both square colours without glaring (shots `dark-prev.png` against `light-prev.png` in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/fix/explore/after/`: b8 and c6 after 2…Nc6). The dark block sets no `--last-move` of its own; green keeps its yellow.
- `--flame-bg` is gone from both blocks (nothing read it since Profile went card-less); `styles.test.ts` now fails on any light token with no reader.

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
