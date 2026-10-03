# Spec: opening-tree

A single-page web app that teaches one chess opening as a **branching tree on a pan/zoom canvas**. The v1 opening is the Italian Game, with the learner playing White.

- **Branching.** Each branch point is an opponent (Black) move. The learner's side gets exactly one recommended reply per position.
- **Data.** Move frequencies come from the Lichess opening explorer. A script **precomputes them once** into a committed JSON file, for **three rating bands**.
- **Two modes:**
  - **Explore:** click any node to study its line on a big board.
  - **Practice:** play the line as White. The app answers with Black moves picked by real-world frequency and checks your replies.

Status: [ ] = not started, [x] = done. The executor checks items off as they land.

---

## 1. Codebase context

Greenfield: the repo holds only `docs/` and a gitignored `.env.local` containing `LICHESS_API_KEY=lip_…`. There are no exemplar files or prior decisions; this spec sets the conventions.

### 1.1 Verified facts (spikes run 2026-10-03)

**Scaffold:** `npm create vite@latest <dir> -- --template react-ts --no-interactive` (create-vite 9.2.1).
- It runs without prompts and does **not** install or start anything.
- It produces:
  - Top level: `.gitignore`, `.oxlintrc.json`, `index.html`, `package.json` (`"type": "module"`), `README.md`, and `vite.config.ts`.
  - TS configs: `tsconfig.json` (references app and node), `tsconfig.app.json` (`moduleResolution: bundler`, `types: ["vite/client"]`, `include: ["src"]`) and `tsconfig.node.json` (`module: nodenext`, `types: ["node"]`, `include: ["vite.config.ts"]`).
  - `public/favicon.svg` and `public/icons.svg`.
  - In `src/`: `App.css`, `App.tsx`, `assets/`, `index.css` and `main.tsx`.
- Deps: react ^19.2.8, vite ^8.3, typescript ~6.0.2, oxlint ^1.81, @types/node ^24.
- Scripts: `dev`, `build` (`tsc -b && vite build`), `lint` (`oxlint`) and `preview`.

**Libraries:**
- `vitest` ^5's peer dependency allows vite ^8.
- `@dagrejs/dagre` ^3 works with a default import. **Not used**; see the decisions in §2.
- `react-chessboard` 5.12.1:
  - Squares render `data-square="<sq>"`.
  - Options include `onSquareClick({piece, square})`, `onPieceClick({piece, square})`, `onPieceDrop({piece, sourceSquare, targetSquare})`, `squareStyles`, `arrows: [{startSquare, endSquare, color}]`, `allowDragging`, `position` and `showNotation`.
  - `export const defaultPieces: Record<string, (props?) => JSX>` has keys like `'wP'`/`'bN'`. Each one returns an `<svg viewBox="0 0 45 45" width="100%" height="100%">`.
- `chess.js` ^1.4:
  - `move()` **throws** on an illegal move.
  - `move('e2e4')` works in the default non-strict mode.
  - `get(square)` returns `{color, type} | undefined`.

**Lichess explorer:** real authenticated calls returned 200 in about 0.36s.
- **Endpoint:** `GET https://explorer.lichess.org/lichess`. The header `Authorization: Bearer <token>` is **required**; without a token the response is **401 with an nginx HTML body**.
- **Rate limit:** about 20 requests/min per user (Lichess blog, 2026-03-03). On a 429, wait a full minute.
- **URL encoding:** URL-encoded commas (`%2C`) in `play`/`speeds`/`ratings` work.
- **Response:** `{white, draws, black, moves:[{uci, san, averageRating, white, draws, black, game, opening}], recentGames, topGames, opening:{eco,name}|null}`.
- **Castling:**
  - `moves[].uci` encodes castling as king-takes-rook (`e1h1`, `e8h8`), while `san` is `O-O`.
  - The `play` param accepts **both** `e1g1` and `e1h1`, with identical results.
  - → **Never store Lichess's `uci`**; derive standard UCI by replaying `san` with chess.js.
- **Opening names:** the root position after `3.Bc4` at 1400–1800 has `opening: {eco:'C50', name:'Italian Game'}`. Per-move `opening` is often non-null near the root and null deeper.
- **Rating filter:** the `ratings` buckets are lower bounds from {0,1000,1200,1400,1600,1800,2000,2200,2500}, and they filter on the players' *average* rating.

**Real data point** (1400–1800):
- Black's replies to `3.Bc4`: Bc5 33.0%, Nf6 28.8%, h6 16.7%, d6 7.0%, Nd4 5.3%, Be7 3.4%.
- After `3…Nd4`, White's replies: Nxd4 40.9% (White scores 56.9%) and **Nxe5 21.8% (scores 23.3%, a known trap)**. That's why the learner-reply rule in §4.3 has a score floor.

### 1.2 Conventions

- **Libraries:**
  - `@xyflow/react` ^12. Import its CSS once in `main.tsx` with `import '@xyflow/react/dist/style.css'`.
  - `chess.js` ^1.4 and `react-chessboard` ^5. **The v5 API takes a single `options` prop**; there's no `boardWidth`, so size the board with a wrapper div.
  - dev: `vitest` ^5, `@playwright/test` ^1.63 and `tsx`.
  - No dagre, no CSS framework, no state library, no dotenv, and no React Testing Library or jsdom.
- **Tests:**
  - Vitest covers **pure logic only**, in the `node` environment, with `*.test.ts` files colocated next to their module.
  - UI behavior is tested with Playwright in `e2e/*.spec.ts`, on Chromium only.
- **React:**
  - Function components and named exports, except `App` (default export).
  - App state lives in `App` via `useState`/`useMemo`/`useRef`, passed down as props.
  - Use component `key`s to reset local state; don't sync state in a `useEffect`.
  - React Flow `nodeTypes` must be a **module-scope constant**.
- **CSS:** plain CSS in `src/App.css`.
- **Imports:**
  - `src/` uses extensionless relative imports (bundler resolution).
  - `scripts/` and `e2e/` import from `src/` the same way (run through `tsx`/Playwright and typechecked by `tsconfig.tools.json`; see 4.0).
- **Env:**
  - Scripts load `.env.local` with `process.loadEnvFile('.env.local')`, guarded by `existsSync`, then read `LICHESS_API_KEY`.
  - **Never** give it a `VITE_` prefix, because Vite would put it in the client bundle.

## 2. Product decisions (one-line why each)

