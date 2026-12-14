# The dark theme follows the system, with no toggle

Status: accepted (David, 2026-12-13: "yes go. do all of them", on the UI/UX plan's item 8.9, an owner call; decisions #13: it follows `prefers-color-scheme`, no in-app toggle, light stays the default look). Spec: `.scratch/ui-ux/spec.md` (story 33); ticket: `.scratch/ui-ux/issues/22-dark-theme.md`.

The app was light only. Every colour already lived in one token block on `:root` (ui-ux 01), and a 30-token override turned most pages dark with no other change (research, cardless 11). What broke was every place where a colour meant **a side**, not ink: the "as Black" king and the Black pieces in the material row vanished dark-on-dark, and the eval bar's black half merged into the page. The bright wood board glared on a dark page, and two files drew colours the tokens couldn't reach: the gallery's WebGL stage and the reply arrows (react-chessboard draws them with SVG attributes).

Decided:

- **The system decides.** One `@media (prefers-color-scheme: dark)` block in `src/App.css`, right after the light tokens and the board presets, overrides colour tokens only (the same names), sets `color-scheme: dark`, and gives each board preset a dark variant. There is no in-app setting (Apple's HIG: no app-specific appearance setting); a light system sees exactly the app as it was. `index.html` declares `color-scheme: light dark`, so a dark system's first paint isn't white.
- **The sides are their own tokens.** `--piece-white` / `--piece-black` (were `--eval-white` / `--eval-black`) colour everything that means a side: the eval bar's halves and labels, the material chips on mini boards, the gallery's W/D/L bar. In dark, `--piece-black` stays a dark grey but a step above the page, so the bar's black half is a shape of its own. Black's pictures (the side mark's king, the pieces White has taken) are react-chessboard's black pieces, outlined in black; they carry a 1px edge of `--piece-black-edge` (four unblurred drop shadows), transparent in light and a light grey (6.7:1 on the page) in dark.
- **The board goes darker, not dark.** The default wood and the green, blue and grey presets each get a darker light square and a darker dark square in dark (the dark block sets the named `--board-<preset>-light|dark` tokens, so the board and the settings' swatches agree), with coordinate inks at ≥ 4.5:1 and black pieces at ≥ 5:1 on the dark squares. The board stays a light-ish object on the page (pieces need it), it just stops glaring. The last-move tint keeps light's value: it is translucent, so it darkens with the squares, and it was checked on both dark wood squares (review spec-6).
- **The arrows and the stage read the theme when they start.** The reply arrows read `--text` and `--accent` from the computed tokens when they are built (`arrowColours`, light's values as fallbacks), so dark draws light arrows. The 3D stage, the one file allowed colour literals, has a second palette (`DARK_STAGE` in `src/gallery/stage/colors.ts`: the dark tokens on the cards, a darker frame, a dimmer sky light, a deeper ground shadow), picked from `matchMedia('(prefers-color-scheme: dark)')` when a stage starts; its board squares already come from the tokens (ui-ux 12).
- **Charts are re-stepped, not flipped.** The stage, grade and chart colours that fell under 3:1 on the dark surface were re-chosen and run through the dataviz palette checker against `--surface` (dark): the book blue, middlegame purple and endgame amber; the three grades (the blunder moves from a dark red to a magenta-red, the only way to keep three distinguishable hues inside the dark lightness band).
- **What keeps its identity.** Google's sign-in button takes Google's own dark theme (fill `#131314`, stroke `#8e918f`, text `#e3e3e3`). The Profile player card, dark in light, becomes a step lighter than the dark page, so it stays its own object.

## Considered Options

- **A Light / Dark / System toggle** (Lichess's way): more UI for a preference the system already holds; the owner prefers light, and the system setting gives everyone else dark for free.
- **Flip the board to a dark preset** (dark squares, light pieces' outlines): pieces are drawn for light boards; a darker wood keeps them readable.
- **Read every stage colour from the tokens** instead of a second palette: the lights and the piece materials aren't tokens, and the stage already starts once per screen, so one palette pick is simpler; the cards mirror the tokens and a unit test reads `App.css` to keep them in step.
- **A drop shadow on every black piece, on the boards too**: on a wood square the outline already reads; the edge is only for pictures that sit on the page.

## Consequences

- A theme change while a page is open: CSS follows at once; the reply arrows on the next render; a running gallery stage keeps its palette until the next screen or reload.
- New colour tokens get a dark value in the same change, or inherit light's when that reads on the dark page (`--edge`, `--chart-worse`, `--chart-focus` do).
- `src/styles.test.ts` allows colour literals only in the light `:root`, the board presets and the dark block, and checks that the dark block sets tokens the light `:root` defines; `e2e/dark.spec.ts` runs axe on every screen of `e2e/screens.ts` (and My Games' dialog) under `colorScheme: 'dark'`; `npm run shots` with `SHOTS_SCHEME=dark` shoots them.
