# 02: 5% floor for your move (ADR 0001)

**What to build:** your move becomes the most-played move among those played in at least 5% of games that score at least 45% for you; when none qualify it falls back to the most-played move, and the engine veto still applies. Then the five White openings are rebuilt one at a time so their trees follow the rule. Only the Ruy Lopez should change picks. See ADR 0001 and the spec: "The rule for your move" and "White rebuild".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] The tree parameters gain `minLearnerShare: 0.05`, used by the builder's pick for your move. The veto's own 2% candidate floor is unchanged.
- [x] Builder unit tests (fake explorer):
  - a 46%-scoring move with 3% share loses to a 44% main move;
  - a 6%-share move scoring 50% beats a 42% main move;
  - with no qualifying move, the pick falls back to the most-played move.
- [x] Existing builder tests change only where the floor changes a fixture's pick, and each change is listed in the commit message.
- [x] Each White opening is rebuilt by id (never with a no-argument build).
  - The Italian, Scotch, London and QG tree files differ only in `params` and `generatedAt`.
  - The Ruy Lopez changes two picks:
    - u1400 …Qd4 Ng4 Qxe4+ Ne3 Be6 → O-O;
    - 1800+ Marshall …O-O c3 d5 → exd5.
  - Their subtrees change with them, and any other differences are reported before committing.
- [x] The new Ruy positions have evals, the new showable moves have notes (notes-todo reports 0 missing), and the Ruy stats are rebuilt.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
