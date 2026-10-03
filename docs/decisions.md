# Decisions

Cross-feature decisions, newest first: date, what, why — a few lines each. Feature-scoped decisions belong in that feature's `docs/*/<feature>.decisions.md`.

## 2026-10-03 — Learner's move = most-played reply that scores ≥ 45%
What: on the learner's turn the tree shows exactly one move: the most-played reply among those scoring at least 45% for the learner, falling back to the most-played reply if none qualify. Only opponent moves branch.
Why: "most likely" is the product's premise, but amateur-popular traps (e.g. 3…Nd4 4.Nxe5?, played 22% of the time and scoring 23%) must never be taught. Applies to every opening added later.

## 2026-10-03 — Opening data is precomputed offline; the browser never calls Lichess
What: `npm run build-tree` fetches from the Lichess explorer with `LICHESS_API_KEY` (from `.env.local`) and commits the result as JSON; the app bundles that JSON.
Why: since 2026-03 the explorer requires an OAuth token and allows about 20 requests/min per user. Live calls would force every learner to log in and wait minutes per tree.
