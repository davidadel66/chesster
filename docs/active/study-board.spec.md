# Spec: study-board

v2 of the opening-tree app (v1: `docs/done/opening-tree.spec.md`). It makes four changes:

1. **Board-first layout:** a large centered board, with the tree canvas in a left sidebar and an info column on the right.
2. **Navigation:** a prominent **Restart** in Practice, plus **⏮/⏭** in Explore.
3. **"Why" notes:** a one-sentence note for every move the app can show. The notes are static content written once by Claude and stored in a committed JSON file.
4. **Engine eval bar:** a bar on the left of the board, fed by **Stockfish 19 evaluations precomputed at build time** for every position the app can show. No engine ships to the browser.

Status: [ ] = not started, [x] = done. The executor checks items off as they land.

---

## 1. Codebase context

Read `CLAUDE.md`, `docs/done/opening-tree.spec.md` (§4.6, §4.9 and §5.2 especially) and `docs/done/opening-tree.decisions.md` first. All v1 conventions still apply:
- No state library; state lives in `App`.
- Use `key` resets, never syncing effects.
- Plain CSS in `src/App.css`.
- Vitest is for pure logic and Playwright for UI.
- Imports are extensionless.
- e2e reads JSON with `readFileSync` and never imports `src/data/*.ts`.

### 1.1 Exemplars to imitate

| New thing | Imitate |
|---|---|
| `scripts/build-evals.ts` CLI | `scripts/build-tree.ts` (tiny CLI; logic in importable modules) |
| `scripts/stockfish.ts` engine client + its test | `scripts/explorer-http.ts` (options object, injectable deps where cheap) |
| `src/tree/annotations.ts` pure helpers + test | `src/tree/format.ts` / `format.test.ts` |
| Typed JSON imports | `src/data/tree.ts` + `src/data/italian.tree.d.json.ts`. The `allowArbitraryExtensions` trick keeps tsc from inferring a huge literal type (decision in `docs/done/opening-tree.decisions.md`). |
| Data invariant test | `src/data/italian.tree.test.ts` |
| Shared board UI | Today `ExplorePanel.tsx:48-52` and `PracticePanel.tsx:91-103` each render their own `<div className="board-wrapper"><Chessboard …/>`. v2 folds both into one `StudyBoard`. |

### 1.2 Current state (facts the spec relies on)

**Layout:**
- `App.tsx` renders `div.app > header.app-header` and then `main.app-body`.
- `main.app-body` is a flex row: `<TreeCanvas key={bandId}>` (flex 1) and `aside.side-panel` (400px), which holds `ExplorePanel` (key `${bandId}:${selectedNodeId}`) or `PracticePanel` (key `bandId`).
- Both boards sit in `.board-wrapper { width: 360px }`.

**Explore:**
- The cursor is **local** to `ExplorePanel` (−1 = initial position).
- `moves = lineMoves(TREE, band, nodeId)`.
- The position shown is `moves[cursor].fen`, or `DEFAULT_POSITION` from chess.js.
- The ←/→ keys are handled on `window`.
- Buttons: `step-prev`, `step-next`.

**Practice:**
- `drill` lives in `App`. The last move played is `drill.moves.at(-1)`.
- `drill-restart` and `drill-next` currently sit **below** the board and hint, in `.drill-buttons`.

**Canvas focus:** `fitView({ nodes: focus.ids, padding: 0.2, maxZoom: 1, duration: 300 })` runs in `TreeCanvas`.

**e2e layout dependencies:**
- e2e test 1 polls until the root and its children are inside `.react-flow`, then asserts the root `tree-node` is ≥ 100px tall.
- Only **one** react-chessboard may be mounted at a time. e2e clicks `[data-square=…]` page-wide, which is why MiniBoard has no `data-square`.
- Viewport is 1440×900.

### 1.3 Verified facts (spike 2026-10-03, Stockfish 19 on Node 24.2, M3 Pro)

**Package:** `stockfish@19.0.0` (npm; engine GPL-3.0, loader MIT), installed as a **devDependency** only.
- The file to run is `stockfish/bin/stockfish-19-single.js`: the full NNUE build, single-threaded, no SharedArrayBuffer needed.
- Resolve it with `createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-single.js')`. The package has no `exports` field, so the subpath resolves.
- Don't reference `bin/stockfish.wasm`; postinstall makes it an absolute symlink.
- Install size is about 195 MB in `node_modules`. Never commit or bundle it.
- Running it at build time and committing only the numbers creates no GPL obligation for the app.

