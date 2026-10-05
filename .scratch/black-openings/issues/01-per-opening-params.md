# 01: Prefactor: per-opening tree parameters

**What to build:** an opening can override the shared tree parameters (the spec's "Per-opening tree parameters"). The tree build uses each opening's merged parameters and records them in the tree file, and the data tests check that each tree recorded its own merged parameters. Nothing visible changes, and White trees stay byte-identical.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] **Config:** an opening config can carry a partial tree-parameter override. A helper returns an opening's merged parameters (shared parameters plus its override).
- [x] **Build:** the tree build uses the merged parameters per opening. Rebuilding any White opening by id from cache changes only `generatedAt` (restore the file afterwards).
- [x] **Builder unit tests (fake explorer):**
  - a path at 3% share expands with a 2% cutoff and stops at 5%;
  - the override changes only what it names;
  - the tree records the parameters it was built with.
- [x] **Data tests:** they compare each tree's `params` with its opening's merged parameters, not the shared ones.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
