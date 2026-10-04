# Spec: multi-opening

Chess Tree grows from 1 opening to 5, all with White as the learner:
- Italian Game
- **Ruy Lopez**
- **Scotch Game**
- **London System** (1.d4 d5 2.Bf4)
- **Queen's Gambit** (1.d4 d5 2.c4)

David chose these on 2026-10-03. Each opening gets the full pipeline: its tree (with the engine veto), Stockfish evals, and notes. A stats file feeds the upcoming 3D openings gallery (a separate spec, `openings-gallery`).

Status: [ ] = not started, [x] = done.

## 1. Codebase context

Read `CLAUDE.md` and `docs/done/*.decisions.md` first. Facts from the audit:

**Config:** `src/openings.ts` has a single `ITALIAN: OpeningConfig`. `BANDS`, `SPEEDS` and `TREE_PARAMS` are global and stay shared.

**Data:**
- `src/data/tree.ts` statically imports `italian.{tree,evals,notes}.json` and exports the singletons `TREE`/`EVALS`/`NOTES`. Each JSON has a `.d.json.ts` type shim, using the `allowArbitraryExtensions` trick.
- **Singleton consumers:** `App.tsx` (TREE everywhere, plus the hardcoded h1 `Italian Game`), `PositionNode.tsx` (TREE trunk for the root label), `lineView.ts` (EVALS/NOTES), `PracticePanel.tsx` (all 3) and `LandingDemo.tsx` (TREE).

**Routing:** `route.ts` has `Route = 'landing' | 'italian'`; `Root.tsx` renders `<App/>` for `'italian'`. The landing CTAs link to `#/italian`.

**Scripts:** `build-tree.ts` builds only `ITALIAN` into `italian.tree.json`. `build-evals.ts` and `notes-todo.ts` hardcode the Italian paths. `scripts/.cache` (explorer responses and the d20 eval cache) is keyed by URL or position, so it's **shareable** across openings.

**Tests:** `src/data/italian.{tree,evals,notes}.test.ts` hardcode the Italian trunk, its name and the cp range after 3.Bc4. `material.test.ts` and `format.test.ts` read `italian.tree.json`. e2e uses `#/italian` (about 21 gotos), the text `Italian Game`, and `e2e4`/`e7e5` in the practice tests.

**Hard constraints** (the drill and the builder assume them):
- The learner is White.
- **The trunk length is odd**, so it ends on White's move and the root has Black to move.

All 5 trunks satisfy this:

| Opening | Plies | Moves |
|---|---|---|
| Italian | 5 | e4 e5 Nf3 Nc6 Bc4 |
| Ruy Lopez | 5 | e4 e5 Nf3 Nc6 Bb5 |
| Scotch | 7 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 |
| London | 3 | d4 d5 Bf4 |
| Queen's Gambit | 3 | d4 d5 c4 |

**Notes are per opening.** The same `moveKey` (e.g. 2…Nc6) appears in several openings with different `learnerRepliesTo`, so each opening keeps its own notes file. They're never merged.

## 2. Decisions

| Decision | Why |
|---|---|
| `OPENINGS` registry in `src/openings.ts`, with ids `italian`, `ruy-lopez`, `scotch`, `london` and `queens-gambit` | One source of truth for scripts, routes and the gallery |
| Data files named `src/data/<id>.{tree,evals,notes}.json`; each has a `.d.json.ts` shim; loaded **lazily** per opening via `import()` | Each opening becomes its own chunk, which keeps the initial bundle small and fixes the >500 kB warning |
| Study data reaches components through React context `OpeningDataContext` (`useOpeningData()`), replacing the `TREE`/`EVALS`/`NOTES` singletons | Many consumers; threading props through every one is noisy |
| Routes: `#/learn/<id>` is the study app; **`#/italian` stays as an alias** for `#/learn/italian`; `#/openings` is reserved for the gallery and renders a placeholder list until that feature lands | Existing e2e and links keep working; the gallery has its route ready |
| Scripts take an optional positional opening id (`npm run build-tree -- ruy-lopez`). With no id they process **every** opening | Lets one opening be rebuilt at a time; this replaces the old "no CLI flags" fence |
| **Stats file:** `npm run build-stats` writes `src/data/openings.stats.json`, built by pure functions in `src/tree/stats.ts` | The gallery needs real numbers; keeping it pure makes it unit-testable |
| Notes for the 4 new openings are written by **one content agent per opening, in parallel** (separate files). They use the same rules and tests as the Italian | About 1000 notes in total; separate files allow safe parallelism |

