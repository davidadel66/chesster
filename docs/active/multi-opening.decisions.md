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