**Running it:** `spawn(process.execPath, [ENGINE], { stdio: ['pipe','pipe','inherit'] })`, then speak UCI over stdio with readline on stdout.
1. `uci` → wait for `uciok`.
2. `setoption name Threads value 1` and `setoption name Hash value 64`.
3. `isready` → `readyok`.
4. For each position: `ucinewgame`, `position fen <fen>`, `isready` → `readyok`, then `go depth N`, and read until `bestmove`.
5. Close with `quit`, end stdin, then `await once(proc, 'exit')` (exits 0 in about 13 ms).

**Reading the score:**
- Use the **last** `info` line containing ` score ` **and not** `lowerbound`/`upperbound`, matched with `/ score (cp|mate) (-?\d+)/`.
- Scores are from the **side to move**. White's view is `(fen side === 'b' ? -1 : 1) * value`, for both cp and mate.

**Real results at depth 20, in White's view:**

| Position | Score |
|---|---|
| Start position | +30 |
| After 3.Bc4 (Black to move) | +12 |
| `r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4` (the 4.Nxe5 trap) | −71 |
| White to move, Qxf7# | mate +1 |
| Fool's mate (Black to move), Qh4# | mate −1 |

**Determinism:** results are deterministic with Threads=1, a fixed Hash, `ucinewgame` before each position and `go depth`. Two runs and different pool sizes gave identical scores (0 mismatches out of 40).

**Timing:** depth 20 averages 2.1 s per position (max 9 s), using about 215 MB RSS per process. A pool of 4 processes handles about 260 positions in about 4–5 min.

**Game-over positions:** these return `bestmove (none)`, and the engine client **throws** on them.
- **Correction found in S2:** the Under 1400 tree *does* contain one, a Fried Liver line ending `…8.Bxd5 Nd4 9.Qf7#`.
- Three other positions in that line score as forced mates (`#1`, `#2`, `#3`).
- `build-evals` therefore classifies game-over positions with chess.js and never sends them to the engine (§4.3).

**Eval bar math** (lichess `ui/lib/src/ceval/winningChances.ts`):

```
raw(cp)  = 2 / (1 + exp(-0.00368208 * cp)) - 1
cpWC(cp) = raw(clamp(cp, -1000, 1000))
mateWC(m)= raw(sign(m) * (21 - min(10, |m|)) * 100)      // not clamped
```

White's share of the bar is `(wc + 1) / 2`.

**Size of the job** (from the current `src/data/italian.tree.json`): 172 nodes; about 124 unique opponent moves, about 131 unique learner replies, and 5 trunk moves give about 260 notes. Roughly 260 unique positions need evals.

## 2. Product decisions (one-line why each)

| Decision | Why |
|---|---|
| Layout: tree sidebar 380px on the **left**, then the eval bar and a big board in the **center**, then a 300–380px info column on the **right** (David picked this) | The board is the thing you study; the tree is navigation |
| Board size `min(100vh − 140px, 100vw − 380px − 380px − 120px, 720px)`, so about 560px at 1440×900 | Largest board that leaves room for the sidebar and info column |
| Notes: **one sentence**, 15–25 words, about 200 characters at most, plain English, one note per unique (position, move) and shared across bands (David picked this) | Readable at the board; sharing cuts the count to about 260 |
| An opponent-move note explains Black's idea **without naming White's reply** | Practice shows it before you answer; naming the reply would give it away |
| Notes are written by a Claude subagent **grounded** in that move's eval (before and after), its Lichess share and the opening name | LLM chess prose drifts; anchoring it to engine numbers keeps it honest. David skims a review file |
| Evals: Stockfish 19, depth 20, Threads 1, Hash 64, a pool of 4 processes; stored in White's view, keyed by **position key** (the first 4 FEN fields) | Deterministic; about 5 min once, then incremental |
| `npm run build-evals` is separate from `build-tree` and needs no Lichess key; it only evaluates keys missing from the existing evals file | Re-running is free; a tree refresh only evaluates the new positions |
| Eval bar: vertical, White's share filling from the bottom (the board is White-oriented), with text `+0.3` / `#3` | Matches the lichess convention David knows |
| Explore: ⏮/⏭ buttons (and the Home/End keys) jump to the line's start or end; the tree is untouched (David picked this) | "Back to start" without losing your place in the tree |
| Practice: Restart moves to the top of the info column, styled as the primary button | It was easy to miss below the board |

## 3. Out of scope (do not build)

- **LLM tutor:**
  - No live LLM calls and no backend.
  - No engine in the browser.
  - No eval for positions off the tree. Practice snaps back wrong moves, so every displayed position is a tree position.
