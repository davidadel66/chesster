# Chess Tree

Chess Tree — a single-page Vite + React + TS app (always-dark theme) that teaches five White openings: Italian, Ruy Lopez, Scotch, London and Queen's Gambit (`OPENINGS` in `src/openings.ts`). `#/` is the landing page, with a live demo board (Italian). `#/learn/<id>` is the study app (`#/italian` is an alias): a tree canvas in a sidebar, plus a large study board with a precomputed Stockfish eval bar, material indicators, and one-sentence "why" notes underneath it. `#/openings` is the openings gallery (`src/gallery/`, its own lazy chunk): one opening per screen, where a CSS-3D board (no three.js) plays the trunk, then flattens into the root of a two-level SVG reply tree (mini-board cards, then move pills), with stats beside it; ←/→, the arrows or a scroll step through. It is driven by `openings.stats.json` alone (FENs are replayed with chess.js; no tree/evals/notes JSON), and its phase timers come from the pure `galleryTimeline`. Each opening's data lives in `src/data/<id>.{tree,evals,notes}.json` and loads lazily (`loadOpening` in `src/data/registry.ts`, provided via `OpeningDataContext`); `src/data/openings.stats.json` feeds the gallery. Specs/decisions in `docs/done/`: `opening-tree.*` (v1 tree, Explore/Practice), `study-board.*` (evals, notes), `engine-veto.*` (Stockfish overrides bad learner moves in `build-tree`), `branch-replay.*` (Explore animates a clicked branch), `app-shell.*` (landing, dark theme, material), `side-moves.*` (moves panel beside a 700px board, note below), `multi-opening.*` (five openings, lazy data, learn routes, stats), `openings-gallery.*` (`#/openings`: CSS 3D board → 2D branching tree + stats). Status board: `docs/BACKLOG.md`; cross-feature decisions: `docs/decisions.md`.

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

- Libraries: `@xyflow/react` ^12 (CSS imported once in `main.tsx`), `chess.js` ^1.4, `react-chessboard` ^5 (single `options` prop; no `boardWidth` — size it with a wrapper div). Dev: `vitest`, `@playwright/test`, `tsx`.
- Not allowed: dagre, CSS frameworks, state libraries, dotenv, React Testing Library, jsdom.
- Tests: Vitest covers pure logic only (`node` env, `*.test.ts` colocated with the module). UI behavior is Playwright in `e2e/*.spec.ts`, Chromium only.
- React: function components, named exports (except default-exported `App`). App state lives in `App` (`useState`/`useMemo`/`useRef`) and flows down as props. Reset local state with component `key`s, never by syncing in `useEffect`. React Flow `nodeTypes` must be a module-scope constant.
- CSS: plain CSS in `src/App.css`.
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
- **Trunks must have odd length** (end on White's move, root has Black to move) and must branch: the data test wants ≥ 2 root children per band, which is why the Scotch trunk runs to 4.Nxd4.