## 3. Out of scope

- The 3D gallery UI (the `openings-gallery` spec).
- Landing redesign.
- Black repertoires.
- Changing the tree params, veto or notes rules.
- An opening switcher beyond a header link to `#/openings`.
- Merging notes across openings.
- Covering 1.d4 Nf6 lines (both d4 trunks assume 1…d5).
- Vite `manualChunks` and vendor splitting.
- Prefetching other openings.
- Remembering the last opening.
- Rewriting the Italian notes.

## 4. Interfaces

### 4.1 `src/openings.ts`

```ts
export type OpeningId = 'italian' | 'ruy-lopez' | 'scotch' | 'london' | 'queens-gambit';
export interface OpeningConfig { id: OpeningId; name: string; learner: 'white'; trunk: string[]; blurb: string } // blurb = one sentence for the gallery
export const ITALIAN: OpeningConfig      // unchanged id/name/trunk + blurb
export const RUY_LOPEZ: OpeningConfig    // name 'Ruy Lopez', trunk ['e2e4','e7e5','g1f3','b8c6','f1b5']
export const SCOTCH: OpeningConfig       // name 'Scotch Game', trunk ['e2e4','e7e5','g1f3','b8c6','d2d4','e5d4','f3d4'] (7 plies; 2026-10-03: extended past 3…exd4 4.Nxd4 because at 1800+ 3…exd4 is ~90% and the root had a single branch)
export const LONDON: OpeningConfig       // name 'London System', trunk ['d2d4','d7d5','c1f4']
export const QUEENS_GAMBIT: OpeningConfig// name "Queen's Gambit", trunk ['d2d4','d7d5','c2c4']
export const OPENINGS: OpeningConfig[] = [ITALIAN, RUY_LOPEZ, SCOTCH, LONDON, QUEENS_GAMBIT];
export function openingById(id: string): OpeningConfig | undefined
export const AVAILABLE: OpeningId[]   // ids whose tree, evals AND notes files all exist — lives HERE (not in registry.ts) so scripts/e2e can import it; edited by hand as data lands (O3)
```

**Builder type:** `buildBandTree`/`buildOpeningTree` take `Pick<OpeningConfig, 'name' | 'learner' | 'trunk'> & { id: string }`. That keeps `build.test.ts`'s `castle-test` fixtures valid; nothing else changes in the builder.

Each `blurb` is one plain sentence of at most 120 characters, written by the executor. Example for the Italian: "Develop fast and aim the bishop at f7, Black's weakest square."

**Validation:** every trunk must have odd length, and every trunk must be legal (replayed with chess.js). Both are unit-tested.

### 4.2 Data loading (`src/data/registry.ts`, replacing `src/data/tree.ts`)

```ts
export interface OpeningData { config: OpeningConfig; tree: OpeningTree; evals: EvalTable; notes: NoteTable }
export function loadOpening(id: OpeningId): Promise<OpeningData> // explicit per-id dynamic imports (no import.meta.glob)
export const OpeningDataContext: React.Context<OpeningData | null>
export function useOpeningData(): OpeningData // throws if no provider
```

**`loadOpening`:**
- Caches its promise per id.
- Uses explicit `import('./italian.tree.json')`-style calls in a `switch` over `AVAILABLE` ids, with three `import()`s per opening, so three chunks.
- Rejects for ids not in `AVAILABLE`.