- **Engine extras:** multi-PV, best-move arrows, and showing the engine's preferred move.
- **Tree data:** pruning lines that end in mate. They're real amateur lines, and punishing a blunder is worth teaching.
- **Notes:**
  - Editing them in the UI, translations, and notes longer than one sentence.
  - Eval numbers inside note text.
  - Opening names inside opponent-move notes.
- **Behaviour:** changing the tree data, `build-tree`, drill logic, the progressive-disclosure behaviour, or the fitView options.
- **Tree visuals:** node sizing, `MiniBoard` and the `layout.ts` constants. The label-legibility pass is a separate backlog item.
- **Bundle:** code-splitting and lazy-loading JSON.
- **Layout:** mobile/responsive work below 1200px wide, and a board-flip toggle.

## 4. Files and interfaces

```
package.json                 + devDependency "stockfish": "19.0.0" (exact); scripts: "build-evals": "tsx scripts/build-evals.ts", "notes-todo": "tsx scripts/notes-todo.ts"
CLAUDE.md                    + build-evals / notes-todo commands; gotchas: UCI side-to-move scores, never bundle stockfish
src/tree/types.ts            + Evaluation, EvalTable, NoteTable, ShowableMove
src/tree/annotations.ts      NEW pure helpers (4.1)
src/tree/annotations.test.ts NEW
scripts/stockfish.ts         NEW engine client + pool (4.2)
scripts/stockfish.test.ts    NEW (real engine, low depth)
scripts/build-evals.ts       NEW CLI (4.3)
scripts/notes-todo.ts        NEW CLI (4.4)
src/data/italian.evals.json  NEW generated, committed
src/data/italian.evals.d.json.ts, italian.notes.d.json.ts   NEW declarations (same trick as italian.tree.d.json.ts)
src/data/italian.notes.json  NEW authored content, committed
src/data/tree.ts             + export EVALS (S2), NOTES (S3)
src/data/italian.evals.test.ts  NEW invariants on the real evals (4.5, S2)
src/data/italian.notes.test.ts  NEW invariants on the real notes (4.5, S3)
src/tree/format.ts           + export replayUcis (4.1)
src/components/StudyBoard.tsx NEW eval bar + board (4.6)
src/components/EvalBar.tsx   NEW
src/components/MoveNote.tsx  NEW
src/components/ExplorePanel.tsx, PracticePanel.tsx, TreeCanvas.tsx, src/App.tsx, src/App.css   CHANGED (4.6)
e2e/app.spec.ts              CHANGED/EXTENDED by the test-writer (5.2)
```

### 4.1 Types and `src/tree/annotations.ts`

```ts
// src/tree/types.ts additions
export type Evaluation = { cp: number } | { mate: number } | { result: '1-0' | '0-1' | '1/2-1/2' }; // White's point of view; mate ≠ 0; result = game over (checkmate/stalemate/draw)
export interface EvalTable { engine: string; depth: number; evals: Record<string, Evaluation> } // key = positionKey
export interface NoteTable { notes: Record<string, string> }          // key = moveKey
export interface ShowableMove { key: string; fenBefore: string; fenAfter: string; uci: string; san: string; mover: 'white' | 'black'; plyBefore: number; lineSan: string[] /* SANs from move 1 through this move */ }

// src/tree/format.ts addition
export function replayUcis(uciMoves: string[]): { san: string; uci: string; fen: string }[] // replays from DEFAULT_POSITION via the existing playUci; throws on an illegal move

// src/tree/annotations.ts
export function positionKey(fen: string): string
export function moveKey(fenBefore: string, uci: string): string
export function winningChances(ev: Evaluation): number
export function whiteShare(ev: Evaluation): number
export function formatEval(ev: Evaluation): string
export function showablePositions(tree: OpeningTree): string[]
export function showableMoves(tree: OpeningTree): ShowableMove[]
export function learnerRepliesTo(tree: OpeningTree, key: string): string[]
```

**`positionKey(fen)`:** the first 4 space-separated FEN fields (placement, side, castling, en passant) joined by single spaces.
- Example: `positionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')` = `'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -'`.

**`moveKey(fenBefore, uci)`:** `${positionKey(fenBefore)}|${uci}`.

**`winningChances(ev)`:** the lichess formula (§1.3), giving a value in (−1, 1). `{cp}` uses `cpWC`, `{mate}` uses `mateWC`.
- `winningChances({cp: 0})` = 0.
- `{cp: 1000}` and `{cp: 5000}` give the same value.
- `{mate: 1}` > `{cp: 1000}`.