| Decision | Why |
|---|---|
| Only opponent (Black) moves branch; the learner gets one reply per position | Teaches one repertoire; keeps the tree small |
| Learner reply = the **most-played** move among those scoring ≥ **45%** for White (fallback: most-played) | "Most likely" is the product's premise, but amateur-popular traps (3…Nd4 4.Nxe5?, 23%) must not be taught |
| Precompute data offline into `src/data/italian.tree.json` (committed) | Explorer needs auth + 20 req/min; learners need no login, instant load |
| Three bands, each its own tree: Under 1400 `[0,1000,1200]`, 1400–1800 `[1400,1600]`, 1800+ `[1800,2000,2200,2500]`; default 1400–1800 | Opponent choices differ by level; 3 bands keep fetch time tolerable |
| Speeds `blitz,rapid,classical` | Bullet is noisy; correspondence is engine-driven |
| Tree root = the position after the trunk `1.e4 e5 2.Nf3 Nc6 3.Bc4` | Earlier Black deviations aren't the Italian |
| One canvas node = "opponent plays X → learner answers Y" | Halves node count; reads like the lesson |
| Pure tree, no transposition merging | Simpler; transpositions are rare within 6 levels |
| Pruning (tunable): keep child if share ≥ 5%, max 5 children; expand only if path share ≥ 5%, ≥ 300 games, depth < 6 | Targets roughly 15–150 nodes per band: a readable board, about 10 min of API time per band |
| **Custom tidy-tree layout** (no dagre): x by depth, leaves stacked in DFS order, parents centered | Guarantees "most popular line on top" and no overlaps; dagre's crossing minimization doesn't |
| **Progressive disclosure** (added after S6; David chose it 2026-10-03): the canvas opens with only the root + its children; clicking a node reveals its replies; "Expand all" shows the full board | With ~40 leaves the full board fits only at ~0.08 zoom (20px nodes), which is unreadable. Expanding on click keeps every view readable, and the full board stays one button away |
| Practice picks opponent moves weighted by share; RNG seedable via `?seed=<int>` | Real frequency is the point; seed makes e2e deterministic |

## 3. Out of scope (do not build)

- **Content:**
  - Other openings, or playing as Black (`learner` is fixed to `'white'`).
  - Engine evals, W/D/L stats in the UI, and written explanations. The only text is Lichess opening names.
- **Data:**
  - Live explorer calls from the browser, Lichess login, and any backend.
  - Transposition merging.
  - CLI flags for `build-tree`.
- **Progress:** persistence, spaced repetition, accounts, localStorage, and in-memory progress counters ("3/40 lines").
- **Practice:**
  - Takeback/undo, board flip, and starting practice from the selected node.
  - **Practice always starts from move 1 over the whole band and ignores `selectedNodeId`.**
- **Canvas:** search, `<MiniMap/>`, draggable nodes, animated node transitions, and remembering expansion state across band switches or reloads.
- **Platform:**
  - Mobile/responsive layout; target desktop ≥ 1200px wide.
  - Deployment.
  - React component unit tests.

## 4. Files and interfaces

