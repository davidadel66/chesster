# Chess Tree

Chess Tree — a single-page Vite + React + TS app (always-dark theme) that teaches the Italian Game. `#/` is the landing page, with a live demo board. `#/italian` is the study app: a tree canvas in a sidebar, plus a large study board with a precomputed Stockfish eval bar, material indicators, and one-sentence "why" notes underneath it. Specs/decisions in `docs/done/`: `opening-tree.*` (v1 tree, Explore/Practice), `study-board.*` (evals, notes), `engine-veto.*` (Stockfish overrides bad learner moves in `build-tree`), `branch-replay.*` (Explore animates a clicked branch), `app-shell.*` (landing, dark theme, material), `side-moves.*` (moves panel beside a 700px board, note below). Status board: `docs/BACKLOG.md`; cross-feature decisions: `docs/decisions.md`.

## Commands

```sh
npm run dev          # Vite dev server
npm run build        # tsc -b (app + node + tools configs) && vite build
npm run lint         # oxlint
npm test             # vitest run (pure logic only)
npm run e2e          # Playwright, Chromium, dev server on :5199
npm run build-tree   # regenerate src/data/italian.tree.json from the Lichess explorer (needs LICHESS_API_KEY) + Stockfish veto of bad learner moves; then run build-evals and notes-todo
npm run build-evals  # Stockfish 19 evals (depth 20, 4 workers) → src/data/italian.evals.json; only evaluates missing positions
npm run notes-todo   # JSONL of showable moves missing a note in src/data/italian.notes.json (`-- --all`: Markdown review table)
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
- **e2e must not import `src/data/tree.ts`** (JSON imports in Playwright ESM aren't guaranteed). Read the data with `JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8'))`.