**`whiteShare(ev)`:** `(winningChances(ev) + 1) / 2`.
- For `{cp}` and `{mate}` it's a value in (0, 1).
- For `{result}`, `winningChances` returns exactly 1 for `'1-0'`, −1 for `'0-1'` and 0 for `'1/2-1/2'`, so `whiteShare` gives 1, 0 and 0.5.

**`formatEval(ev)`:**
- For `{cp}`: take `v = Math.round(clamp(cp, −9900, 9900) / 10) / 10`, then format as `+${v.toFixed(1)}` if v > 0, `${v.toFixed(1)}` if v < 0 (giving `-x.y`), or `'0.0'` if v is 0 or −0.
  - `{cp: 30}` → `'+0.3'`, `{cp: -71}` → `'-0.7'`, `{cp: 4}` → `'0.0'`, `{cp: -4}` → `'0.0'`, `{cp: 25}` → `'+0.3'`, `{cp: -25}` → `'-0.2'` (`Math.round` rounds halves toward +∞), `{cp: 12345}` → `'+99.0'`.
- For `{mate}`: `#${mate}`, so `{mate: 3}` → `'#3'` and `{mate: -2}` → `'#-2'`.
- For `{result}`: `'1-0'` → `'1-0'`, `'0-1'` → `'0-1'`, and `'1/2-1/2'` → `'½-½'`.

**`showablePositions(tree)`:** every FEN the app can display, deduped by `positionKey` with the first occurrence kept.
1. `DEFAULT_POSITION` (from chess.js) comes first.
2. Then, for each band in order and each node in `Object.keys(band.nodes)` order, every `fen` of `lineMoves(tree, band, id)` in line order.

**`showableMoves(tree)`:** every move the app can display, deduped by `key = moveKey(fenBefore, uci)` with the first occurrence kept. The traversal order is the same as `showablePositions`, walking the moves of each `lineMoves` line.
- `fenBefore` is the previous move's `fen`, or `DEFAULT_POSITION` for the line's first move.
- `fenAfter` is this move's `fen`.
- `plyBefore` is the move's index in the line.
- `mover` is `'white'` when `plyBefore` is even.
- `lineSan` holds the SANs of the line up to and including this move.
- The first 5 entries are the trunk moves, `e4 e5 Nf3 Nc6 Bc4`.

**`learnerRepliesTo(tree, key)`:** the distinct SANs, in first-seen order, that White plays immediately after this Black move anywhere in the app.
- **Tree opponent move:** every `learnerMove` (non-null) of a node, in any band, whose `opponentMove`, played from its parent's `fen`, has this key.
- **Trunk Black move** (`1…e5`, `2…Nc6`): the next trunk SAN, i.e. `['Nf3']` and `['Bc4']` respectively.
- **Any other key** (a White move, or unknown): `[]`.

### 4.2 `scripts/stockfish.ts`

```ts
export interface EngineOptions { depth: number; hashMb?: number /* 64 */; enginePath?: string /* resolved stockfish-19-single.js */ }
export interface Engine { readonly pid: number; evaluate(fen: string): Promise<Evaluation>; close(): Promise<void> }
export async function startEngine(opts: EngineOptions): Promise<Engine>
export async function evaluateAll(fens: string[], opts: EngineOptions & { workers: number; onResult?: (fen: string, ev: Evaluation, done: number, total: number) => void }): Promise<Map<string, Evaluation>> // keyed by positionKey
```

**`startEngine`:** spawns one engine and runs the handshake in §1.3.

**`evaluate(fen)`:**
- Runs the per-position sequence in §1.3 and returns White's view.
- Calls are serialized per engine: it awaits any in-flight call first.
- Throws on `bestmove (none)`, or when no score line arrived.
- If the process exits unexpectedly, pending and future calls reject with an `Error` that includes the exit code.

**`close()`:** sends `quit`, ends stdin and awaits exit. It's idempotent.

**`evaluateAll`:**
- Starts `min(workers, fens.length)` engines, so an empty list starts none. It then hands out FENs from a shared index, so each engine pulls the next FEN when it's free.
- **Fail-fast:**
  - On the first rejection, stop handing out new FENs and wait for the other in-flight `evaluate` calls to settle, ignoring their results and errors.
  - Then close every engine and reject with the **first** error.
  - Closing happens in `finally`, so it also runs on success.
- Results are keyed by `positionKey`.
- `onResult` fires once per FEN, with a running `done` count.

### 4.3 `scripts/build-evals.ts` (`npm run build-evals`)