**`Root`, for a `learn` route:**
- If the id isn't in `AVAILABLE`, it renders `<NotFound/>` synchronously. `NotFound` lives in `src/components/NotFound.tsx`: `<div data-testid="not-found">` with a `brand-link` and an `Openings` link.
- Otherwise it renders `<Suspense fallback={<div data-testid="loading">Loading…</div>}><LearnRoute key={id} id={id}/></Suspense>`.
  - `LearnRoute` calls React 19 `use(loadOpening(id))`; the promise cache makes this safe.
  - It renders `<OpeningDataContext.Provider value={data}><App/></OpeningDataContext.Provider>`.

**Landing:**
- `Landing.tsx` calls `loadOpening('italian')` at **module scope**, so the preload starts as soon as the landing chunk evaluates.
- `LandingDemo` is wrapped in `<Suspense fallback={null}>` and gets data via `use(loadOpening('italian'))`, **before** its cursor `useState`, so the reduced-motion initializer still runs on first render with data.
- **Consumers:** every former `TREE`/`EVALS`/`NOTES` consumer reads `useOpeningData()`.
  - Pure helpers keep taking explicit arguments: `lineView` gains `evals`/`notes` params, and `ExplorePanel`, `PracticePanel` and `LandingDemo` pass them from `useOpeningData()` (or, for the demo, from its loaded data).
- **Header:**
  - The h1 becomes `config.name`.
  - The trunk comes from `tree.trunkSan`.
  - An `<a href="#/openings" data-testid="nav-openings">Openings</a>` link sits next to the brand.

### 4.3 Routing (`src/route.ts`)

```ts
export type Route = { name: 'landing' } | { name: 'openings' } | { name: 'learn'; openingId: string };
export function parseRoute(hash: string): Route
```

Normalise the hash by stripping one leading `#`, then one leading `/`, then lowercasing. The rules are applied in order; exact segments only, so a trailing slash makes it landing:

| Hash remainder | Route |
|---|---|
| `''` | landing |
| `'openings'` | openings |
| `'italian'` | learn `italian` (alias) |
| `'learn/<id>'`, where `<id>` matches `[a-z-]+` | learn `<id>` |
| anything else | landing |

`useRoute()` uses the same `useSyncExternalStore` pattern, returning a **memoized** snapshot (compare by hash string) so the object identity is stable.

**`#/openings` placeholder** (until the gallery lands), in `src/components/OpeningsPlaceholder.tsx`, with a `brand-link`: `<div data-testid="openings-placeholder">` holding a list of links, `<a data-testid="opening-link-<id>" href="#/learn/<id>">{name}</a>`, for each `AVAILABLE` id.

### 4.4 Scripts

- **CLI argument:** the opening id is the **first argument not starting with `--`**. Flags such as `--all` keep working. An unknown id exits 1 with an error.
- **With no id:**
  - `build-tree` processes every `OPENINGS` entry.
  - `build-evals`, `notes-todo` and `build-stats` process every opening **whose tree file exists**. `build-stats` additionally needs the opening to be in `AVAILABLE`.
- **`notes-todo` output:**
  - Each JSONL line gains `openingId`.
  - The trailer is one line per opening: `# <id>: <missing>/<total> notes missing`.
  - `--all` prints one Markdown table per opening under a `## <name>` heading.
- **Paths** are derived from the id: `src/data/${id}.tree.json` and so on.
- **`build-tree`** logs `=== <name> ===` before each opening.
- **`notes-todo`** treats a missing notes file as empty.
- **New `scripts/build-stats.ts`** (`npm run build-stats`):
  1. For every `AVAILABLE` opening and every band, fetch two explorer positions through the cached client: the **start position** (`play=[]`) and the **root** (`play=trunk`).
     - Verified 2026-10-03: an empty `play=` returns the start position, about 2.0B games at 1400–1800.
  2. Pass them, with the tree and evals, to `computeOpeningStats`.
  3. Write `src/data/openings.stats.json` as `{ generatedAt, openings: Record<OpeningId, Record<BandId, OpeningBandStats>> }`.

  It needs `LICHESS_API_KEY`, but most calls hit the cache.

