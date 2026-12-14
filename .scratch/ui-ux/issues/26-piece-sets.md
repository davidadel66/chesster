# 26: More piece sets

Status: ready-for-agent

Blocked by: 14 (the settings popover and `chess-tree:prefs`), 15 (the Credits page that names the sets)

Size: M

E2E port: 5326 (`E2E_PORT=5326 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 36; Solution 6).
- Plan item 8 ("more piece sets", low, M). **The owner's answer** (`decisions.md`, "Owner's answers to the four product questions", 2026-12-13): "Piece sets: yes, download two permissively licensed sets (CC0, MIT or Apache, per lila's COPYING) from lichess-org/lila on GitHub, credited on the Credits page, chosen in the settings popover. Built as ticket 26 after ticket 14."
- lila's licence list, saved at `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sound/lila-COPYING.md` (lines 31-101): the sets under CC0, MIT or Apache 2.0 are **chessnut** (Alexis Luengas, Apache 2.0), **rhosgfx** (RhosGFX, CC0 1.0), and **fantasy**, **spatial**, **celtic** (Maurizio Monge, MIT). Everything else there is GPL, AGPL, CC BY(-SA/-NC) or "freeware": not allowed. Re-read the current COPYING on GitHub before downloading; it wins over the saved copy.
- Out of Scope (plan "What to skip"): 40 piece sets; Lichess's board images (AGPL); chessground.
- The default stays cburnett (react-chessboard's `defaultPieces`).

## What to build

- **Pick two** of the allowed sets by how they look on this app's calm board (suggested: chessnut and one of Monge's MIT sets; rhosgfx is pixel art, likely not calm). Record the choice and why.
- **Download** the twelve SVGs of each (`https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/<set>/{wK,wQ,wR,wB,wN,wP,bK,bQ,bR,bB,bN,bP}.svg`) into a fresh scratch folder, inspect each (no `<script>`, no event attributes, no external `href`/`xlink:href`, no `<foreignObject>`), and only then copy them into `src/assets/pieces/<set>/`. Commit each set's licence beside it (`LICENSE` from the author's repository: Apache 2.0 needs its text and any NOTICE; MIT needs its copyright line). Never commit other lila files.
- **One module**, `src/pieces/pieceSets.ts`: the set names (`'cburnett' | '<set1>' | '<set2>'`), and `loadPieceSet(name)`: cburnett returns react-chessboard's `defaultPieces` at once; the other two load their SVGs by a dynamic `import()` (Vite `?url` or `?raw`), so a set's files download only when it is chosen. Returns the same shape as `defaultPieces` (a render function per piece code).
- **Every board uses the chosen set**: `Board` (`src/components/StudyBoard.tsx`, react-chessboard's `pieces` option), `MiniBoard`, `MaterialRow` (`:2`), `AnimatedBoard` (`src/gallery/AnimatedBoard.tsx:2`, `:85`), and the gallery's cards (`src/gallery/stage/cards.ts:67` serialises `defaultPieces` to SVG: draw the set's SVG instead). A React context from Root (or a module store, like ticket 13's mute flag) gives the current set; the 3D stage's procedural pieces don't change.
- **Prefs**: `chess-tree:prefs` gains `pieces` (`parsePrefs` in `src/prefs/prefs.ts`: absent or unknown → `'cburnett'`; a stored record from ticket 14 still parses).
- **The popover** (ticket 14's gear): a third row "Pieces" with three swatches (each a small knight of its set, `aria-label` the set's name, `aria-pressed` on the current one).
- **Credits** (ticket 15's page): each set's name, author, licence and a link; cburnett's entry stays.

## Acceptance criteria

- [ ] Vitest (`prefs.test.ts`): `pieces` defaults to cburnett; an unknown value → cburnett; ticket 14's records still parse.
- [ ] Vitest: a data test reads each committed SVG as text and fails on `<script`, ` on…=` attributes, `foreignObject` or an external `href`; each set has all twelve pieces and a licence file.
- [ ] Playwright (`e2e/settings.spec.ts`): picking a set in the popover changes the pieces on the Practice board (an `img`/`svg` source from the set), Explore's tree mini boards and the material row; a reload keeps it; the landing's hero board follows it.
- [ ] Playwright: with the default set, no request for a piece-set chunk is made.
- [ ] Playwright: the Credits page lists both sets with their licences.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5326 npm run e2e` green.

## Files likely touched

`src/assets/pieces/<set>/*.svg` + `LICENSE` (new), `src/pieces/pieceSets.ts` (new), `src/prefs/prefs.ts` (+ test), `src/components/SettingsGear.tsx`, `src/components/StudyBoard.tsx`, `src/components/MiniBoard.tsx`, `src/components/MaterialRow.tsx`, `src/gallery/AnimatedBoard.tsx`, `src/gallery/stage/cards.ts`, `src/Root.tsx`, `src/components/CreditsPage.tsx`, `src/pieces/pieceSets.test.ts` (new), `e2e/settings.spec.ts`.

## As built

(to fill in)