Constants: `DEPTH = 20`, `WORKERS = 4`, `OUT = 'src/data/italian.evals.json'`, and `ENGINE_LABEL = 'Stockfish 19 (npm stockfish@19.0.0, single-threaded NNUE)'`.

1. Read the tree JSON through `readFileSync`, not `src/data/tree.ts` (the same reason as e2e), and compute `showablePositions(tree)`.
2. **Load the existing `OUT`**, if present:
   - With the same `depth`: keep its evals for keys still in the showable set and drop stale keys.
   - With a different depth: discard it.
3. **Game-over positions:**
   - Any missing position where chess.js `new Chess(fen).isGameOver()` is true gets `{result}` with no engine call.
   - If it's checkmate, the side **not** to move wins (`'1-0'` if Black is to move, otherwise `'0-1'`). Any other game over (stalemate or draw) is `'1/2-1/2'`.
4. Evaluate only the remaining missing positions, using `evaluateAll(..., { depth: DEPTH, workers: WORKERS, onResult })`. Print `[done/total] <formatEval> <positionKey>` for each.
5. Write `{ engine: ENGINE_LABEL, depth: DEPTH, evals }`.
   - `evals` keys are sorted by **showable order**, i.e. the order of `showablePositions`, so diffs stay stable.
   - Format with `JSON.stringify(…, null, 2) + '\n'`.
6. Print `evaluated N new, kept M, total T`, where N counts both engine evals and game-over results.

### 4.4 `scripts/notes-todo.ts` (`npm run notes-todo [-- --all]`)

The CLI reads the tree, evals and notes JSON (via `readFileSync`), and imports `showableMoves`, `learnerRepliesTo`, `positionKey`, `formatEval` and `moveLabel` from `src/`.

**Default mode:** prints one JSON object per line (JSONL) for each showable move **missing** from `notes.json`, with these fields:
- `key`
- `line`: the `formatLine` of the SAN moves up to and including this move
- `move`: `moveLabel(plyBefore, san)`
- `mover`
- `evalBefore` and `evalAfter`: `formatEval` of the positions before and after the move
- `share`: for a tree opponent move, `formatPercent` of the max `opponentMove.share` over the nodes with this key; otherwise `null`
- `opening`, from the first node found, in band order, that carries this move:
  - **Opponent move:** the **parent** node's `opening.name`. This avoids names that reveal White's reply, such as "…Knight Attack".
  - **Learner move:** the node's own `opening.name`.
  - **Trunk moves:** `null`.
- `mustNotMention`: `learnerRepliesTo(tree, key)`

The last line it prints is `# <missing>/<total> notes missing`.

**`--all` mode:** prints a Markdown review table instead, for every showable move in `showableMoves` order, with columns `Line | Move | Eval before→after | Note`.
- A missing note is shown as `**MISSING**`.
- No `#` trailer.
- Escape `|` in note text.

### 4.5 Data files and their invariants (on the real JSON)

**Notes file format:**
- `{ "notes": { <moveKey>: <note> } }`, with keys in `showableMoves` order, written with `JSON.stringify(…, null, 2) + '\n'`.
- If the content subagent works in batches, the executor merges them into this one file and re-sorts it.

**Note writing rules** (they bind the content subagent; the test enforces what it can):
- One sentence of 15–25 words in plain English, explaining the idea or plan.
- Write move numbers exactly as `moveLabel` does (`4.Ng5`, `3…Nf6`), never `4. Ng5`.
- **Opponent-move notes** describe Black's idea and **never** name any move in `mustNotMention` or any opening name.
- **Don't contradict the eval:** a move whose `evalAfter` swings by ≥ 1.0 against the mover should be called a mistake or gamble. A balanced move shouldn't be called winning.
- No eval numbers in the text.

**Evals** (`src/data/italian.evals.test.ts`):
- Every key in `showablePositions(TREE)` has an eval, and there are no extra keys.
- `depth === 20`.
- Every value is exactly one of `{cp: integer}`, `{mate: non-zero integer}` or `{result: '1-0'|'0-1'|'1/2-1/2'}`.
- The start position's cp is in [0, 80].
- The root (after 3.Bc4) has a cp in [−80, 120].
- **Game-over consistency:**
  - A position has a `{result}` entry **iff** chess.js says it's game over.
  - Checkmate results name the side not to move as the winner.
- **Mates are allowed** (real tree lines contain them), but every `{mate}` value must have `|mate| ≤ 10`.

