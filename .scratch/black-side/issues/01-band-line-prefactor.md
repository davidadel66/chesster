# 01: Prefactor: band line and side-aware helpers

**What to build:** make the tree helpers side-aware so the Black slices become small, with no visible change for White. "The moves before the branches" gets one definition, the **band line**: the trunk plus the root's first move when there is one. Every consumer that used the trunk to mean that switches to the band line. Scoring and parity are decided by the tree's side instead of assuming White. See the spec: "Band line", "Tree view helpers", "Stats".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] The opening config's and tree file's side field accepts `'white' | 'black'`; every existing opening is still `'white'`.
- [x] `bandLine(tree, band)` and `bandLineSan(tree, band)` exist. They return the trunk (plus the root's `learnerMove` when present) and are covered by unit tests, including a fixture root with a first move.
- [x] Line moves, showable moves, node-at-ply and the root card all use the band line. A fixture with a root first move shows it in each of them (unit tests).
- [x] `povScore(eval, side)` exists: White returns the existing score and Black returns its negation, for cp, mate and result evals.
- [x] Showable moves carry `role: 'learner' | 'opponent'`, decided by the tree's side.
- [x] The learner-replies lookup decides parity by the tree's side.
  - For a trunk opponent move it returns the next band-line move.
  - For the last trunk move, when the first move differs by level, it returns the distinct first moves in level order.
  - For a tree opponent move it returns the node's `learnerMove`.
  - For keys of your own moves it returns nothing.
- [x] Stats computation takes the side (default White), and the punish rate is measured with your-side scores. White stats are unchanged.
- [x] Whole-object fixtures in the existing annotations tests gain `role`; no White expectation changes otherwise.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass, and the committed data files are untouched.
