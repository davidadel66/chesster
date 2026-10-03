# Decisions: opening-tree

## Only opponent (Black) moves branch; the learner gets one reply per position
**Why:** Teaches one repertoire; keeps the tree small.
**Date:** 2026-10-03

## Learner reply = the most-played move among those scoring ≥ 45% for White (fallback: most-played)
**Why:** "Most likely" is the product's premise, but amateur-popular traps (3…Nd4 4.Nxe5?, 23%) must not be taught.
**Date:** 2026-10-03

## Precompute data offline into `src/data/italian.tree.json` (committed)
**Why:** Explorer needs auth + 20 req/min; learners need no login, instant load.
**Date:** 2026-10-03

## Three bands, each its own tree: Under 1400 `[0,1000,1200]`, 1400–1800 `[1400,1600]`, 1800+ `[1800,2000,2200,2500]`; default 1400–1800
**Why:** Opponent choices differ by level; 3 bands keep fetch time tolerable.
**Date:** 2026-10-03

## Speeds `blitz,rapid,classical`
**Why:** Bullet is noisy; correspondence is engine-driven.
**Date:** 2026-10-03

## Tree root = the position after the trunk `1.e4 e5 2.Nf3 Nc6 3.Bc4`
**Why:** Earlier Black deviations aren't the Italian.
**Date:** 2026-10-03

## One canvas node = "opponent plays X → learner answers Y"
**Why:** Halves node count; reads like the lesson.
**Date:** 2026-10-03

## Pure tree, no transposition merging
**Why:** Simpler; transpositions are rare within 6 levels.
**Date:** 2026-10-03

## Pruning (tunable): keep child if share ≥ 5%, max 5 children; expand only if path share ≥ 5%, ≥ 300 games, depth < 6
**Why:** Targets roughly 15–150 nodes per band: a readable board, about 10 min of API time per band.
**Date:** 2026-10-03

## Custom tidy-tree layout (no dagre): x by depth, leaves stacked in DFS order, parents centered
**Why:** Guarantees "most popular line on top" and no overlaps; dagre's crossing minimization doesn't.
**Date:** 2026-10-03

## Practice picks opponent moves weighted by share; RNG seedable via `?seed=<int>`
**Why:** Real frequency is the point; seed makes e2e deterministic.
**Date:** 2026-10-03

## S1: package name `chess` (template default was `app`)
**Why:** The spec doesn't name the package; `app` was just the scratch dir name, so it takes the repo's name.
**Date:** 2026-10-03

## S1: `src/main.tsx` imports `./App` extensionless
**Why:** The template imported `./App.tsx`; §1.2 says `src/` uses extensionless relative imports.
**Date:** 2026-10-03

## S1: `tsc -b` with `tsconfig.tools.json` before `scripts/` and `e2e/` exist
**Why:** No workaround needed — `playwright.config.ts` exists, so the config always has at least one input and never hits "No inputs were found".
**Date:** 2026-10-03
