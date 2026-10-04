# Spec: app-shell

The app becomes **Chess Tree**. This spec adds three things:
1. **A landing page** with a live demo board.
2. **An always-dark theme.**
3. **A two-column study layout:** the tree sits on the left. The right column holds a larger board (about 645px, up from 560) with the eval bar, and the info content moves **under** the board. Everything fits on one 1440×900 screen.

David chose all of this on 2026-10-03: the name, the live-demo landing, the one-screen fit, and always-dark. He also asked for **material indicators**, so every board shows who is up material and by how much (§4.5). Status: [ ] = not started, [x] = done.

## 1. Codebase context

Read `CLAUDE.md`, `docs/done/study-board.spec.md` §4.6 (the current layout) and `docs/done/branch-replay.spec.md` first. Conventions:
- No router library and no state library.
- Plain CSS stays in `src/App.css`, using custom-property tokens.
- Vitest covers pure logic and Playwright covers UI.
- Only one react-chessboard is mounted per page.
- e2e reads JSON with `readFileSync`.

Current state:
- `src/main.tsx` renders `App`. That is the study app: a header (h1 `Italian Game`, the trunk, `BandSwitcher`, `ModeToggle`) above `main.app-body`, a grid of `aside.tree-panel` (380px) and `section.study`.
- `section.study` is a flex **row** of `StudyBoard` (`.board-area` = eval bar + `.board-wrapper`) and `.info-column`, which both panels render as fragments.
- `--board-size` is 560px at 1440×900.
- `ExplorePanel` renders `panel-opening`, the stats, `MoveNote`, the step row (`step-start`/`step-prev`/`step-next`/`step-end`/`replay-branch`) and `line-moves`.
- `PracticePanel` renders `.drill-header` (`drill-status` row, then `drill-restart.btn-primary` + `drill-next`), `drill-hint`, `MoveNote` and `drill-line`.
- **e2e:** every test does `page.goto('/')` or `'/?seed=42'`. Test 9 checks the layout boxes; test 11 checks that `drill-restart` sits above the board's midpoint and inside `.info-column`; test 13 requires `replay-branch` in the same row as `step-prev`. Viewport is 1440×900.
- **Light colours in `App.css` today** include `#fff`/`#f8fafc` backgrounds, `#f1f5f9` hovers, text `#1f2937`/`#334155`/`#475569`, and `.node-toggle #fff`.
- **React Flow 12 dark mode** (`colorMode="dark"`) paints `.react-flow` `#141414` and edges `#3e3e3e` unless its `--xy-*` variables are overridden (see `node_modules/@xyflow/react/dist/style.css`).

## 2. Decisions

