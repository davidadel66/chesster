# 26: More piece sets

Status: done (merged into master at 9773af5)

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

Branch `feat/ui-ux-26`. Shots: BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/26/before/` (Practice, the popover and Credits at 1440×900 and 390×844; Explore, the landing and the gallery at 1440), AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/26/after/` (the same per set: `*-default-*`, `*-chessnut-*`, `*-celtic-*`; `drag-mid-chessnut.png` a chessnut pawn mid-drag). The sets side by side on the wood board at 64 and 22 px: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/26/compare.png`. Script: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/26/tools/shots.mjs` (copied into the worktree to run, then removed).

### The two sets, and why

Compared all five allowed sets on the wood board at board size and at mini-board size (`compare.png`):

- **chessnut** (Alexis Luengas, Apache 2.0): flat, black-and-white like cburnett, with its own shapes (the mitre bishop, the crown queen); reads at 22 px. The calm alternative.
- **celtic** (Maurizio Monge, MIT): the calmest of Monge's three, soft slate-and-white gradients on classic Staunton shapes; reads at 22 px. **fantasy** is busy (bricks, hair, swords); **spatial**'s queen and bishop are abstract and lose their shape small.
- Not **rhosgfx** (CC0): lila's files are no longer pixel art but a flat cartoon set in cream and rust, louder than the board.

### Downloads and checks

- lila's `COPYING.md` re-read on GitHub before downloading (its piece lines match the saved copy). The twelve SVGs of each candidate set went into `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/26/download/<set>/` (`raw.githubusercontent.com/lichess-org/lila/master/public/piece/<set>/*.svg`), each read as text with its path data elided once checked to hold only path characters (`tools/strip.py`): no `<script>`, no event attribute, no `<foreignObject>`, no `<image>`, no DOCTYPE or entity; every `href` and `url()` names an id inside the file (`#fillGradient`, `#main-gradient`…); the only addresses are the SVG and XLink namespaces. celtic carries a `<style>` block of plain presentation rules and gradient ids.
- Licences: chessnut's `LICENSE` is the Apache 2.0 text from `LexLuengas/chessnut-pieces` (`LICENSE.txt`); the repository has no NOTICE file, and its `COPYRIGHT.txt` line ("Copyright 2015 Alexis Luengas") is in `NOTICE`. celtic's `LICENSE` is `maurimo/chess-art`'s MIT licence (copyright and permission notice). Each set's `NOTICE` also says where the files came from: lila's copies, which lila optimised (chessnut) or generated in white and black (celtic) from the authors' files, used here unchanged. No other lila file is committed.
- Committed: `src/assets/pieces/{chessnut,celtic}/{wK…bP}.svg`, `LICENSE`, `NOTICE`.

### What exists now

