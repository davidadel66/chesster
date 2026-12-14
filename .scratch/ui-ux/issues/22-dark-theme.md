# 22: Dark theme that follows the system

Status: ready-for-agent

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

(to fill in)