```
.gitignore              template's + .env.local, scripts/.cache, test-results, playwright-report
CLAUDE.md               build/run/test commands, conventions (§1.2), gotchas — lean
index.html              <title>Italian Game</title>
package.json            scripts: dev, build, lint, preview (template) + test: "vitest run", e2e: "playwright test", build-tree: "tsx scripts/build-tree.ts"
vite.config.ts          `/// <reference types="vitest/config" />` + test: { environment: 'node', include: ['src/**/*.test.ts','scripts/**/*.test.ts'], passWithNoTests: true }
playwright.config.ts    testDir: 'e2e'; projects: chromium only; use: { baseURL: 'http://localhost:5199', viewport: { width: 1440, height: 900 } };
                        webServer: { command: 'npm run dev -- --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: !process.env.CI }
tsconfig.app.json       add "resolveJsonModule": true
tsconfig.tools.json     NEW (see 4.0); tsconfig.json gains a reference to it
src/openings.ts         opening + band + tree-param constants
src/tree/types.ts       shared data types
src/tree/build.ts       buildBandTree / buildOpeningTree (pure; depends on ExplorerClient + chess.js only)
src/tree/format.ts      moveLabel, formatLine, formatPercent, uciToSan, sanLine, lineMoves
src/layout.ts           layoutBand, expandPath, expandAll (tidy tree over visible nodes → React Flow nodes/edges)
src/drill.ts            practice state machine + mulberry32
src/data/italian.tree.json   generated by build-tree; committed
src/data/tree.ts        hand-written in S3: `import treeJson from './italian.tree.json'; export const TREE = treeJson as OpeningTree;`
src/App.tsx, src/App.css, src/main.tsx
src/components/TreeCanvas.tsx, PositionNode.tsx, MiniBoard.tsx, BandSwitcher.tsx, ModeToggle.tsx, ExplorePanel.tsx, PracticePanel.tsx, treeActions.ts
scripts/explorer-http.ts     createHttpExplorer, explorerUrl (Node-only)
scripts/build-tree.ts        CLI entry
e2e/app.spec.ts
```

Template cleanup:
- Delete `src/index.css` and its import, `src/assets/`, `public/icons.svg` and `README.md`. Keep `public/favicon.svg`.
- Replace the template's `App.tsx`/`App.css` content entirely.
- `App.css` sets `html, body, #root { height: 100%; margin: 0 }`.

### 4.0 `tsconfig.tools.json`

Typechecks `scripts/**/*.ts`, `e2e/**/*.ts` and `playwright.config.ts`. The template's node config uses `nodenext`, which rejects the extensionless imports into `src/`.
- `compilerOptions`:
  - `target`/`lib`: `ES2023`.
  - `module: "esnext"` and `moduleResolution: "bundler"`.
  - `types: ["node"]`.
  - `resolveJsonModule: true`, `allowImportingTsExtensions: true`, `noEmit: true` and `skipLibCheck: true`.
  - `verbatimModuleSyntax: true` and `erasableSyntaxOnly: true`.
  - `tsBuildInfoFile: "./node_modules/.tmp/tsconfig.tools.tsbuildinfo"`.
- Add `{ "path": "./tsconfig.tools.json" }` to the `references` in `tsconfig.json`.

**e2e must not import `src/data/tree.ts`.** JSON imports in Playwright ESM aren't guaranteed. Instead, e2e reads the data with `JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree`.

### 4.1 `src/openings.ts`

```ts
export interface OpeningConfig { id: string; name: string; learner: 'white'; trunk: string[] } // standard UCI from the initial position
export const ITALIAN: OpeningConfig = { id: 'italian', name: 'Italian Game', learner: 'white', trunk: ['e2e4','e7e5','g1f3','b8c6','f1c4'] };

export type BandId = 'u1400' | '1400-1800' | '1800plus';
export interface BandConfig { id: BandId; label: string; ratings: number[] }
export const BANDS: BandConfig[] = [
  { id: 'u1400',     label: 'Under 1400', ratings: [0, 1000, 1200] },
  { id: '1400-1800', label: '1400–1800',  ratings: [1400, 1600] },
  { id: '1800plus',  label: '1800+',      ratings: [1800, 2000, 2200, 2500] },
];
export const DEFAULT_BAND: BandId = '1400-1800';
export const SPEEDS = ['blitz', 'rapid', 'classical'];

export interface TreeParams { minShare: number; maxChildren: number; minPathShare: number; minGames: number; maxDepth: number; minLearnerScore: number }
export const TREE_PARAMS: TreeParams = { minShare: 0.05, maxChildren: 5, minPathShare: 0.05, minGames: 300, maxDepth: 6, minLearnerScore: 0.45 };
```

### 4.2 `src/tree/types.ts`

```ts
import type { BandId, TreeParams } from '../openings';
export interface Opening { eco: string; name: string }
export interface ExplorerMove { uci: string; san: string; white: number; draws: number; black: number; opening?: Opening | null }
export interface ExplorerPosition { white: number; draws: number; black: number; moves: ExplorerMove[]; opening: Opening | null }
export interface ExplorerClient { position(play: string[], ratings: number[]): Promise<ExplorerPosition> } // play = standard UCI path from the initial position

export interface OpponentMove { san: string; uci: string; share: number; games: number }
export interface LearnerMove  { san: string; uci: string; games: number }
export interface TreeNode {
  id: string;               // 'root', or the post-trunk standard-UCI path joined by '.', e.g. 'g8f6.d2d3.f8c5.c2c3'
  parentId: string | null;  // null only for root
  depth: number;            // root 0, its children 1, ...
  ply: number;              // half-moves from the initial position to `fen`
  fen: string;              // chess.js fen() after this node's moves (after learnerMove if present, else after opponentMove)
  opponentMove: OpponentMove | null; // null only for root
  learnerMove: LearnerMove | null;   // null for root, and when the reply position had < minGames games or no moves
  pathShare: number;        // root 1; child = parent.pathShare * opponentMove.share
  games: number;            // root: total games in the root position; others: opponentMove.games
  opening: Opening | null;  // most specific name known (see 4.3)
  children: string[];       // child ids, ordered by opponentMove.games descending
}
export interface BandTree { bandId: BandId; label: string; ratings: number[]; rootId: 'root'; nodes: Record<string, TreeNode> }
export interface OpeningTree {
  openingId: string; name: string; learner: 'white';
  trunk: string[]; trunkSan: string[];   // ['e4','e5','Nf3','Nc6','Bc4']
  speeds: string[]; params: TreeParams; generatedAt: string; // ISO timestamp (changes on every build-tree run; that git diff is expected)
  bands: BandTree[];                     // in BANDS order
}
```

### 4.3 `src/tree/build.ts`: the algorithm

```ts
export async function buildBandTree(opening: OpeningConfig, band: BandConfig, client: ExplorerClient, params: TreeParams): Promise<BandTree>
export async function buildOpeningTree(opening: OpeningConfig, bands: BandConfig[], client: ExplorerClient, params: TreeParams, speeds: string[], log?: (msg: string) => void): Promise<OpeningTree>
```

**Notation:**
- `total(p) = p.white + p.draws + p.black` and `games(m) = m.white + m.draws + m.black`.
- `learnerScore(m) = (m.white + m.draws / 2) / games(m)`, from White's perspective.

If chess.js rejects a SAN returned by Lichess, let the error throw; don't catch it.

**Root**
1. Replay `opening.trunk` with chess.js. This gives `trunkSan` and the root `fen`; `ply = trunk.length`.
2. `rootPos = await client.position(trunk, band.ratings)`.
3. Root fields: `id 'root'`, `parentId null`, `depth 0`, `pathShare 1`, `games = total(rootPos)`, `opening = rootPos.opening`, `opponentMove = learnerMove = null`.
4. Then call `expand(root, trunk, rootPos)`.

**`expand(node, nodePath, pos)`**
- **Inputs:**
  - `nodePath` is the standard-UCI path from the initial position to `node.fen`.
  - `pos` is the explorer data for `node.fen`, with the opponent to move.
- **Stop condition:** if `node.depth >= maxDepth` or `total(pos) < minGames`, the node becomes a leaf with `children = []`. Stop.
- **Pick candidates:**
  1. Sort `pos.moves` by `games(m)` descending, keeping the original order on ties.
  2. Set `share = games(m) / total(pos)`.
  3. Keep the moves with `share >= minShare`, then take the first `maxChildren`.
- **Build a child for each kept move `m`, in order:**
  1. Play `m.san` on `node.fen` with chess.js and set `oppUci = from + to + (promotion ?? '')`. **Never use `m.uci`.**
  2. Call `replyPos = await client.position([...nodePath, oppUci], band.ratings)`.
  3. Set `opponentMove = { san: <chess.js san>, uci: oppUci, share, games: games(m) }`, `pathShare = node.pathShare * share`, `games = games(m)`, `depth = node.depth + 1` and `parentId = node.id`.
  4. Let `prefix = node.id === 'root' ? '' : node.id + '.'`.
  5. **If `total(replyPos) < minGames` or `replyPos.moves` is empty:**
     - The child is a leaf with `learnerMove = null`.
     - `fen` is the position after `oppUci`, `ply = node.ply + 1`, and `id = prefix + oppUci`.
     - `opening = replyPos.opening ?? node.opening`.
  6. **Otherwise, set the learner reply:**
     1. Let `qualified` = the `replyPos.moves` with `learnerScore >= minLearnerScore`. Take `r` = the move with maximum `games` among `qualified`, or among all of `replyPos.moves` if `qualified` is empty. Ties go to the first in the original order.
     2. Play `r.san`, giving `learnUci` (standard).
     3. Set `learnerMove = { san, uci: learnUci, games: games(r) }`, `fen` = the position after both moves, `ply = node.ply + 2` and `id = prefix + oppUci + '.' + learnUci`.
     4. **Expand the child if `child.pathShare >= minPathShare` and `child.depth < maxDepth`:**
        1. Set `childPath = [...nodePath, oppUci, learnUci]`.
        2. Call `nextPos = await client.position(childPath, band.ratings)`.
        3. Set `opening = nextPos.opening ?? replyPos.opening ?? node.opening`.
        4. Call `expand(child, childPath, nextPos)` depth-first, before the next sibling.
     5. **Otherwise** the child is a leaf (`children = []`), with `opening = replyPos.opening ?? node.opening`. No further call is made.
- **Order:** append each child's id to `node.children` in kept order.

Client calls are strictly sequential (each `await` completes before the next call).

**`buildOpeningTree`:**
- Before each band, call `log?.(\`Building band ${band.label}…\`)`. After it, call `log?.(\`${band.label}: <nodes> nodes, <leaves> leaves, max depth <d>\`)`.
- It builds the bands in order and returns `{ openingId: opening.id, name: opening.name, learner, trunk, trunkSan, speeds, params, generatedAt: new Date().toISOString(), bands }`.

### 4.4 `scripts/explorer-http.ts`

```ts
export interface HttpExplorerOptions {
  token: string; speeds: string[];
  fetch?: (url: string, init: { headers: Record<string, string> }) => Promise<Response>; // default globalThis.fetch
  sleep?: (ms: number) => Promise<void>;      // default setTimeout promise
  now?: () => number;                         // default Date.now
  cacheDir?: string | null;                   // default null (no cache)
  minIntervalMs?: number;                     // default 3100
  retryWaitMs?: number;                       // default 61000
  maxAttempts?: number;                       // default 5
  onRequest?: (info: { play: string[]; cached: boolean }) => void;
}
export function explorerUrl(play: string[], ratings: number[], speeds: string[]): string
export function createHttpExplorer(opts: HttpExplorerOptions): ExplorerClient
```

**`explorerUrl`** builds `https://explorer.lichess.org/lichess` with these URLSearchParams:
- `variant=standard`
- `speeds` and `ratings`, each a comma-join of its list
- `moves=12`
- `topGames=0`
- `recentGames=0`
- `play`, a comma-join of the list

Tests read values through `new URL(u).searchParams` and never compare the raw string.

**`position(play, ratings)`:**
1. **Cache:**
   - Applies only if `cacheDir` is set. The cache file is `<cacheDir>/<sha1(url) hex>.json`.
   - If the file exists **and parses as JSON**, call `onRequest({play, cached: true})` and return it, with no fetch and no sleep.
   - A file that fails to parse counts as a miss.
2. **Network attempt loop:** for attempt = 1, 2, …
   1. **Throttle:** if a previous network request was made by this client, `wait = minIntervalMs - (now() - lastRequestStart)`; call `sleep(wait)` if `wait > 0`. Every attempt goes through this, including retries.
   2. Record `lastRequestStart = now()`.
   3. `res = await fetch(url, { headers: { Authorization: \`Bearer ${token}\`, Accept: 'application/json' } })`. A rejected fetch propagates, with no retry.
   4. Handle the status:
      - **200:** parse `await res.json()`. If `cacheDir` is set, write it (`mkdir -p` first) to `<file>.tmp`, then `rename` it to `<file>`. Call `onRequest({play, cached: false})` and return it.
      - **401:** throw an `Error` whose message contains `LICHESS_API_KEY` (e.g. `Explorer returned 401 — LICHESS_API_KEY missing or invalid`). Don't read the body as JSON.
      - **429:** if `attempt < maxAttempts`, call `sleep(retryWaitMs)` and loop. Otherwise throw an `Error` containing `rate limited`, with no final sleep.
        - With the default `maxAttempts` of 5, that's 5 fetches and 4 retry sleeps, then the throw.
      - **Anything else:** throw an `Error` containing the numeric status.
3. The token never appears in any thrown message, log or `onRequest` payload.

**Test fake contract:**
- Clock: `let t = 0; now = () => t; sleep = async ms => { sleeps.push(ms); t += ms }`.
- `fetch` is a function recording `(url, init)` and returning `new Response(body, { status })`.
- Under this contract:
  - **429 then 200:** sleeps are `[61000]`. After the retry sleep, `t` has advanced 61000 ≥ 3100, so no throttle sleep follows.
  - **Two back-to-back 200 calls with no clock advance:** sleeps are `[3100]`.
  - **The same, with `t += 1000` between the calls:** sleeps are `[2100]`.

### 4.5 `scripts/build-tree.ts` (CLI, `npm run build-tree`)

1. If `.env.local` exists, `process.loadEnvFile('.env.local')`. Read `process.env.LICHESS_API_KEY`.
   - If it's missing or empty, print `Set LICHESS_API_KEY in .env.local — create a token at https://lichess.org/account/oauth/token (no scopes needed)` to stderr and `process.exit(1)`.
2. Create the client with `createHttpExplorer({ token, speeds: SPEEDS, cacheDir: 'scripts/.cache', onRequest })`.
   - `onRequest` keeps a running count `n` of all requests and prints `#<n> <cache|net> <play.length> plies`.
3. Build with `tree = await buildOpeningTree(ITALIAN, BANDS, client, TREE_PARAMS, SPEEDS, console.log)`.
4. Write `src/data/italian.tree.json` as `JSON.stringify(tree, null, 2) + '\n'`.

Re-running is resumable thanks to the cache.

### 4.6 `src/tree/format.ts`

```ts
export function moveLabel(plyBefore: number, san: string): string
export function formatLine(sans: string[], startPly?: number): string // startPly defaults to 0
export function formatPercent(share: number): string
export function uciToSan(fen: string, uci: string): string
export function sanLine(uciMoves: string[]): string[]            // replays from the initial position
export function lineMoves(tree: OpeningTree, band: BandTree, nodeId: string): { san: string; uci: string; fen: string }[]
```

- **`moveLabel`:** `plyBefore` is the number of half-moves already played. Even → `${plyBefore/2+1}.${san}`; odd → `${(plyBefore+1)/2}…${san}`, using the Unicode `…` (U+2026).
  - `moveLabel(0,'e4')` = `'1.e4'`, `moveLabel(4,'Bc4')` = `'3.Bc4'`, `moveLabel(5,'Nf6')` = `'3…Nf6'`.
- **`formatLine`:** move numbers appear only before White moves, plus on the first move if it's Black's. Space-separated.
  - `formatLine(['e4','e5','Nf3','Nc6','Bc4'])` = `'1.e4 e5 2.Nf3 Nc6 3.Bc4'`.
  - `formatLine(['Nf6','d3'], 5)` = `'3…Nf6 4.d3'`.
  - `formatLine([])` = `''`.
- **`formatPercent`:** `Math.round(share*100) + '%'`, or `'<1%'` when that rounds to 0.
  - `formatPercent(0.4249)` = `'42%'`, `formatPercent(1)` = `'100%'`, `formatPercent(0.004)` = `'<1%'`.
- **`uciToSan`:** returns the SAN of a UCI move on a FEN, and throws on an illegal move.
  - `uciToSan(<start fen>, 'g1f3')` = `'Nf3'`.
- **`sanLine`:** `sanLine(['e2e4','e7e5'])` = `['e4','e5']`.
- **`lineMoves`:** returns the full line from the initial position.
  - It lists the trunk moves, then for each node on the path from the root's child down to `nodeId`, its `opponentMove` then its `learnerMove` (if present).
  - `fen` is the position after that move.
  - `lineMoves(…, 'root')` has length 5.
  - It throws `Error` on an unknown `nodeId`.

### 4.7 `src/layout.ts`

```ts
export const NODE_WIDTH = 168; export const NODE_HEIGHT = 216;
export const RANK_GAP = 80;   // horizontal gap between depths
export const SLOT_GAP = 24;   // vertical gap between leaf slots
export type PositionNodeData = { treeNode: TreeNode; expanded: boolean };
export type PositionFlowNode = Node<PositionNodeData, 'position'>;
export function layoutBand(band: BandTree, expanded?: ReadonlySet<string>): { nodes: PositionFlowNode[]; edges: Edge[] }
export function expandPath(band: BandTree, expanded: ReadonlySet<string>, nodeId: string): Set<string>
export function expandAll(band: BandTree): Set<string>
```

**Visibility (progressive disclosure):**
- If `expanded` is omitted, every node is visible. This is the original S4 behaviour, and the existing tests rely on it.
- If it's given:
  - The root is always visible.
  - Any other node is visible iff its parent is visible **and** its parent's id is in `expanded`.
  - Ids in `expanded` that belong to invisible nodes, or to nodes without children, have no effect.
- The layout runs over **visible nodes only**. A visible node whose children are hidden is laid out as a leaf, so it takes a slot.
- **`data.expanded`:** `true` iff the node has ≥ 1 child and its children are visible. With `expanded` omitted, that means every node that has children.
- **Size fields:** every flow node also carries `width: NODE_WIDTH` and `height: NODE_HEIGHT`, which avoids React Flow's hidden-until-measured flash. (`fitView` itself is queued by React Flow 12 until nodes are measured.)

**`expandPath(band, expanded, nodeId)`:** returns a **new** Set: `expanded` plus every ancestor id of `nodeId`, from its parent up to `'root'`.
- `nodeId` itself is not added.
- For `'root'` it returns a copy of `expanded`.
- It throws `Error` on an unknown `nodeId` and never mutates its input.

**`expandAll(band)`:** returns a new Set of every node id with ≥ 1 child.

**Tidy-tree algorithm** (no library):
1. Walk the **visible** tree depth-first from the root, visiting visible children in `children` order.
2. Each **leaf** takes the next slot index `k` (0, 1, 2…), with `y = k * (NODE_HEIGHT + SLOT_GAP)`.
3. Each **internal node** gets `y = (y of its first child + y of its last child) / 2`.
4. Every node gets `x = depth * (NODE_WIDTH + RANK_GAP)`.
5. `position` is the top-left `{x, y}`.

**Flow nodes:**
- `id` is the tree-node id, with `type: 'position'`, `data: { treeNode, expanded }`, `width`/`height` (see above), `sourcePosition: Position.Right` and `targetPosition: Position.Left`.
- They're returned in DFS order, so the root comes first.

**Edges:** one per parent→child, with `id: \`${parentId}->${childId}\``, `source`, `target` and `type: 'smoothstep'`. Plus `data: { share }` and `style: { strokeWidth: 1 + 5 * share }`, both using the child's `opponentMove.share`.

**Guarantees** (all tested, and they hold for the visible set whether or not `expanded` is given):
- There is one flow node per **visible** tree node, and `edges.length === nodes.length - 1`. Edges connect only visible nodes.
- Every child's `x` is greater than its parent's `x`.
- Siblings' `y` values strictly increase in `children` order.
- No two node rectangles (`NODE_WIDTH × NODE_HEIGHT`) overlap.

### 4.8 `src/drill.ts`

```ts
export type Rng = () => number; // [0,1)
export function mulberry32(seed: number): Rng
export type DrillStatus = 'your-move' | 'opponent-to-move' | 'complete';
export interface DrillState {
  trunk: string[]; band: BandTree;
  fen: string; moves: string[];      // standard UCI moves played so far from the initial position
  nodeId: string | null;             // null while inside the trunk; 'root' once the trunk is complete; then the current node
  status: DrillStatus;
  wrongAttempts: number;             // wrong legal attempts at the current expected move
  lastResult: 'correct' | 'wrong' | 'illegal' | null;
}
export function startDrill(tree: OpeningTree, band: BandTree): DrillState
export function expectedMove(state: DrillState): string | null
export function submitMove(state: DrillState, uci: string): DrillState
export function playOpponentMove(state: DrillState, rng: Rng): DrillState
```

All functions are pure: they return new objects and never mutate their input.

**`startDrill`:** initial position, `moves: []`, `nodeId: null`, `status: 'your-move'`, `wrongAttempts: 0`, `lastResult: null`.

**`expectedMove`:**
- Returns `null` unless `status === 'your-move'`.
- Inside the trunk (`moves.length < trunk.length`): returns `trunk[moves.length]`.
- Otherwise: returns `band.nodes[nodeId].learnerMove.uci`.

**`submitMove`:**
- If `status !== 'your-move'`: returns the input state unchanged.
- If chess.js throws on `uci` at `fen` (illegal): `{...state, lastResult: 'illegal'}`.
- If it's legal but `!== expectedMove`: `wrongAttempts + 1`, `lastResult: 'wrong'`, and `fen`/`moves` stay unchanged.
- If it's correct: apply the move, set `wrongAttempts: 0` and `lastResult: 'correct'`. Then:
  - **The trunk just completed** (`moves.length === trunk.length` after the move): `nodeId = 'root'`, and `status = root.children.length ? 'opponent-to-move' : 'complete'`.
  - **Still inside the trunk:** `status: 'opponent-to-move'`.
  - **In the tree:** `status = band.nodes[nodeId].children.length ? 'opponent-to-move' : 'complete'`.

**`playOpponentMove`:**
- If `status !== 'opponent-to-move'`: returns the input state unchanged and does **not** call `rng`.
- **Inside the trunk:** play `trunk[moves.length]` without calling `rng`, then `status: 'your-move'`.
- **In the tree:**
  1. Let `const r = rng() * S`, where `S` is the sum of the children's `opponentMove.share`. That's exactly **one** `rng` call.
  2. Pick the first child, in `children` order, whose cumulative share is `> r`. If none qualifies due to float rounding, pick the last child.
  3. Play its `opponentMove.uci`, then set `nodeId = child.id`, `wrongAttempts: 0` and `status = child.learnerMove ? 'your-move' : 'complete'`.
- `lastResult` is unchanged in every case.

**`mulberry32`:** the standard 32-bit mulberry32, returning `((t ^ t >>> 14) >>> 0) / 4294967296`. The same seed gives the same sequence, and every value is in `[0,1)`.

### 4.9 UI

**Layout:** full-viewport flex column.
- **Header:**
  - `<h1>Italian Game</h1>` plus `formatLine(TREE.trunkSan)`.
  - `BandSwitcher`: three buttons `data-testid="band-<bandId>"` labelled with the band label. The active one has `aria-pressed="true"`, the others `"false"`.
  - `ModeToggle`: buttons `data-testid="mode-explore"` (`Explore`) and `data-testid="mode-practice"` (`Practice`), with the same `aria-pressed` treatment. The default is Explore.
- **Body:** flex row with `TreeCanvas` (flex 1, full height) and a 400px side panel showing `ExplorePanel` or `PracticePanel`.

**`App` state:** `bandId` (default `DEFAULT_BAND`), `mode`, `selectedNodeId` (default `'root'`), `drill: DrillState`, and `rngRef`.
- **`rngRef`:** created once.
  - When `Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)` is a finite number, use `mulberry32(seed)`.
  - Otherwise use `Math.random`.
- **Band change:** `selectedNodeId = 'root'`, and `drill = startDrill(TREE, newBand)`. `rngRef` is unchanged.
- **Mode change:** `drill = startDrill(TREE, band)`, and `selectedNodeId` is unchanged.
- **Rendering:**
  - `<TreeCanvas key={bandId} …>` re-mounts it so `fitView` re-runs.
  - `<ExplorePanel key={\`${bandId}:${selectedNodeId}\`} …>` resets its cursor; no syncing effect.

**Expansion state** (added for progressive disclosure, in `App`):
- **State:**
  - `expanded: Set<string>`, initially `new Set(['root'])`.
  - `focus: { ids: string[]; seq: number }`, initially `{ ids: ['root', ...root.children], seq: 0 }`.
  - `focusOn(ids)` sets `focus = { ids, seq: focus.seq + 1 }`. Every viewport move goes through it, so re-focusing the same ids still glides.
- **Resets:**
  - A band change resets `expanded` to `{'root'}` and calls `focusOn(['root', ...newRoot.children])`.
  - A mode change keeps `expanded` and calls `focusOn(['root', ...root.children])`; the drill restarts at the root.
- **Active node:** the existing `activeNodeId`, which is `selectedNodeId` in Explore and `drill.nodeId ?? 'root'` in Practice.
- **Visible set:** `visibleExpanded = useMemo(() => expandPath(band, expanded, activeNodeId), …)`, passed to `TreeCanvas`.
  - The active node is therefore always visible; in Practice, the drill's path auto-reveals.
  - It's derived, not written back into `expanded`.
- **Handlers** (plain functions in `App`, the same in both modes unless noted; Set updates create a new Set):
  - **`select(id)`** (`onNodeClick`, Explore only): `setSelectedNodeId(id)`.
    - If the node has children, add `id` to `expanded` and `focusOn([id, ...children])`.
    - A leaf click doesn't move the viewport.
  - **`toggle(id)`** (the node's `+`/`−` button): branches on what the user **sees**, i.e. `visibleExpanded.has(id)`.
    - **Shown expanded:**
      - Remove `id` from `expanded` and `focusOn([id])`.
      - If `selectedNodeId` is a strict descendant of `id`, set `selectedNodeId = id`. Otherwise `expandPath` would immediately re-reveal it.
      - In Practice, ancestors of the current drill node stay visible regardless, because they're derived from `drill.nodeId`, so collapsing one has no visible effect. That's intended.
    - **Shown collapsed:** add `id` and `focusOn([id, ...children])`.
  - **`expandAllNodes()`:** `expanded = expandAll(band)` and `focusOn(all node ids)`.
  - **`collapseAll()`:** `expanded = new Set(['root'])`, `selectedNodeId = 'root'` and `focusOn(['root', ...root.children])`.
  - **`updateDrill(next)`:** this replaces the raw `setDrill` passed to `PracticePanel`, with the same `(next: DrillState) => void` signature.
    - It calls `setDrill(next)`.
    - When `next.nodeId !== null && next.nodeId !== drill.nodeId`, it also calls `focusOn([next.nodeId, ...(expanded.has(next.nodeId) ? children of next.nodeId : [])])`.
    - This is event-driven, with no syncing effect, and replaces the old "no auto-pan" fence.

**`TreeCanvas`** (props: `band`, `activeNodeId`, `expanded: ReadonlySet<string>`, `focus: { ids: string[]; seq: number }`, `onSelect?`, `onToggle`, `onExpandAll`, `onCollapseAll`) renders `<ReactFlow>` inside a container of explicit 100% height:
- **Provider:** the exported `TreeCanvas` wraps an inner component in `<ReactFlowProvider>`, so the inner one can call `useReactFlow()`.
- **Nodes and edges:** taken from `useMemo(() => layoutBand(band, expanded), [band, expanded])`, then mapped to add className `is-selected` to the active node and `is-on-path` to its ancestors (excluding itself). Edges along the path from the root to the active node (including the edge into it) also get `is-on-path`.
- **Node types:** `nodeTypes={nodeTypes}`, where `const nodeTypes = { position: PositionNode }` is at module scope.
- **Viewport:** no `fitView` prop and no `fitViewOptions`. Instead, a focus effect with deps `[focus.seq, fitView]`:
  - It calls `fitView({ nodes: focus.ids.map(id => ({ id })), padding: 0.2, maxZoom: 1, duration: 300 })`. React Flow 12 queues it until nodes are measured.
  - Because it runs on mount, the initial view fits the root plus its children at ≤ 1× zoom.
  - `minZoom={0.02}`, `maxZoom={2}`.
- **Interaction:** `nodesDraggable={false}`, `nodesConnectable={false}` and `elementsSelectable={false}`. `onNodeClick={(_, n) => onSelect(n.id)}` is passed only in Explore mode.
- **Toolbar:** `<Panel position="top-left">` (from `@xyflow/react`) holds two buttons, available in both modes:
  - `data-testid="expand-all"` (`Expand all`) → `onExpandAll`.
  - `data-testid="collapse-all"` (`Collapse`) → `onCollapseAll`.
- **Toggle wiring:** `onToggle` reaches `PositionNode` through a React context, `TreeActionsContext`, from the new file `src/components/treeActions.ts` (`createContext<{ onToggle: (id: string) => void }>({ onToggle: () => {} })`). `TreeCanvas` provides it around `<ReactFlow>`.
- **Children:** `<Background />` and `<Controls />`. **No** `onlyRenderVisibleElements`, because e2e counts every rendered node.
- **CSS:**
  - `.is-selected` gets a 3px `#2563eb` outline.
  - `.is-on-path` nodes get a 2px `#93c5fd` outline.
  - `.react-flow__edge.is-on-path path` gets stroke `#2563eb`.
  - `.node-toggle` gets **`pointer-events: all`**. In Practice, React Flow 12 sets `pointer-events: none` on node wrappers that have no `onClick`/selectable/draggable, and the toggle must still be clickable there.
  - `is-selected`/`is-on-path` land on React Flow's wrapper element `.react-flow__node` (`data-testid="rf__node-<id>"`), **not** on `[data-testid=tree-node]`. Keep it that way.

**`PositionNode`:**
- A root div `data-testid="tree-node"` `data-node-id={id}`, sized `NODE_WIDTH × NODE_HEIGHT`, with `title={opening?.name ?? ''}`.
- Handles: a `<Handle type="target" position={Position.Left}/>` (omitted on root) and a `<Handle type="source" position={Position.Right}/>`.
- **Top line:**
  - Non-root: `${moveLabel(plyBefore, opponentMove.san)} · ${formatPercent(opponentMove.share)}`, where `plyBefore = ply - (learnerMove ? 2 : 1)` (the half-moves before the opponent move; e.g. the node after `3…Bc5 4.c3` has `ply` 7 and gets `3…Bc5`).
  - Root: `Start · 3.Bc4`, built as `moveLabel(trunk.length - 1, trunkSan[last])`.
- **Middle:** `<MiniBoard fen={fen} size={136}/>`.
- **Expand toggle:** rendered only when `treeNode.children.length > 0`, as `<button data-testid="node-toggle" className="node-toggle nodrag nopan">`, absolutely positioned at the node's right edge.
  - The label is `−` (U+2212) when `data.expanded`, otherwise `+${children.length}`.
  - `onClick` calls `e.stopPropagation()` (so it doesn't also select the node), then `onToggle(id)` from `TreeActionsContext`.
- **Bottom line:**
  - Non-root with a learnerMove: `→ ${moveLabel(ply - 1, learnerMove.san)}`.
  - Non-root without one: `line ends`.
  - Root: `Black to move`.

**`MiniBoard`:** `React.memo`, props `{ fen: string; size: number }`, White at the bottom.
- It parses only the board field of the FEN (no chess.js) into an 8×8 CSS grid of `size/8` px cells, light `#f0d9b5` and dark `#b58863` (a8 is light).
- Each occupied cell renders `defaultPieces[(isUpper ? 'w' : 'b') + piece.toUpperCase()]()`.

**`ExplorePanel`** (props: `tree`, `band`, `nodeId`; cursor is local state, initial value `last = lineMoves(...).length - 1`):
- **Opening:** `data-testid="panel-opening"` shows `${eco} ${name}`, or `Unnamed line` when `opening` is null.
- **Stats:** `Reached in ${formatPercent(pathShare)} of games at this level`, then `${games.toLocaleString('en-US')} games`.
- **Board:** a 360px wrapper around `<Chessboard options={{ id: 'explore', position, allowDragging: false, squareStyles }}/>`.
  - `position` is the start FEN when `cursor === -1`, otherwise `moves[cursor].fen`.
  - `squareStyles` highlights the from/to squares of `moves[cursor]` (from its uci) with `rgba(255,255,0,0.4)`.
- **Move list:** `<ol data-testid="line-moves">` with one `<li data-testid="line-move">` per move, labelled `moveLabel(i, san)`.
  - The entry at the cursor has `aria-current="step"`. Clicking an entry sets the cursor to it.
- **Navigation:** buttons `data-testid="step-prev"` (cursor − 1, min −1) and `data-testid="step-next"` (cursor + 1, max last), plus `keydown` ArrowLeft/ArrowRight on `window`, via an effect with cleanup.

**`PracticePanel`** (props: `drill`, `setDrill`, `rng`):
- **Board:** a 360px wrapper around `<Chessboard options={{ id: 'practice', position: drill.fen, allowDragging: true, onPieceDrop, onSquareClick, onPieceClick, squareStyles, arrows }}/>`.
- **`submit(from, to)`:**
  - `uci = from + to`, plus `'q'` when a pawn moves to rank 8 or rank 1 (check with chess.js `get(from)`).
  - Then `setDrill(submitMove(drill, uci))` and clear the selection.
- **Drag:** `onPieceDrop({ sourceSquare, targetSquare })` returns `false` if `targetSquare` is null or the status isn't `your-move`. Otherwise it calls `submit` and returns whether that move equals `expectedMove(drill)`.
- **Click-to-move** (one handler, `onSquareClick` and `onPieceClick` both route to it):
  - Ignore clicks unless the status is `'your-move'`.
  - **With no selection:** select the square only if it holds a White piece.
  - **With a selection:**
    - The same square deselects.
    - Another White piece reselects.
    - Anything else calls `submit(selected, square)`.
  - The selected square is styled `rgba(20,85,30,0.5)`.
- **Opponent replies:** `useEffect` on `drill`. When `status === 'opponent-to-move'`, it sets a 400ms timeout that calls `setDrill(playOpponentMove(drill, rng))`, and clears the timer on cleanup.
- **`data-testid="drill-status"`:** the first matching row, checked top to bottom, sets the text.

  | Condition | Text |
  |---|---|
  | `complete` | `Line complete!` |
  | `opponent-to-move` | `Opponent is thinking…` |
  | `lastResult === 'wrong'` | `Not the line — try again` |
  | `lastResult === 'illegal'` | `Illegal move` |
  | otherwise | `Your move` |

- **Hint:** when `wrongAttempts >= 2` and `expectedMove` is non-null, show `<p data-testid="drill-hint">Hint: ${uciToSan(fen, expected)}</p>`, plus `arrows: [{ startSquare, endSquare, color: 'rgba(37,99,235,0.8)' }]`.
- **Buttons:**
  - `data-testid="drill-next"` (`Next line`), enabled only when complete.
  - `data-testid="drill-restart"` (`Restart`), always enabled.
  - Both do `setDrill(startDrill(TREE, band))`.
- **Line so far:** `<p data-testid="drill-line">{formatLine(sanLine(drill.moves))}</p>`.

## 5. Tests

### 5.1 Vitest (`npm test`)

**`src/tree/build.test.ts`**
- Uses a fake `ExplorerClient` backed by a `Map<string, ExplorerPosition>` keyed by `play.join(',')`. It records every call, and an unknown key throws.
- **Covers:**
  - **Filtering:** minShare filtering and the maxChildren cap; ordering by games with stable ties.
  - **Math:** `share`, `pathShare` and `games`.
  - **Leaves:**
    - A node position with < minGames becomes a leaf.
    - A reply position with < minGames or no moves gives `learnerMove: null` and a leaf.
    - minPathShare stops expansion but `learnerMove` is still set, and no extra call is made.
    - maxDepth.
  - **Learner score floor:** the most-played reply scores 0.23 and the second scores 0.55 → the second is chosen. When all replies score below 0.45, the most-played is chosen.
  - **Castling:** the fake returns `{ san: 'O-O', uci: 'e8h8' }` → the stored uci is `'e8g8'`, and the next call's play path contains `'e8g8'`.
  - **Identity fields:** ids, `ply`, and `fen` (compared to a chess.js replay).
  - **Opening inheritance:** `nextPos ?? replyPos ?? parent`.
  - **Call order:** calls happen in depth-first order.
  - **`buildOpeningTree`:** bands come out in order, `trunkSan` is `['e4','e5','Nf3','Nc6','Bc4']`, and `log` gets 2 lines per band.

**`scripts/explorer-http.test.ts`** (the fake contract in 4.4, with a temp `cacheDir` from `fs.mkdtempSync(path.join(os.tmpdir(), 'explorer-'))`)
- **Request:** URL params, and the auth and accept headers.
- **401:** the HTML body gives an error containing `LICHESS_API_KEY`, and the token string is not in the message.
- **429:** one 429 then a 200 gives sleeps `[61000]` and success. Five 429s give 5 fetches, 4 sleeps and a `rate limited` error.
- **Throttle:** sleeps `[3100]` and `[2100]` in the two cases in 4.4.
- **Cache:**
  - A cache hit makes no fetch, no sleep, and calls `onRequest` with `cached: true`.
  - A corrupt cache file counts as a miss and gets overwritten.
- **500:** an error containing `500`.
- **Network error:** a rejecting fetch propagates.

**`src/tree/format.test.ts`:** every example in 4.6, plus `lineMoves` on a small hand-built `BandTree` (including a node without a learnerMove, and an unknown id that throws).

**`src/layout.test.ts`:** the guarantees in 4.7, on a hand-built `BandTree` with 3 levels and uneven branching. The existing tests stay unchanged. Add new tests for progressive disclosure:
- **Default:** `layoutBand(band)` equals `layoutBand(band, expandAll(band))` in node ids, positions and edges, and `data.expanded` is true exactly for nodes with children.
- **Root only:** `layoutBand(band, new Set(['root']))` gives the root plus its children only, with exact positions (children in slots 0…n−1, the root at their midpoint) and `edges.length === children.length`. The root's `data.expanded` is true and every child's is false.
- **Empty set:** `new Set()` gives only the root at (0,0), with `data.expanded` false and no edges.
- **Hidden ancestor:** an id in `expanded` whose ancestor is collapsed has no effect, and its children aren't rendered.
- **Collapsed internal node:** a node with children that is visible but not expanded takes exactly one slot, like a leaf.
- **Size fields:** every flow node has `width === NODE_WIDTH` and `height === NODE_HEIGHT`.
- **Guarantees:** all the original guarantees hold for a partial expansion.
- **`expandPath`:** adds exactly the ancestor chain; doesn't add `nodeId`; `'root'` returns an equal-but-new Set; the input is not mutated; an unknown id throws.
- **`expandAll`:** returns exactly the ids with children.

**`src/drill.test.ts`**
- **Trunk:** the full trunk flow with expected moves in order; opponent trunk moves never call rng (use a spy).
- **Weighted pick:** rng 0 → the first child, 0.999 → the last child, and the exact cumulative boundary goes to the next child. rng is called exactly once per tree opponent move.
- **Results:** wrong, illegal and correct transitions; the `wrongAttempts` reset.
- **Completion:**
  - A leaf with `learnerMove: null` → `complete` straight after the opponent move.
  - A correct move into a childless node → `complete`.
- **Guards and purity:** calls in the wrong status are no-ops; inputs are unchanged (deep-freeze them).
- **`mulberry32`:** determinism and range.

**`src/data/italian.tree.test.ts`** (written in S3): invariants on the **real committed data**.
- **Bands:**
  - There are 3 bands, in BANDS order.
  - Each band has 15–150 nodes.
  - Each root has ≥ 2 children.
- **Structure:** every non-root node's parent exists and lists it.
- **Bounds:**
  - `minShare ≤ share ≤ 1`.
  - Children ≤ `maxChildren`.
  - `pathShare` = the product of the ancestors' shares (±1e-9).
  - `depth ≤ maxDepth`.
- **Replay:**
  - Replaying `lineMoves` with chess.js reproduces every node's `fen`.
  - No stored uci is one of `e1h1`, `e1a1`, `e8h8` or `e8a8`.

### 5.2 Playwright (`npm run e2e`, `e2e/app.spec.ts`)

The tests load `TREE` via `readFileSync` (see 4.0) and import `drill.ts`/`format.ts` from `src/`.

1. **Loads:** the `h1` shows `Italian Game`, and `band-1400-1800` has `aria-pressed=true`. The rendered `[data-testid=tree-node]` ids are exactly `root` plus `root.children` of the default band, so the count is `1 + root.children.length`.
   - **Readability:** poll with `expect.poll`/`toPass` until every bounding box of `root` and `root.children` lies inside the `.react-flow` element's box. That means the focus glide has settled.
     - Then assert the `root` `tree-node` box is ≥ 100px tall.
     - Then take `page.screenshot({ path: 'test-results/initial.png' })`.
2. **Explore:**
   - Click the node `[data-node-id="<root.children[0]>"]`. The `line-move` count then equals `lineMoves(TREE, band, id).length`, and the last entry has `aria-current=step`.
   - Click `step-prev` → `aria-current` moves to the previous entry.
   - `panel-opening` is non-empty.
   - `page.screenshot({ path: 'test-results/explore.png' })`.
3. **Band switch:**
   - Before the switch, the rendered ids are `root` plus the default band's `root.children`.
   - Click `band-1800plus` → the rendered ids are exactly `root` plus that band's `root.children`.
   - Then click `expand-all` → the rendered ids equal **all** of that band's node ids.
4. **Practice happy path:**
   - Go to `/?seed=42` and click `mode-practice`.
   - Compute the learner moves by simulating with `startDrill`, `expectedMove`, `submitMove` and `playOpponentMove` with `mulberry32(42)`. No rng calls happen before practice starts.
   - For each learner move:
     1. Wait for `drill-status` to read `Your move`.
     2. Click `[data-square=<from>]`, then `[data-square=<to>]`.
   - The status ends as `Line complete!`.
   - `page.screenshot({ path: 'test-results/practice.png' })`.
5. **Practice wrong move:** in practice mode, play `d2`→`d4` twice by clicking. The status is then `Not the line — try again`, and `drill-hint` reads `Hint: e4`.
6. **Expand and collapse** (default band, Explore mode):
   - Let `C` = the first id in `root.children` that has children.
   - Click the node `C` → the rendered ids are `root`, `root.children` and `C.children`, and `C` is selected.
   - Click the `node-toggle` inside `C`'s `tree-node` → it reads `+<C.children.length>`, and the rendered ids are back to `root` plus `root.children`. `C` is still selected.
   - Click `expand-all` → every node of the band is rendered.
   - Click `collapse-all` → the rendered ids are `root` plus `root.children`, and `root` is selected.
7. **Toggle in Practice:**
   - Go to `/?seed=42`, click `mode-practice`, then click the `node-toggle` inside the `tree-node` of the first child of `root` that has children.
   - Its children become rendered, which proves the toggle is clickable in Practice.

**"Selected"** is always asserted as `expect(page.getByTestId('rf__node-<id>')).toHaveClass(/is-selected/)`. That's React Flow's wrapper; `[data-testid=tree-node]` never carries the class.

Also in test 4: after `Line complete!`, the final drill node (the one the simulation ended on) is rendered and selected, with its ancestors auto-revealed.

## 6. Stages (Phase 2: each is announced and approved before it starts)

- [x] **S1 Scaffold**
  1. `git init`.
  2. Scaffold into the scratch dir with `--no-interactive` (§1.1), then copy everything, including dotfiles, into the repo root. **Never delete or overwrite `docs/`.**
  3. Template cleanup (§4).
  4. `npm i @xyflow/react chess.js react-chessboard`, `npm i -D vitest @playwright/test tsx`, `npx playwright install chromium`.
  5. Configs (§4, §4.0) and `.gitignore`.
  6. `CLAUDE.md` and `docs/active/opening-tree.decisions.md`. The format is `## <decision>`, then `**Why:**` and `**Date:**` lines; seed it from §2.
  7. Green: `npm run build`, `npm run lint`, `npm test`.
  8. First commit.
- [x] **S2 Data layer (TDD):** `openings.ts`, `tree/types.ts`, `tree/build.ts`, `scripts/explorer-http.ts`, `scripts/build-tree.ts`, plus `build.test.ts` and `explorer-http.test.ts`.
- [x] **S3 Generate real data**
  - `npm run build-tree` writes the JSON (about 30 min the first time, because of the rate limit).
  - Hand-write `src/data/tree.ts`, then write and pass `italian.tree.test.ts`.
  - Adjust `TREE_PARAMS` only if a band falls outside 15–150 nodes, and log any change in the decisions file.
- [x] **S4 Format, layout and canvas (TDD for the pure parts):** `format.ts` and `layout.ts` with their tests; `TreeCanvas`, `PositionNode`, `MiniBoard`, `BandSwitcher` and the header; e2e tests 1 and 3.
- [x] **S5 Explore panel:** `ModeToggle` (with Practice showing a placeholder panel) and `ExplorePanel`; e2e test 2.
- [x] **S6 Practice (TDD):** `drill.ts` with `drill.test.ts`, then `PracticePanel`; e2e tests 4 and 5.
- [x] **S6b Progressive disclosure (TDD):**
  - A test-writer extends `layout.test.ts` and updates e2e tests 1, 3 and 4 and adds tests 6 and 7 (§5.1, §5.2). The executor doesn't edit tests.
  - The executor then implements `layoutBand(band, expanded)`, `expandPath`, `expandAll`, `treeActions.ts`, the `App` expansion state and handlers, the `TreeCanvas` focus effect and toolbar, and the `PositionNode` toggle (§4.7, §4.9).
  - Gate: all of vitest and all 7 e2e tests are green. Read `test-results/initial.png` to confirm the first view is readable.
- [x] **S7 Verify**
  - Run §7 and paste the outputs.
  - Spawn the `code-reviewer` agent on the full diff plus this spec, then address its findings.
  - Close out: move the spec and decisions files to `docs/done/`, and update `docs/BACKLOG.md` and `docs/decisions.md` per the `wrap` skill.

## 7. End-to-end verification

From the repo root, with `.env.local` holding `LICHESS_API_KEY`:

```sh
npm run build-tree            # cache-warm: completes quickly, prints 3 band summaries, rewrites src/data/italian.tree.json
npm run lint && npm run build # oxlint clean; tsc -b (app + node + tools) and vite build succeed
npm test                      # all vitest suites green, incl. italian.tree.test.ts on real data
npm run e2e                   # all 7 Playwright tests green; test-results/initial.png, explore.png and practice.png exist
```

Manual check in `npm run dev`:
- **Explore:**
  - The tree opens left-to-right with only the start node and Black's 3–5 replies, readable with their mini boards.
  - Clicking a node shows its line (←/→ step through it), fans out its replies, and the view glides to them.
  - `+N`/`−` toggles a branch; `Expand all` shows the full board.
  - 1800+ shows a different tree.
- **Practice:**
  - **Drag** e2→e4; the drag path isn't covered by e2e.
  - Click-move the rest of the trunk, then follow the replies until `Line complete!`.