- **`src/pieces/pieceSets.ts`**: `PIECE_SETS` (`'cburnett' | 'chessnut' | 'celtic'`, the gear's order), `loadPieceSet(name)` (cburnett: `defaultPieces`, no download; another set: its own chunk, `import('./sets/<set>')`, fetched once and shared; a failed fetch is forgotten so the next call tries again), `PieceSetContext` (default `defaultPieces`) and `usePieces()`.
- **`src/pieces/imagePieces.ts`** + **`src/pieces/sets/{chessnut,celtic}.ts`**: each set's module globs its twelve files (`import.meta.glob(…, { query: '?url', eager: true })`) into react-chessboard's shape: per piece code a render giving `<img src alt="" draggable={false}>` filling its square (a caller's `svgStyle` kept). **Pictures, never inlined SVG**: celtic's `<style>` rules (`.base`, `.stroke-color`) would apply to the whole page, and its gradient ids repeat between a white and a black piece, so inlined pieces would take each other's colours. An image is its own document and runs nothing.
- **Prefs** (`src/prefs/prefs.ts`, `storage.ts`): `pieces` beside `sound` and `board`; absent or unknown is `'cburnett'`; ticket 14's records parse as before with the default set; `savePrefs` writes the three fields.
- **Startup** (`src/main.tsx`): the stored set is loaded before the first render (cburnett at once), so no board paints cburnett first; a set that can't be fetched (offline before it was ever used) is cburnett for that visit (the prefs it starts with say so; nothing is saved).
- **Root**: holds the set the boards draw (`shownPieces`, `{ name, pieces }`) and provides it (`<PieceSetContext value>` around every page). A change of `prefs.pieces` fetches the set in an effect; the boards change when it is in; a fetch that fails puts the choice back to the set shown (`changePrefs`), so the gear never claims a set the boards don't draw.
- **Every board**: `Board` (`StudyBoard.tsx`: `namedPieces(set)`, made once per set by a WeakMap, names each piece: inline SVG gets `role="img"` + `aria-label` as before, a picture its `alt`), `MiniBoard`, `MaterialRow`, `AnimatedBoard` (the landing's hero, `PracticeDemo`, Profile's sign-in board), and the gallery's reply cards (`GalleryStage3D` passes `usePieces()` to `new Stage(el, cardPieces)`; `cards.ts` `pieceSources(pieces)` gives each piece's image source: a picture's own `src`, cburnett's SVG serialized into a data URL as before; `loadPieceImages(pieces)`). The 3D stage's procedural pieces don't change.
- **Not changed, on purpose**: the side mark (your side's king beside "as White") and Profile's site marks stay cburnett: they are icons, not boards; so does the app icon.
- **The gear** (`SettingsGear.tsx`): a third row, "Pieces", with three swatches: each set's white knight on the board's light square (`--square-light`, so it follows the board preset), `aria-label` the set's name, `aria-pressed` on the chosen one, ringed like the board swatches (`.piece-swatch`, 32 px). The downloaded knights are `new URL('../assets/pieces/<set>/wN.svg', import.meta.url)`: Vite inlines both (under 4 KB) into the study app's chunk, so opening the popover fetches nothing and no set chunk.
- **CSS** (`App.css`): `.piece-swatches` / `.piece-swatch`; the material row's sizing and the dark theme's black-piece outline now apply to `img` as well as `svg`. No new tokens.
- **Credits** (`CreditsPage.tsx`): Pieces now lists cburnett ("The default pieces and the app’s icon"), chessnut (Alexis Luengas, Apache 2.0) and celtic (Maurizio Monge, MIT), each name linking its author's repository and each licence linking the licence there.

### Measured (production build)

`chessnut-*.js` 29.09 KB (8.96 KB gzip) plus its queen as a file of its own (`bQ-*.svg`, 5.09 KB, over Vite's inline limit); `celtic-*.js` 33.02 KB (3.67 KB gzip). Both are lazy imports from the shared chunk that holds react-chessboard, and neither is precached (`dist/sw.js` names neither): a chosen set is runtime-cached on first use (ui-ux 21's `/assets/` rule), so Practice offline keeps it once it was shown online.

### Two-way doors decided here

1. **Lowercase set names** (cburnett, chessnut, celtic), as Lichess names them and as the cburnett credit already was, in the swatches' labels and in Credits.
2. **celtic keeps its own proportions**: its pieces fill more of the square than cburnett's and touch a coordinate letter now and then, as its author drew them and as Lichess shows them. Scaling it down would be one style value in `imagePieces`.
3. **The knight swatch sits on the board's light square**, so the row previews the set on the board you have.
4. **A stored set is in before the first paint** (the start waits for its small chunk) rather than painting cburnett and swapping.
5. **The pressed swatch moves at once; the boards change when the chunk is in** (a few ms); a failed fetch puts the swatch back.

### Tests

- Vitest `src/prefs/prefs.test.ts`: `pieces` defaults to cburnett; a set this app doesn't have (lila's others, a wrong case, a wrong type) is cburnett with the other fields kept; ticket 14's records parse with the default set. Red first.
- Vitest `src/pieces/pieceSets.test.ts`: the data test (each set has the twelve SVGs and only `LICENSE` and `NOTICE` beside them; the licence and notice name the author and the licence; each SVG read as text fails on `<script`, an `on…=` attribute, `foreignObject`, a DOCTYPE or entity, `<image`/`@import`, `javascript:`, any `href` or `url()` not naming a `#id`, any address but the two namespaces; checked by planting each kind in a copy: each failed it); `loadPieceSet` (cburnett is `defaultPieces`; each other set a render per code giving an unnamed, non-draggable `<img>` of that piece's file filling its square, a caller's `svgStyle` kept, the same set on a second load, the two sets different pictures). Red first.
- Vitest `src/gallery/stage/cards.test.ts`: `pieceSources` (cburnett: a 90×90 SVG data URL per piece; chessnut and celtic: each piece's own file). Red first.
- Playwright `e2e/settings.spec.ts` (+3, 2 updated): Pieces: three knight swatches, each its set's knight, cburnett pressed; chessnut redraws the Practice board (pieces still named "White knight"), a move plays by a drag of a picture piece, then by clicks; a reload keeps it; Explore's board, the tree's mini boards and the material row draw it; the landing's hero follows; celtic, then cburnett again, stored each time. With the default set nothing under `pieces/sets/` or `assets/pieces/` is fetched across the landing, Practice and Explore, and opening the gear fetches no set (at most the two knights). A set whose chunk can't be fetched leaves the pieces and the choice as they were (removing the revert turns it red). The first test's popover now reads Sound · Board · Pieces; the stored prefs carry `pieces`. All red before the code.
- Playwright `e2e/credits.spec.ts`: the two rows with their authors, licences and licence links. Red first.
- `e2e/visual.spec.ts`: only the three Credits baselines changed (1440, 390, dark); regenerated and looked at.
- `e2e/screens.ts` (+2 screens, so axe checks them in light and dark): `practice-pieces` (chessnut on the Practice board, the popover open) and `explore-pieces` (celtic in Explore at a node with a material lead).
- `e2e/pwa/offline.pwa.ts` (+1, production build): celtic chosen, Practice online shows pictures, the set's chunk is not precached but joins the runtime cache; offline, a reload still draws celtic.

### Checks (from the worktree)

`feat/ui-ux` had not moved since the branch (merge: already up to date). `npm run lint` (clean), `npm test` (104 files, 3352 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning for the gallery). With `E2E_PORT=5326 CI=1`: `settings`, `credits`, `a11y`, `board`, `board-extras`, `gallery`, `gallery-layout`, `landing`, `loading`, `keys`, `dark`, `phone-practice`, `side-mark`, `start`, `app`, `bots`, `sound` (269/307 at a load average near 70, with ticket 30's suite running beside it: the 38 failures were timeouts and "session closed" browser crashes, the whole gallery spec among them; all 38 then passed with two workers, 39/39); `visual` (39/42 before the update: exactly the three Credits shots; 3/3 after); `a11y` + `dark` on the two new screens (5/5); `e2e:pwa` (4/4). The full suite was not run here (other tickets run theirs at the same time).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