### 4.5 `src/tree/stats.ts` (pure)

```ts
export interface OpeningBandStats {
  reach: number;          // root total games / start-position total games (0..1)
  games: number;          // total(rootPos)
  white: number; draws: number; black: number; // root W/D/L as fractions summing to 1 (±1e-9)
  evalAtRoot: Evaluation; // from evals[positionKey(root.fen)]
  lines: number;          // leaf count of the band tree
  maxDepth: number;       // max node depth
  nodes: number;
  opponentMoves: number;  // count of non-root nodes (each = one opponent move)
  punishable: number;     // non-root nodes whose opponent move swings eval ≥ +100cp for White: evalScore(after opp move) − evalScore(before) ≥ 100, using evals (positions before/after the opponent move)
  punishRate: number;     // punishable / opponentMoves (0 when opponentMoves is 0)
  topReplies: { san: string; share: number }[]; // root.children's opponent moves, in order (max 5)
  opening: Opening | null; // the band root's opening (eco + name), for the gallery title
  branches: { san: string; share: number; reply: string | null; children: { san: string; share: number }[] }[];
  // for the 3D gallery: one entry per root child (≤5): opponentMove san/share, the learner reply san (null if none), and that child's own children's opponent moves (≤5 each)
}
export function computeOpeningStats(input: { tree: BandTree; evals: EvalTable; startPos: ExplorerPosition; rootPos: ExplorerPosition }): OpeningBandStats
```

- `evalScore` comes from `annotations.ts`.
- The position before the opponent move is the parent's `fen`; the position after it is the parent's fen with `opponentMove` played (use `playUci`).
- If either eval is missing, the node is not punishable.
- If the **root** eval is missing, `computeOpeningStats` throws.
- `branches` follows `children` order at both levels. The stats test covers its shape on the hand-built band.
- Mate and result evals count through `evalScore`'s ordering. A move that allows mate is punishable.
- The stats file type is `{ generatedAt: string; openings: Partial<Record<OpeningId, Record<BandId, OpeningBandStats>>> }`.

## 5. Tests

**Unit (Vitest), written by a test-writer before the code:**
- **`openings.test.ts`:** the 5 configs and their exact trunks, odd lengths, legality, unique ids, `openingById`, and blurbs ≤ 120 characters.
- **`route.test.ts`:** replace the old cases with the §4.3 table, plus the `#/italian` alias.
- **`stats.test.ts`:** `computeOpeningStats` on a hand-built band with fake explorer positions and evals. Cover reach, W/D/L fractions, lines/maxDepth/nodes, punishable at exactly 100 (yes) and 99 (no), a missing eval (not punishable), and the `topReplies` order.
- **`registry.test.ts`:**
  - `AVAILABLE` ⊆ `OPENINGS` ids.
  - `loadOpening('italian')` resolves with `tree.openingId === 'italian'`.
  - The promise is cached: the same promise comes back on a second call.
  - An unknown id rejects.

**Allowed test edits beyond the new tests:**
- `build.test.ts:153` may add `blurb` to the `ITALIAN` equality check.

**Data tests,** generalized from the Italian ones (the test-writer **renames** them):
- `opening-tree.test.ts` and `opening-evals.test.ts` iterate every `OPENINGS` id **whose tree file exists**, checked with `fs.existsSync`.
- `opening-notes.test.ts` iterates `AVAILABLE`.
- All three load JSON with `readFileSync`, which avoids per-id static imports.
- Per-opening expectations come from the config:
  - `trunkSan` is derived from replaying the config trunk.
  - The `name` equals `config.name`.
  - The root cp lies in [−120, 160] for every opening.
  - The existing invariants stay as they are.
- `material.test.ts` and `format.test.ts` real-data checks iterate `AVAILABLE`. The "some nodes are not level" check holds **across all openings combined**, not per opening.
- `openings-stats.test.ts` checks the committed `openings.stats.json`:
  - Every `AVAILABLE` × band entry is present.
  - Fractions are in [0,1] and W/D/L sum to 1.
  - `reach` is in (0,1).
  - `punishRate` = punishable / opponentMoves.
  - `lines`/`nodes` match the tree.