**Notes** (`src/data/italian.notes.test.ts`):
- Every key in `showableMoves(TREE)` has a note, and there are no extra keys.
- Each note:
  - is trimmed and non-empty;
  - is 60–220 characters long;
  - has no newline;
  - ends with `.` or `!`;
  - contains **no** internal sentence split. A split is `[.!?]` followed by a space and an uppercase letter; this is safe because move numbers are written `4.Ng5` with no space.
- For every opponent move key, its note contains none of `learnerRepliesTo(TREE, key)` as a whole token. Use `(^|[^A-Za-z0-9])SAN([^A-Za-z0-9]|$)`, with `+` and `#` stripped from both the SAN and the note.

**Imports:**
- `src/data/tree.ts` gains `export const EVALS = evalsJson as EvalTable` and `export const NOTES = notesJson as NoteTable`.
- Add declaration files mirroring `italian.tree.d.json.ts`.

### 4.6 UI

**`App.tsx` / `App.css` layout:**
- `main.app-body` becomes `display: grid; grid-template-columns: 380px 1fr;`.
- **Left column:** `aside.tree-panel`, holding `TreeCanvas`, full height, with a right border.
- **Left column border:** 1px solid `var(--border)`.
- **Right column:** `section.study`, which renders `ExplorePanel` or `PracticePanel` (same keys as today). It's a flex row, `justify-content: center`, `align-items: flex-start`, `gap: 24px`, `padding: 20px`, `min-width: 0`.
  - Each panel **returns a fragment**, `<><StudyBoard …/><div className="info-column">…</div></>`, so its two columns are direct flex children of `section.study`. The `div.explore-panel` / `div.practice-panel` wrappers are removed.
  - `div.board-area` (rendered by `StudyBoard`): `display: flex; gap: 8px; flex-shrink: 0`. It holds `EvalBar` and the board.
  - `div.info-column`: `flex: 1`, `min-width: 300px`, `max-width: 380px`, `overflow-y: auto`, `max-height: calc(100vh - 100px)`.
- **Board size:** `:root { --board-size: min(calc(100vh - 140px), calc(100vw - 880px), 720px); }`, so `.board-wrapper { width: var(--board-size) }` and the eval bar's height matches.
- Remove `.side-panel` and the old `.board-wrapper { width: 360px }`.
- Introduce CSS custom properties for the repeated colors: `--accent #2563eb`, `--accent-light #93c5fd`, `--border #cbd5e1`, `--text #1f2937`, `--muted #64748b`, `--success #15803d`. Replace their literal uses.

**`TreeCanvas`:** unchanged.
- In the 380px panel at 1440×900, the canvas is about 379×846 and the root plus 5 children span 416×1176.
- The fit is height-bound at zoom ≈ 0.60, so the root renders ≈ 130px tall and e2e test 1's ≥ 100px still holds.

**`StudyBoard`** (`src/components/StudyBoard.tsx`):
- Props: `{ fen: string; evaluation: Evaluation | undefined; options: Omit<ChessboardOptions, 'position'> }`.
- Renders `<div className="board-area"><EvalBar evaluation={evaluation}/><div className="board-wrapper"><Chessboard options={{ ...options, position: fen }}/></div></div>`.
- Look up `ChessboardOptions` in react-chessboard's `.d.ts`.
- Both panels use it, and it's the **only** place a `Chessboard` is rendered.

**`EvalBar`:**
- Markup: `<div data-testid="eval-bar" className="eval-bar" role="meter" aria-label="Engine evaluation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(whiteShare*100)} data-eval={formatEval(ev)}>`.
- **Fill:** an inner `div.eval-bar-white`, absolutely positioned at the bottom with `height: ${whiteShare*100}%`, white `#f8fafc`, over a dark `#334155` track. 28px wide and `var(--board-size)` tall. Height transitions over 200ms.
- **Label:** `<span data-testid="eval-text">` holding `formatEval(ev)`, 11px bold.
  - It sits at the bottom, in dark text, when `whiteShare >= 0.5`, otherwise at the top in light text.
- **Missing eval** (`undefined`): `aria-valuenow={50}`, `data-eval=""`, and the label shows `–`. Data tests guarantee this doesn't happen for shown positions.