| Decision | Why |
|---|---|
| **Hash routing:** `#/` (or empty) is the landing page and `#/italian` is the study app, using a tiny `useSyncExternalStore` hook | Works on any static host; no router dependency |
| `?seed=` stays in `location.search`, so `/?seed=42#/italian` works | Practice e2e determinism is unchanged |
| **Always dark:** tokens on `:root`, `color-scheme: dark`, React Flow `colorMode="dark"` with its `--xy-*` variables mapped to the tokens. The chessboard and mini boards keep the wood squares | David chose it; wood squares stay the most readable board |
| **Two-column study:** tree 380px on the left; the right column holds the board, with a 156px info panel below it in two cells (note left, controls right) | More board space (+15%) while the note, status and buttons stay on screen |
| **Material**, shown like lichess: next to each side, the *net* opponent pieces it has captured (by type), plus `+N` points for the side ahead (P1 N3 B3 R5 Q9). On the big board it's a 56px column **outside** the board's right edge (absolutely positioned, so the layout maths and alignment don't change); on tree nodes it's a tiny `+N` chip | David asked to see who's up a pawn or a piece. The study column has about 190px of free width beside the height-bound board, so the indicator costs no board size |
| **Landing demo** auto-plays the default band's main line (first child at each level), one move every 1.4s, with note and eval, looping after 3s. Reduced motion shows the final position | A live preview of what the app does; reuses `StudyBoard`/`MoveNote` |

## 3. Out of scope

- A light theme or toggle, and a board colour picker.
- Other routes, 404s, and URL state for band, mode or selected node.
- **Keeping study state across a trip to the landing page.** `App` remounts and resets, which is acceptable.
- Pausing the demo when the tab is hidden, and animation on the landing page beyond the demo board.
- Code-splitting.
- Mobile below 1200px.
- Changing tree data, notes, evals, drill or replay behaviour.
- The band-switch-keeps-place feature (next on the backlog).

## 4. Files and interfaces

```
index.html                    <title>Chess Tree</title>
src/route.ts                  NEW: export type Route = 'landing' | 'italian'; export function parseRoute(hash: string): Route; export function useRoute(): Route
src/route.test.ts             NEW
src/Root.tsx                  NEW: <Landing/> or <App/> by useRoute()
src/main.tsx                  renders <Root/>
src/tree/format.ts            + export function mainLineLeaf(band: BandTree): string
src/tree/material.ts          NEW: materialDiff (4.5)
src/tree/material.test.ts     NEW
src/components/MaterialColumn.tsx NEW (rendered by StudyBoard)
src/components/PositionNode.tsx   + material chip
src/components/Landing.tsx    NEW
src/components/LandingDemo.tsx NEW
src/components/StudyBoard.tsx + size?: 'study' | 'demo' prop
src/App.tsx                   brand link in header
src/components/ExplorePanel.tsx, PracticePanel.tsx   info-panel restructure; ExplorePanel auto-scrolls the current move
src/components/TreeCanvas.tsx colorMode="dark"
src/App.css                   tokens, dark styles, layout, landing styles
e2e/app.spec.ts               route migration + updates to tests 9/11 + new tests 16–22
```

### 4.1 Routing

**`parseRoute(hash)`:** strip one leading `#`, then one leading `/`, then lowercase what remains. The result is `'italian'` iff the remainder equals `'italian'`; anything else is `'landing'`.
- Examples: `'#/italian'` → `'italian'`, `'#/Italian'` → `'italian'`, `'#italian'` → `'italian'`, `''` → `'landing'`, `'#'` → `'landing'`, `'#/'` → `'landing'`, `'#/nope'` → `'landing'`, `'#/italian/'` → `'landing'`.

**`useRoute()`:**
- Uses `useSyncExternalStore(subscribe, () => parseRoute(location.hash))`.
- The `subscribe` listener for `hashchange` calls `window.scrollTo(0, 0)` and then the store callback.

**`Root`:** renders `route === 'italian' ? <App/> : <Landing/>`.

**Brand links:**
- **Study header:** gains `<a href="#/" className="brand" data-testid="brand-link">Chess Tree</a>` before the h1. The h1 `Italian Game` and the trunk stay.
- **Landing brand:** `data-testid="brand"`.

### 4.2 Dark theme (`src/App.css`)

**Tokens on `:root`:**

| Token | Value |
|---|---|
| `--bg` | `#0b1120` |
| `--surface` | `#111a2e` |
| `--surface-2` | `#1a2540` |
| `--hover` | `#22304f` |
| `--border` | `#2c3a5a` |
| `--text` | `#e2e8f0` |
| `--muted` | `#94a3b8` |
| `--accent` | `#3b82f6` |
| `--accent-strong` | `#60a5fa` |
| `--success` | `#4ade80` |
| `--danger` | `#f87171` |
| `--edge` | `#64748b` |
| `--eval-white` | `#f8fafc` |
| `--eval-black` | `#020617` |
| `--on-accent` | `#ffffff` |

Also set `color-scheme: dark`.

**Global rules:**
- `body { background: var(--bg); color: var(--text) }`.
- `button { color: inherit; font: inherit }`. Don't put the reset on `a.btn-primary`; it would outrank the white text.
- `.btn-primary` is **global**: `--accent` background, `color: var(--on-accent)`, no border, radius 6px. On anchors it also gets `a.btn-primary { display: inline-block; text-decoration: none }`. `.btn-large` adds `padding: 12px 20px; font-size: 16px`.

**Every colour literal in `App.css` outside `:root` maps to a token, with no exceptions.**
- Any white text on an accent fill (`.btn-primary`, `aria-pressed`/`aria-current` buttons, `.node-toggle:hover`) uses `--on-accent`.
- The eval bar uses `--eval-white`/`--eval-black`.
- `.eval-text-*` labels use `--eval-black` on the white part and `--text` on the dark part.
- Delete the toolbar's `rgba(...)` box-shadow, or use `0 1px 2px var(--bg)`.

Specifically:
- **Surfaces:** panels, `.app-header`, `.tree-panel` and `.info-panel` cells use `--surface`. Buttons use `--surface-2` with a `--border` border, hovering to `--hover`.
- **Muted and alert text:** the drill line, stats and footer use `--muted`, and the status "Not the line" uses `--danger`.
- **`MoveNote`:** `--surface-2` with a 4px `--accent-strong` left border.
- **`PositionNode` card:** `--surface-2` background, `--border`, `--text`, with the "→ move" line in `--success`.
- **Node outlines:** `.is-selected` gets 3px `--accent-strong` and `.is-on-path` gets 2px `--accent`.
- **`.node-toggle`:** background `--surface`, colour `--accent-strong`, border `--border`. It keeps `pointer-events: all`.
- **React Flow:**
  - `.react-flow { --xy-background-color: var(--surface); --xy-background-pattern-color: var(--border); --xy-edge-stroke: var(--edge); --xy-handle-background-color: var(--muted); --xy-handle-border-color: var(--surface); --xy-controls-button-background-color: var(--surface-2); --xy-controls-button-background-color-hover: var(--hover); --xy-controls-button-color: var(--text); --xy-controls-button-border-color: var(--border) }`.
  - On-path edges get stroke `--accent-strong`.
  - `TreeCanvas` passes `colorMode="dark"`.
- **Eval bar:** the track is `var(--eval-black)` and the fill `var(--eval-white)`, ringed with `box-shadow: 0 0 0 1px var(--border)`. It must not use a `border`, so its width stays 28px.

**A2 gate (shell check):**
- `grep -nE '#[0-9a-fA-F]{3,8}\b|:\s*white\b|rgba?\(' src/App.css` may only match lines inside the `:root` block. Square highlights live in TSX and don't count.
- The executor pastes this output.

### 4.3 Two-column study layout

**`section.study`:** a flex **column** with `align-items: center`, `padding: 16px 24px` and `gap: 12px`.
- **Order:** `StudyBoard` (`.board-area`) first, then a **new** `div.info-panel`, which replaces `.info-column`. Both panels return `<><StudyBoard …/><div className="info-panel">…</div></>`.

**Sizes:**
- `:root` gains `--header-h: 56px; --info-h: 156px`, and `.app-header` gets `height: var(--header-h); box-sizing: border-box`.
- `--board-size: min(calc(100vh - var(--header-h) - 32px - 12px - var(--info-h)), calc(100vw - 380px - 36px - 48px - 84px), 840px)`. At 1440×900 that's min(**644**, 892, 840) = 644px. The −84px reserves room for the material column (§4.5) when the board is width-bound.

**`.info-panel`:**
- `width: calc(var(--board-size) + 36px)`, matching `.board-area`, so 680px.
- `height: var(--info-h)`, `display: grid`, `grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr)`, `gap: 16px`. That gives cells of about 355px and 309px.
- Each direct child cell has `min-height: 0; overflow-y: auto; overflow-x: hidden`.
- `.move-note` has `margin: 0`, padding `10px 12px`, title 14px and text `14px/1.4`.

**Explore:**
- **Left cell:** `MoveNote` *is* the cell: it's the direct grid child, styled as the note card, with `overflow-y: auto`.
- **Right cell (`div.info-controls`, flex column, `gap: 4px`):**
  1. `panel-opening`: 13px bold, a single line with `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`, and `title` set to the full name.
  2. `<p className="panel-stats">` with the exact text `{formatPercent(pathShare)} of games at this level · {games.toLocaleString('en-US')} games`. 12px, `--muted`, may wrap to 2 lines.
  3. The step row, `.step-buttons`: `display: flex; flex-wrap: nowrap; gap: 4px`. Its buttons are 13px with `padding: 4px 8px`. Labels: `⏮`, `← Prev`, `Next →`, `⏭`, `↻ Replay`, about 270px in total, so it fits in 309px.
  4. `line-moves`: `flex: 1; min-height: 0; overflow-y: auto`, with entries wrapping.
- **Auto-scroll:** whenever `cursor` changes, the `aria-current` entry is scrolled into view with `scrollIntoView({ block: 'nearest' })`. This is a DOM side effect in a `useEffect` on `[cursor]`, guarded for cursor −1.

**Practice:**
- **Left cell:** `MoveNote`, the same as in Explore.
- **Right cell (`div.info-controls`):** `.drill-header` (status row, then the buttons row, unchanged), `drill-hint`, then `drill-line` (`flex: 1; overflow-y: auto`).

### 4.4 Landing (`#/`)

**`mainLineLeaf(band)`:** from `'root'`, repeatedly take `children[0]` until reaching a node with no children; return its id. A root with no children returns `'root'`.

**`Landing`:** `<div className="landing" data-testid="landing">` with:

1. **Top bar:** `<span className="brand" data-testid="brand">Chess Tree</span>` on the left; `<a href="#/italian" className="btn-primary" data-testid="nav-start">Start learning</a>` on the right.
2. **Hero** (grid `1.1fr 1fr`, `max-width: 1200px`, centred, `gap: 48px`, vertically centred):
   - **Left:**
     - `<h1 data-testid="landing-title">Learn chess openings the way they're really played</h1>` (about 44px).
     - `<p>`: "Chess Tree maps the most likely replies at every move from millions of real Lichess games, checks every move you learn with Stockfish, and lets you practice each branch until it sticks."
     - `<a href="#/italian" className="btn-primary btn-large" data-testid="cta-start">Start with the Italian Game →</a>`.
   - **Right:** `<LandingDemo/>`.
3. **Features:** `<section className="features">`, a 3-column grid with `max-width: 1200px`, holding exactly 3 `<article data-testid="feature">` cards (an `<h3>` + one `<p>`, on `--surface` with a `--border` border and radius 10px):
   - "Real games": "Up to 5 replies you'll actually face at every move, from Lichess games at your rating level."
   - "Engine-checked": "Stockfish 19 vets every move you learn, and the eval bar shows who's better."
   - "Practice": "Play White while the app answers like real opponents do — by how often each move is played."
4. **Footer:** "Move data: Lichess opening explorer · Engine: Stockfish 19", in `--muted`, 12px.

Exact spacing and type are the executor's call, within these constraints and using the tokens.

**`LandingDemo`:**
- **Data:**
  - `band` = the `DEFAULT_BAND` band of `TREE`, `moves = lineMoves(TREE, band, mainLineLeaf(band))`.
  - Local `cursor`, from −1 to `moves.length − 1`.
- **Rendering:**
  - `<div className="landing-demo" data-testid="landing-demo">` containing `<StudyBoard size="demo" fen evaluation options={{ id: 'landing', allowDragging: false, showAnimations: true, animationDurationInMs: 300, squareStyles }}/>`.
  - Below it, `MoveNote` for the move at the cursor (null label at −1), using the same lookups as `ExplorePanel`.
- **Timing:** `DEMO_STEP_MS = 1400` and `DEMO_LOOP_PAUSE_MS = 3000`.
  - One effect schedules the next step: after `DEMO_STEP_MS`, cursor + 1.
  - At the last move it waits `DEMO_LOOP_PAUSE_MS`, then sets the cursor to −1.
  - Clear the timer on cleanup.
- **Reduced motion** (`matchMedia`, checked once): the cursor is fixed at the last move and no timers run.

**`StudyBoard size="demo"`** adds the class `board-area--demo`, styled `.board-area--demo { --board-size: var(--demo-board-size) }` with `--demo-board-size: 400px`. `.landing-demo` uses `justify-self: start`, so the board area plus the material column (about 502px) fits the hero's right cell at 1200 to 1440 wide. Both the board and the eval bar then size from it.

### 4.5 Material indicators

**`src/tree/material.ts`:**

```ts
export type PieceType = 'q' | 'r' | 'b' | 'n' | 'p';
export const PIECE_VALUES: Record<PieceType, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
export interface MaterialDiff {
  white: { type: PieceType; count: number }[]; // net BLACK pieces White has captured, by type, in order q r b n p, count > 0 only
  black: { type: PieceType; count: number }[]; // net WHITE pieces Black has captured, same order
  score: number;                                // Σ value(white pieces on board) − Σ value(black pieces on board); kings ignored
}
export function materialDiff(fen: string): MaterialDiff
```

- **Counting:** parse only the FEN's placement field and count each side's q/r/b/n/p.
- **Per type:** `d = whiteCount − blackCount`.
  - If `d > 0`, push `{type, count: d}` to `white`, because White is net up `d` of that type (shown as captured black pieces).
  - If `d < 0`, push `{type, count: −d}` to `black`.
- **Score:** `score` uses `PIECE_VALUES`. A promoted queen simply counts as a queen.

**Examples:**

| Position | `white` | `black` | `score` |
|---|---|---|---|
| Start position | `[]` | `[]` | 0 |
| White up a knight | `[{type:'n',count:1}]` | `[]` | 3 |
| White knight vs black bishop + pawn (each side missing the other) | `[{type:'n',count:1}]` | `[{type:'b',count:1},{type:'p',count:1}]` | −1 |

**`MaterialColumn`** (`src/components/MaterialColumn.tsx`, props `{ fen: string }`, `React.memo`):
- **Placement:** `StudyBoard` renders it inside `.board-area` as `<div className="material-column" data-testid="material">`, styled `position: absolute; left: calc(100% + 10px); top: 0; height: var(--board-size); width: 56px; display: flex; flex-direction: column; justify-content: space-between`. `.board-area` gets `position: relative`.
- **Two groups** in the column:
  - **Top (Black's side, board top):** `<div data-testid="material-black" data-score={score < 0 ? -score : 0}>`. It shows one icon per captured White piece in `black`, repeating per count and wrapping at 3 per row.
    - Each icon is `<span className="material-icon" data-testid="material-icon">` at 18×18px, containing `defaultPieces['w' + type.toUpperCase()]({ svgStyle: { filter: 'drop-shadow(0 0 1px var(--muted))' } })`, using the same keying as `MiniBoard.tsx`. The drop-shadow keeps dark pieces visible on the dark surface. Then, if `score < 0`, it shows `<span className="material-score">+{-score}</span>`.
  - **Bottom (White's side):** `<div data-testid="material-white" data-score={score > 0 ? score : 0}>`, mirroring the top: `material-icon`s of captured Black pieces (`'b' + type.toUpperCase()`), then `+{score}` if `score > 0`.
- Text is 12px bold in `--muted`. The groups render empty (but present) when level.

**Every `StudyBoard` gets it,** including the Explore, Practice and landing demo boards. It sits outside the board box, so tests 9 and 19 are unaffected. Test 22 asserts that the column's right edge is ≤ `.study`'s right edge.

**`PositionNode` chip:** when `materialDiff(node.fen).score !== 0`, show `<span className="material-chip" data-testid="node-material" data-side={score > 0 ? 'white' : 'black'}>+{|score|}</span>`, absolutely positioned at `top: 2px; right: 2px` inside a new wrapper `div.mini-board-wrap { position: relative }` around `MiniBoard`. `MiniBoard` itself is unchanged.
- White side: `var(--eval-white)` background with `var(--bg)` text. Black side: `var(--eval-black)` background with `var(--text)` text and a `--border` ring.
- 10px bold text, 2px 5px padding, radius 8px.
- The value is memoized per node.

## 5. Tests

### 5.1 Vitest

**`src/route.test.ts`:** every `parseRoute` example in §4.1.

**`src/tree/format.test.ts`** (append):
- `mainLineLeaf` on a hand-built band returns the first-child-chain leaf.
- On a root-only band it returns `'root'`.
- On the real default band (JSON via import, like the existing data tests), the result is a leaf, and each step on its path is its parent's `children[0]`.

**`src/tree/material.test.ts`:**
- All three §4.5 examples, with FENs built by playing real moves with chess.js where practical.
- Order q r b n p.
- Kings ignored.
- A promotion position (an extra white queen and one fewer white pawn).
- Over every node fen in the real `italian.tree.json`: `score` equals the Σ difference recomputed independently.

### 5.2 Playwright

**Route migration (mechanical):** `page.goto('/')` becomes `page.goto('/#/italian')`, and `'/?seed=42'` becomes `'/?seed=42#/italian'`. These are the only edits to existing tests 1–15, except the ones listed below.

**Updated tests:**
- **Test 9:**
  - `.board-wrapper` width ≥ 630, and its left edge ≥ the `.tree-panel` right edge.
  - Eval-bar gap 0–12, with height equal to the board's ±2.
  - `.info-panel` top ≥ board bottom, and its left edge equals `.board-area`'s left ±2.
- **Test 11:** "Restart above the board's midpoint, inside `.info-column`" becomes "`drill-restart` is inside `.info-panel`, its top is ≥ the board's bottom, and its bottom is ≤ 900". The rest stays.
- **`.info-column`:** any remaining selector becomes `.info-panel`.

**New tests:**

16. **Landing:**
    - `/` shows `landing`, `brand` (text `Chess Tree`), `landing-title`, `cta-start`, `nav-start`, and exactly 3 `feature` cards.
    - `landing-demo` contains `eval-bar` and `[data-square]` squares.
    - `move-note-title` changes text at least twice within 5s.
    - Save `test-results/landing.png`.
17. **Navigation:**
    - Click `cta-start` → the hash is `#/italian`, the h1 shows `Italian Game`, and tree nodes render. `page.goBack()` → `landing` is visible.
    - Click `cta-start` again, then `brand-link` → `landing` is visible.
18. **Dark theme:**
    - On `/`: `body` background has alpha 1 and luminance < 0.05; a `feature` card has alpha 1 and luminance < 0.1.
    - On `/#/italian`, each of these has background alpha 1 and luminance < 0.1: `body`, `.app-header`, `.tree-panel`, `.react-flow`, the first `[data-testid=tree-node]`, `.move-note` and a step button.
    - On `/#/italian`, each of these has text-colour luminance > 0.5: `body`, the h1, `move-note-text`, and the `step-next` button's `color`.
    - `.react-flow` has class `dark`.
19. **Fits one screen, Explore:**
    - Click the node `root.children[0]` and wait for `aria-current` on the last move.
    - `document.documentElement.scrollHeight ≤ innerHeight + 1`, and `.board-wrapper` width ≥ 630.
    - Every `.info-panel > *` has `scrollWidth ≤ clientWidth`.
    - `step-prev`, `step-end` and `replay-branch` share a row (tops ±2), each right edge is ≤ its cell's right edge, and each bottom is ≤ 900.
    - **Longest note:** find the showable move whose note is longest and a node whose `lineMoves` contains it. Select that node, then step to that move. Assert that the `move-note` cell isn't scrolling (`scrollHeight ≤ clientHeight + 1`).
    - For a node with ≥ 13 line moves, the `aria-current` `line-move` box lies within the `line-moves` box.
20. **Fits one screen, Practice:**
    - On `/?seed=42#/italian`, check in three states: the start; after two wrong `d2→d4` moves (hint shown); and at `Line complete!` (play the seed-42 line, as test 4 does).
    - In each state: `scrollHeight ≤ innerHeight + 1`, every `.info-panel > *` has `scrollWidth ≤ clientWidth`, and the bottoms of `drill-restart`, `drill-next` and `move-note` are ≤ 900.
22. **Material:**
    - Pick from the data the first node (default band, `Object.keys` order) whose line has a position with `materialDiff(fen).score !== 0`. Select it (expand ancestors by clicking their toggles, or use `expand-all`), then wait for the branch replay to settle (`aria-current` on the last move), and click `line-move` nth(i), where i is the first index in its line with a nonzero score.
    - Assert `material-white`'s and `material-black`'s `data-score` match the score, and that their `material-icon` counts equal the summed counts in `materialDiff`.
    - The `material` column's right edge is ≤ `.study`'s right edge.
    - `step-start` → both `data-score` are `0` with no icons.
    - With `expand-all`, at least one `node-material` chip exists. Every chip's text and `data-side` match `materialDiff(node.fen)` for its node, and nodes with score 0 have no chip.
21. **Landing reduced motion:** with `emulateMedia({ reducedMotion: 'reduce' })` on `/`, `move-note-title` reads `Why <last move label>` immediately and is unchanged after 3s.

## 6. Stages

- [x] **A1 Routing:**
  - A test-writer writes `route.test.ts`, migrates the e2e routes and adds test 17 (red).
  - The executor implements `route.ts`, `Root`, `main.tsx`, `brand-link`, and `index.html`. A minimal `Landing` (`landing`, `brand`, `cta-start`, `nav-start`) is enough until A4.
- [x] **A2 Dark theme:**
  - A test-writer adds test 18 first.
  - The executor does tokens and all styles. Paste the §4.2 grep output, and read a screenshot.
- [x] **A3 Two-column layout:** a test-writer updates tests 9 and 11 and adds tests 19 and 20 first. The executor does the `.info-panel` restructure, the sizes and the auto-scroll.
- [x] **A4 Landing:** a test-writer appends the `mainLineLeaf` tests and adds tests 16 and 21 first. The executor builds `Landing`, `LandingDemo`, `StudyBoard size`, and the landing CSS.
- [x] **A5 Material:** a test-writer writes `material.test.ts` and e2e test 22 first. The executor builds `material.ts`, `MaterialColumn`, the `StudyBoard` integration and the `PositionNode` chip.
- [ ] **A6 Verify:**
  - Run `npm test`, lint, build, and `npm run e2e` (all 22 green).
  - Read `landing.png`, `explore.png` and `practice.png` and describe them.
  - Run the code-reviewer, then close out.