**e2e** (the test-writer may edit existing tests only as follows):
- `simulatePractice` may be refactored to `simulatePractice(tree, band, seed)`.
- Test 21 may first wait for `move-note-title` to be visible, and only then assert that it shows the last move and stays unchanged for 3s. The lazy data load precedes the first render.
- The CTA/href assertions may accept `#/italian`, which is unchanged.
- Any non-Italian tree JSON is read **lazily**, inside the test that needs it.

**New tests:**
- **24a:**
  - `#/learn/nope` shows `not-found`, and `#/learn/ruy-lopez` before O3 also shows `not-found`, since it isn't in `AVAILABLE`.
  - `nav-openings` from `#/learn/italian` shows `openings-placeholder` with exactly `AVAILABLE.length` `opening-link-*`.
- **24b** (red until O3): `#/learn/ruy-lopez` renders the h1 `Ruy Lopez`, the trunk `1.e4 e5 2.Nf3 Nc6 3.Bb5`, and tree nodes. `opening-link-queens-gambit` → the h1 reads `Queen's Gambit`.
- **25** (red until O3): `/?seed=42#/learn/london` is played to `Line complete!` using `simulatePractice(londonTree, band, 42)`.

O1 gates expect 24b and 25 to be red, and the executor reports that.

## 6. Stages

- [x] **O1 Refactor (TDD):**
  - Write `OPENINGS` (+ blurbs), `registry.ts` + context (only `italian` in `AVAILABLE`), the route changes, the `#/openings` placeholder, the header link, and consumers switched to context.
  - Scripts get the opening argument and derived paths.
  - The data tests are generalized and renamed.
  - Gates: `npm test`, lint, build, `npm run e2e` (all existing tests plus 24 with only the Italian available; 24's Ruy/QG parts are expected red until O2, so report them).
- [x] **O2 Data (long-running, background):** for `ruy-lopez`, `scotch`, `london` and `queens-gambit`, in that order:
  - Run `npm run build-tree -- <id>`, which is rate-limited at about 20–30 min per opening.
  - Then run `npm run build-evals -- <id>`.
  - Paste the band summaries and `[veto]` lines for each.
  - If a band falls outside 15–150 nodes, stop and report.
  - Report each band's **main line**, `mainLineLeaf` as SAN, plus the set of White moves taught after the root.
  - **London check:** if any band's main line has White playing c4, an early Nc3 before Nf3/e3, or capturing on c5 or d5 within its first 4 moves after the root, stop and report. That's a product call for David.
  - Commit the tree and evals per opening, **without** touching `AVAILABLE` (notes don't exist yet). The tree and evals data tests must pass, since they iterate existing tree files.
- [ ] **O3 Notes:**
  - One content agent per new opening, in parallel, each writing `src/data/<id>.notes.json` and following the `docs/done/study-board.spec.md` §4.5 rules.
  - Then the executor adds the four ids to `AVAILABLE`, adds the 12 `.d.json.ts` shims and the `loadOpening` cases, and commits.
  - `opening-notes.test.ts` must pass for all, `notes-todo` must report 0 missing everywhere, and e2e 24b and 25 must go green.
- [ ] **O4 Stats:** `stats.ts` (TDD), `build-stats`, the committed `openings.stats.json`, and the stats data test.
- [ ] **O5 Verify:**
  - Run all gates: `npm test`, lint, build, and `npm run e2e` (all green).
  - Paste the chunk sizes. A JS chunk over 500 kB is reported, not fixed (`manualChunks` is fenced).
  - Take a Playwright screenshot of each `#/learn/<id>` and read the main lines (sanity check).
  - Update `CLAUDE.md`: commands with opening args, `build-stats`, and the gotcha "scripts/e2e import `AVAILABLE` from `src/openings.ts`, never `src/data/registry.ts`".
  - Run the code-reviewer, then close out.
