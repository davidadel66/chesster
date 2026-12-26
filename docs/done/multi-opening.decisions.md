# Decisions: multi-opening

## O1: `src/tree/stats.ts` lands as a types-only placeholder (the function throws)
**Why:** `tsc -b` includes `src/**`, so the test-writer's `stats.test.ts` (red until O4) would break `npm run build` on a missing module. Same move as study-board S3's notes `.d.json.ts`: the §4.5 types keep the build green while the 26 stats tests stay red; O4 replaces the body test-first.
**Date:** 2026-10-03

## O1: scripts share `scripts/openings-cli.ts` (`selectOpenings`, `selectOpeningsWithTree`, `dataPath`)
**Why:** All three scripts parse the same argument (first non-`--` arg, unknown id exits 1) and derive the same `src/data/<id>.<kind>.json` paths. Naming an opening whose tree file is missing exits 1 in `build-evals`/`notes-todo` with a "run build-tree first" message instead of an ENOENT stack.
**Date:** 2026-10-03

## O1: `build-tree` seeds its veto eval cache from every opening's committed evals file
**Why:** It used to seed from `italian.evals.json` only. Evals are keyed by position and come from the same engine and depth, so every committed file is a valid cache entry (transpositions between openings get a free hit).
**Date:** 2026-10-03

## O1: `build-evals` also prints `=== <name> ===` per opening and prefixes its summary with the id
**Why:** With no argument it processes several openings in one run; the headers keep the log readable. Only `build-tree`'s header is pinned by the spec.
**Date:** 2026-10-03

## O1: `notes-todo` prints the per-opening trailers after all JSONL lines, and no trailer with `--all`
**Why:** The old script printed the trailer only in JSONL mode; keeping all `# ` lines at the end means `tail -5` shows every opening's count.
**Date:** 2026-10-03

## O1: `loadOpening` caches only AVAILABLE ids; other ids get a fresh rejected promise
**Why:** Root never hands an unavailable id to `LearnRoute`, so nothing suspends on those promises, and not caching them keeps arbitrary strings (`constructor`, typos) out of the map.
**Date:** 2026-10-03

## O1: `useRoute`'s snapshot is memoized in module scope by the hash string
**Why:** `parseRoute` now returns an object; `useSyncExternalStore` needs the same object for an unchanged hash or it re-renders forever.
**Date:** 2026-10-03

## O1: NotFound and the openings placeholder share a `.simple-page` layout; the header link is `.nav-link` (muted)
**Why:** Both are a brand bar plus a short column; the gallery replaces the placeholder later, so it gets minimal styling. The nav link sits between the brand and the h1 (§4.2 "next to the brand") and is muted so the opening name stays the header's focus.
**Date:** 2026-10-03

## O1: `build.test.ts`'s CASTLE/PROMO fixtures are typed `Parameters<typeof buildBandTree>[0]` (test-writer edit, coordinator-approved)
**Why:** They were annotated `OpeningConfig`, so §4.1's `id: OpeningId` and required `blurb` broke `tsc -b`; the spec's "builder widening keeps the fixtures valid" only holds once they use the builder's own parameter type.
**Date:** 2026-10-03

## O4: `build-stats -- <id>` merges into the existing stats file; entries for openings no longer AVAILABLE drop out
**Why:** Rebuilding one opening shouldn't wipe the others; `openings` always ends up a subset of AVAILABLE. Naming an opening that isn't AVAILABLE (or has no tree) exits 1.
**Date:** 2026-10-03

## O4: `branches` and `topReplies` cap at 5 via `children.slice(0, 5)`; `branches[].children` is the root child's own children
**Why:** §4.5's "≤5" at both levels; `TREE_PARAMS.maxChildren` is already 5, so the cap only guards hand-built bands. The stats file also exports `OpeningsStatsFile` (the §4.5 file type) for the gallery to import.
**Date:** 2026-10-03

## O4: first stats run (italian) — reach 6.0% / 5.6% / 3.3%, punishable 11/50, 17/65, 5/54
**Why:** Record of the first numbers: the 3 start-position fetches were network calls, the roots were cache hits.
**Date:** 2026-10-03

## O2: Scotch trunk extended to 3…exd4 4.Nxd4 (coordinator decision, spec 148ece4)
**Why:** With the 3.d4 trunk, the 1800+ root had one child (3…exd4 89.6%; d6 4.0% is under `minShare`), failing the data test's "root ≥ 2 children". 4.Nxd4 is the real branch point: the rebuilt roots have 3 / 4 / 5 children.
**Date:** 2026-10-03

## O2: band sizes and vetoes per opening
**Why:** Record of the first build. Ruy Lopez 62 / 42 / 50 nodes, 13 vetoes; Scotch 53 / 55 / 56, 12; London 37 / 51 / 53, 0 (the London check passed: no c4, early Nc3 or capture on c5/d5 in any line); Queen's Gambit 50 / 53 / 46, 1. All four trees were built from one shared explorer and eval cache.
**Date:** 2026-10-03

## O3: AVAILABLE grows one opening at a time as its notes land (coordinator decision)
**Why:** Each opening becomes usable (and its stats are built with `build-stats -- <id>`) as soon as its notes pass, instead of waiting for all four. The commits stage only the AVAILABLE line of `openings.ts` when other edits are pending there.
**Date:** 2026-10-03

## Review fix: a failed opening load shows `load-error`, and Retry reloads the page (not a boundary reset)
**Why:** Without an error boundary a rejected `use(loadOpening(id))` blanked the app. The suggested "evict the rejected promise, reset the boundary" retry doesn't work: Chrome caches a failed module import (Retry made no new request in a Playwright check), a stale chunk after a redeploy needs a fresh `index.html` anyway, and evicting on rejection hands `use()` a new pending promise on the re-render, which re-suspends ("suspended by an uncached promise" warnings) instead of reaching the boundary. So the rejected promise stays cached, `ErrorBoundary` (keyed by id around the learn route's Suspense) renders `LoadError`, and its Retry calls `location.reload()`. The landing demo has its own boundary with a null fallback.
**Date:** 2026-10-04

## Review fix: the Italian preload moved from Landing's module scope into its body
**Why:** Landing is in the main bundle, so the module-scope call fetched the Italian chunks on every route. Calling it first thing in `Landing` still starts the load before the demo suspends; the promise cache makes re-renders free.
**Date:** 2026-10-04

## Close-out
- **Review fix:** failed opening loads show `load-error` with a Retry that reloads the page. Browsers cache a failed dynamic import, so in-place retry can't work. The landing demo fails silently to nothing, and the Italian preload now runs only when the landing renders.
- **Known gap:** with all 5 openings in `AVAILABLE`, the "unavailable id rejects" registry test is skipped and the e2e 24a unavailable loop is empty. They'll cover themselves again when a sixth opening is added before its notes.
- **Known gap:** the main chunk is still 533 kB (React Flow + react-chessboard + chess.js); `manualChunks` is fenced.
- London scores 0 punishable in every band. That's real: its largest opponent eval swing is +71cp.
**Date:** 2026-10-04
