# Chess Tree

Chess Tree — a single-page Vite + React + TS app (light theme; Inter + Instrument Serif via @fontsource; route view transitions in `src/route.ts`) that teaches openings for both sides: `OPENINGS` in `src/openings.ts` lists the White five (Italian, Ruy Lopez, Scotch, London, Queen's Gambit), then the Black menu of seven openings chosen on move 1 (against 1.e4: King's Pawn Game, Sicilian, French, Caro-Kann, Scandinavian; against 1.d4: Queen's Pawn Game, Dutch; ADR 0002), inside which White's openings such as the Italian are branches. A config may override tree parameters (`params`, merged with `TREE_PARAMS` by `treeParams()`): the Black openings set the rarity cutoff `minPathShare` to 0.02 (White keeps 0.05) so their lines still reach about move 7. Domain terms (opening, side, level, your move, reply, line) are in `CONTEXT.md`. `#/` is the landing (`src/components/Landing.tsx` + `src/landing/`): a sticky nav, a hero with a looping CSS-3D board (`HeroBoard`, upright pieces on `AnimatedBoard`), then a lazy `StoryBelowFold` chunk of scroll-revealed sections (`useInView` → `data-active`): §01 the branch tree (`treeLayout.ts` + `BranchTree`), §02 the engine board (the landing's only react-chessboard), §03 `PracticeDemo`, the openings strip and the footer. `#/learn/<id>` is the study app (`#/italian` is an alias); it follows your side: boards and mini boards face you, the eval bar fills your colour from the bottom (numbers and `aria-valuenow` stay White's view), material rows put the opponent on top, and a `side-chip` reads "as White" or "as Black". **Explore** is a 3-column grid: the top-down tree (`layoutBand(…, 'TB')`, zoom − % +, Expand/Collapse) | the 620 board with a precomputed Stockfish eval bar and the note card (`{move} — {opening}` + Main line badge) | the moves panel (material rows, opening, step icons, moves). The header has the band dropdown chip (`BandMenu`). **Practice** is focused and tree-less: you play your side on a 680 board (only your pieces can be clicked or dragged; the opponent's moves are played for you) while whole lines are picked by `src/practice/session.ts` (rounds over root replies, a retry queue for slipped lines, counters) and drilled with `startDrill(tree, band, leafId)`; Hint / Show move / Skip line, auto-advance after 2.2s, and Review this line back to Explore. `#/openings` (White) and `#/openings/black` (Black; a White/Black toggle switches) are the openings gallery (`src/gallery/`, its own lazy chunk): one opening per screen on a **three.js stage** (`src/gallery/stage/`: `Stage.ts` plays the band line (the trunk, plus your first move if the stats have one) with procedural pieces, then reply cards on curves, seen from your side; absolute-time tweens from the pure `stageTimeline`; full `dispose()`; a 2D fallback without WebGL; three never leaves this chunk), with stats beside it; ←/→, the dots, the arrows or a scroll step through. It is driven by `openings.stats.json` alone. Each opening's data lives in `src/data/<id>.{tree,evals,notes}.json` and loads lazily (`loadOpening` in `src/data/registry.ts`, provided via `OpeningDataContext`); `src/data/openings.stats.json` feeds the gallery and the landing. Pieces everywhere are react-chessboard's cburnett `defaultPieces` (the 3D cards serialize them to SVG). Specs/decisions in `docs/done/`: `opening-tree.*` (v1 tree, Explore/Practice), `study-board.*` (evals, notes), `engine-veto.*` (Stockfish overrides bad learner moves in `build-tree`), `branch-replay.*` (Explore animates a clicked branch), `app-shell.*` (landing, theme, material), `side-moves.*` (moves panel beside the board, note below), `multi-opening.*` (five openings, lazy data, learn routes, stats), `openings-gallery.*` (the first, CSS-3D gallery); `design-v2.*` (the light redesign: theme, study, Practice, three.js gallery, landing; `design-v2.inventory.md` maps the Claude Design export). Black side (tickets 01–08): `.scratch/black-side/`; Black's own openings (tickets 01–05): `.scratch/black-openings/` (spec + tickets; the issue tracker is local markdown, see `docs/agents/`). Status board: `docs/BACKLOG.md`; cross-feature decisions: `docs/decisions.md` (older) and `docs/adr/` (new ones).

## Commands

```sh
npm run dev          # Vite dev server
npm run build        # tsc -b (app + node + tools configs) && vite build
npm run lint         # oxlint
npm test             # vitest run (pure logic only)
npm run e2e          # Playwright, Chromium, dev server on :5199
# Data scripts take an optional opening id (`npm run build-tree -- ruy-lopez`); with none they process every opening
# (build-tree: all OPENINGS; the others: every opening whose tree file exists; build-stats: only AVAILABLE ones).
npm run build-tree   # regenerate src/data/<id>.tree.json from the Lichess explorer (needs LICHESS_API_KEY) + Stockfish veto of bad learner moves; then run build-evals and notes-todo
npm run build-evals  # Stockfish 19 evals (depth 20, 4 workers) → src/data/<id>.evals.json; only evaluates missing positions
npm run notes-todo   # JSONL (with openingId) of showable moves missing a note in src/data/<id>.notes.json, then `# <id>: n/m notes missing` per opening (`-- --all`: Markdown review tables)
npm run build-stats  # gallery stats (reach, W/D/L, shape, punish rate, branches) → src/data/openings.stats.json; needs LICHESS_API_KEY (explorer calls are cached)
```

## Conventions

- Libraries: `@xyflow/react` ^12 (CSS imported once in `main.tsx`), `chess.js` ^1.4, `react-chessboard` ^5 (single `options` prop; no `boardWidth` — size it with a wrapper div), `three` 0.186.1 (plain three, gallery chunk only), `@fontsource-variable/inter` + `@fontsource/instrument-serif` 5.3.0 (imported in `main.tsx`). Dev: `vitest`, `@playwright/test` (Chromium with `--use-angle=swiftshader`), `tsx`.
- Not allowed: dagre, CSS frameworks, state libraries, dotenv, React Testing Library, jsdom, react-three-fiber/drei, `react-dom/server`.
- Tests: Vitest covers pure logic only (`node` env, `*.test.ts` colocated with the module). UI behavior is Playwright in `e2e/*.spec.ts`, Chromium only.
- React: function components, named exports (except default-exported `App`). App state lives in `App` (`useState`/`useMemo`/`useRef`) and flows down as props. Reset local state with component `key`s, never by syncing in `useEffect`. React Flow `nodeTypes` must be a module-scope constant.
- CSS: plain CSS in `src/App.css`. Colours are tokens on `:root` only (no literals elsewhere in `App.css`); the one exception is `src/gallery/stage/colors.ts` (WebGL/canvas can't read CSS variables). Motion respects `prefers-reduced-motion`.
- Imports: extensionless relative imports everywhere (`src/`, `scripts/`, `e2e/`).
- Env: scripts load `.env.local` via `process.loadEnvFile('.env.local')` guarded by `existsSync`, then read `LICHESS_API_KEY`.

## Gotchas

- **Castling UCI:** Lichess `moves[].uci` encodes castling as king-takes-rook (`e1h1`, `e8h8`). Never store it — derive standard UCI by replaying `san` with chess.js.
- **`LICHESS_API_KEY` must never get a `VITE_` prefix** — Vite would inline it into the client bundle. Never print or commit `.env.local`.
- **tsconfigs:** `tsconfig.node.json` uses `nodenext` (only `vite.config.ts`) and rejects extensionless imports. `scripts/`, `e2e/` and `playwright.config.ts` are typechecked by `tsconfig.tools.json` (bundler resolution) instead.
- **UCI scores are from the side to move.** `scripts/stockfish.ts` flips them to White's view (`fen` side `b` → negate) for cp and mate alike; everything stored or displayed is White's view.
- **Never bundle Stockfish.** `stockfish@19.0.0` is a ~195 MB devDependency (GPL engine) used only by `build-evals`; only the numbers are committed. Never import `scripts/stockfish.ts` (or `stockfish`) from `src/`. Game-over positions return `bestmove (none)` (the client throws), so `build-evals` scores them with chess.js as `{ result }` instead.
- **scripts/e2e import `AVAILABLE` from `src/openings.ts`, never `src/data/registry.ts`** (the registry pulls in React and the per-opening JSON `import()`s; JSON imports in Playwright ESM aren't guaranteed). e2e reads data with `JSON.parse(readFileSync(new URL('../src/data/<id>.tree.json', import.meta.url), 'utf8'))`.
- **Adding an opening's data:** `AVAILABLE` lists only ids whose tree, evals AND notes files all exist (a unit test enforces it). Making one available = add it to `AVAILABLE`, add its three `<id>.*.d.json.ts` shims and its `loadOpening` case in `registry.ts`, then `npm run build-stats -- <id>`.
- **Trunks must be legal and must branch:** the data test wants ≥ 2 root children per band, which is why the Scotch trunk runs to 4.Nxd4. Black's own trunks end on Black's move (1.e4 c5), so White is to move at the root, the root has no first move, and its card reads "1…c5 · Start". The code still lets a root carry your first move, for future "as White" versions of Black's openings (ADR 0002): if you're to move after the trunk, the root carries your first move (`learnerMove`, picked per level), its position/ply/games are after it, and its children are the opponent's replies to it; `bandLine` (trunk + that move) is "the moves before the branches".

## Agent skills

### Issue tracker

Issues and specs live as local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` + `docs/adr/` at the repo root, created lazily. See `docs/agents/domain.md`.