**`MoveNote`:**
- Markup: `<div data-testid="move-note" className="move-note">` with `<h3 data-testid="move-note-title">Why {label}</h3>` and `<p data-testid="move-note-text">{note}</p>`.
- `label` comes from `moveLabel`.
- Props: `{ label: string | null; note: string | undefined }`.
- **When `label` is null** (initial position): the title is `Starting position` and the text is `Step forward to see why each move is played.`
- **When the note is `undefined`** (it shouldn't happen; the data tests guarantee coverage): the title is `Why {label}` and the text is `No note yet.`
- Styled as a card: `--accent-light` left border 4px, padding 12px, `background #f8fafc`.

**`ExplorePanel`** (it keeps its local cursor and `key`):
- **Position:**
  - `fen` = `cursor === -1 ? DEFAULT_POSITION : moves[cursor].fen`.
  - `evaluation = EVALS.evals[positionKey(fen)]`.
- **Note:** for the move at the cursor, `NOTES.notes[moveKey(fenBefore, moves[cursor].uci)]`, where `fenBefore` is the previous move's fen or `DEFAULT_POSITION`. The label is `moveLabel(cursor, san)`.
- **Board:** `<StudyBoard fen evaluation options={{ id: 'explore', allowDragging: false, squareStyles }}/>`.
- **Info column**, top to bottom:
  1. `panel-opening`
  2. the stats line
  3. `MoveNote`
  4. step buttons, in a row: `step-start` (`⏮`, cursor → −1), `step-prev`, `step-next`, `step-end` (`⏭`, cursor → last)
  5. `line-moves`
- **Keys:** Home/End on `window` join ←/→, in the same effect.
- **Disabled buttons:** `step-start` and `step-prev` when cursor is −1; `step-next` and `step-end` when cursor is last.

**`PracticePanel`:**
- **Board:** `<StudyBoard fen={drill.fen} evaluation={EVALS.evals[positionKey(drill.fen)]} options={{ id: 'practice', allowDragging: true, onPieceDrop, onSquareClick, squareStyles, arrows }}/>`.
- **Info column**, top to bottom:
  1. A `div.drill-header` row: `drill-status` text, then `drill-restart` (`className="btn-primary"`: `--accent` background, white text, label `↺ Restart`), then `drill-next`.
  2. `drill-hint`, when shown.
  3. `MoveNote` for the **last move played**:
     - `const line = replayUcis(drill.moves)`, memoized on `drill.moves`.
     - `fenBefore` is `line.at(-2)?.fen ?? DEFAULT_POSITION`, the move is `line.at(-1)`, and the label is `moveLabel(line.length - 1, san)`.
     - With no moves yet, `label` is null.
  4. `drill-line`.
- Remove `.drill-buttons`.

## 5. Tests

### 5.1 Vitest

**`src/tree/annotations.test.ts`:** every example in §4.1, plus these:
- `positionKey` ignores the halfmove and fullmove clocks.
- `moveKey` format.
- `winningChances` is monotonic, symmetric (`wc(-x) = -wc(x)`), uses the clamp, and gives mate a larger magnitude than cp 1000.
- `whiteShare({cp:0})` = 0.5.
- `showablePositions` and `showableMoves` on a small hand-built 2-band `OpeningTree`, where both bands share a node:
  - dedup works and order is stable;
  - the trunk comes first;
  - `mover` and `plyBefore` are correct;
  - `fenBefore` of the first move is `DEFAULT_POSITION`.
- `learnerRepliesTo` collects replies from both bands, returns `['Nf3']` for the `1…e5` key, and returns `[]` for a White-move key.
- `showableMoves` includes `fenAfter` and `lineSan` correctly.
- `replayUcis(['e2e4','e7e5'])` gives SANs `['e4','e5']` with the correct fens, and an illegal move throws.

**`scripts/stockfish.test.ts`:** uses the **real** engine (no mocks).
- Wrap it in `describe(…, { timeout: 60_000 })`. If engines start in `beforeAll`, pass `60_000` as the hook timeout too.
- Use `depth: 10` and `workers: 2` unless a case says otherwise.
- **Single engine:**
  - The start position gives cp in (0, 100).
  - The position after `1.e4` (Black to move, `rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1`) gives cp > 0 in White's view. The spike measured +30 at depth 10.
  - `r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4` at **depth 20** gives cp < 0. The spike measured −71 at depth 20 but **+47 at depth 10**, so don't use depth 10 for this case.
- **Mates:**
  - The position before Qxf7# (White to move) gives `{mate: 1}`, and Fool's mate (Black to move) gives `{mate: -1}`.
  - Build these FENs with chess.js in the test and assert that the mating move exists.
- **Errors:** a checkmated position (game over) rejects.
- **`evaluateAll`:** 6 FENs with 2 workers give 6 results keyed by `positionKey`, identical to sequential `evaluate` results (determinism). It also calls `onResult` 6 times.
- **Cleanup:** after `close()`, the child process has exited. Assert this through an exposed `pid` and `process.kill(pid, 0)` throwing, or a similar check.

**`src/data/italian.evals.test.ts`** (S2) and **`src/data/italian.notes.test.ts`** (S3): §4.5.

### 5.2 Playwright (`e2e/app.spec.ts`)

Keep all 8 existing tests passing. The test-writer adjusts selectors only if the layout change truly requires it. Load `EVALS`/`NOTES` with `readFileSync` and compute expectations with the `src/tree/annotations.ts` helpers.

Add these tests:
9. **Board-first layout** (Explore, default):
   - The `.board-wrapper` box is ≥ 550px wide.
   - It's horizontally right of the `.tree-panel` box.
   - The `eval-bar` box is immediately left of the board, within 12px, and its height equals the board height ±2px.
10. **Explore eval and note:**
    - Click the node `root.children[0]`. With the cursor at the end of its line:
      - `eval-bar`'s `data-eval` equals `formatEval(EVALS.evals[positionKey(lastFen)])`, and its `aria-valuenow` equals `Math.round(whiteShare(ev) * 100)`;
      - after a 300ms wait for the transition, the `.eval-bar-white` box's height ≈ `whiteShare(ev) × eval-bar height` (±3px), and its bottom edge equals the bar's bottom edge (±2px);
      - `move-note-title` reads `Why <moveLabel(last)>`;
      - `move-note-text` equals the note for that move.
    - `step-start` → the title reads `Starting position`, `data-eval` equals the start position's, and `step-start` is disabled.
    - `step-end` → back at the last move.
    - Keyboard: `Home` → start, `End` → end.
11. **Practice note, eval and prominent restart:**
    - On `/?seed=42`, in Practice, play `e2→e4`.
    - After Black's reply, `move-note-title` reads `Why 1…e5` and the text equals that note.
    - `data-eval` matches the current position.
    - The `drill-restart` box's top is above the board's vertical midpoint, it lies inside the `.info-column` box, and it has class `btn-primary`.
    - Clicking it → `drill-line` is empty and the title reads `Starting position`.

## 6. Stages (Phase 2)

- [x] **S1 Annotation helpers (TDD):**
  - Add types, `src/tree/annotations.ts` and `replayUcis` in `format.ts`; a test-writer writes `annotations.test.ts` (and the `replayUcis` cases, appended to `format.test.ts`) first.
  - Create `docs/active/study-board.decisions.md`, seeded from §2.
- [x] **S2 Stockfish evals (TDD for the client):**
  - `npm i -D stockfish@19.0.0`.
  - A test-writer writes `scripts/stockfish.test.ts`. Then implement `scripts/stockfish.ts` and `scripts/build-evals.ts`.
  - **Run `npm run build-evals`** (about 5 min), which produces `italian.evals.json`. Add the declarations and `EVALS`.
  - A test-writer writes `italian.evals.test.ts`, and it must pass.
- [x] **S3 Notes content:**
  - Implement `scripts/notes-todo.ts`.
  - A **separate content subagent** authors `src/data/italian.notes.json` from the `notes-todo` JSONL, following the rules in §2/§4.5 and grounded in the eval numbers. Run it in batches by line if needed.
  - Re-run `notes-todo` until 0 are missing. Add `NOTES`.
  - A test-writer writes `italian.notes.test.ts` (before the content is authored, so it starts red), and it must pass.
  - Write `npm run notes-todo -- --all > docs/active/study-board.notes-review.md` for David to skim. It's a scratch file, deleted at close-out.
- [x] **S4 Board-first layout + Explore:** CSS tokens, the grid layout, `StudyBoard`, `EvalBar` and `MoveNote`, and the `ExplorePanel` rework. A test-writer adds e2e tests 9 and 10 first. The existing 8 tests stay green.
- [ ] **S5 Practice:** the `PracticePanel` rework. A test-writer adds e2e test 11 first.
- [ ] **S6 Verify:** run §7, code-reviewer, and close-out (wrap).

## 7. End-to-end verification

```sh
npm run build-evals           # cache-warm: "evaluated 0 new, kept ~260, total ~260", file unchanged (git diff empty)
npm run notes-todo            # last line "# 0/<total> notes missing"
npm run lint && npm run build # clean; dist/ contains no stockfish wasm (ls dist/assets) and is < 1.5 MB total
npm test                      # all green incl. stockfish.test.ts, italian.evals.test.ts and italian.notes.test.ts
npm run e2e                   # all 11 green; screenshots in test-results/
```

Then read `test-results/initial.png` and `explore.png` and confirm visually:
- The board is large and centered, with the eval bar on its left and the tree in the left sidebar.
- The note card is readable in the right column.
