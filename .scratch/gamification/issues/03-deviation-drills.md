# 03: Deviation drills: mistakes in the tree, Punish mode in Practice

**What to build:** `build-tree` keeps the opponent's common mistakes with the engine's punishing move; Practice gets a Punish mode; punishes are your moves in progress. See the spec: "Deviation drills".

**Blocked by:** None (can start immediately; shares `PracticePanel` with 01, rebase on it)

**Status:** ready-for-agent

- [ ] **Types and builder:** `TreeNode.mistakes: Mistake[]` (`{ san, uci, share, games, punish: { san, uci }, gain }`, default `[]`). In `build-tree`, at each node with a taught move: candidates = explorer moves with share ≥ 0.02 and games ≥ `minGames` that aren't replies; evaluate the position after each with the `PositionEvaluator`; keep up to three whose best answer leaves you ≥ 1.0 pawn better than the node's eval (mate = 10). Unit tests with a fake evaluator and explorer.
- [ ] **Evals and notes:** `build-evals` also evaluates positions after each mistake and after each punish; `notes-todo` lists punish moves as showable (role learner). Data tests: punishes legal, positions evaluated. Regenerate the data for every available opening and write notes for the new punish moves.
- [ ] **Progress:** the membership index gains `punishKeys` per level (default `[]`); mastery reports taught and punish separately; `recordReview` is unchanged.
- [ ] **Punish mode:** a Lines / Punish toggle in the Practice header. The picker (pure, in `src/practice/punish.ts`): due punishes first, then New within the session allowance, then caught up (Review anyway: weighted by the mistake's share). The board plays the line to the node, the opponent plays the mistake, then the usual attempt / Hint / Show move flow; one review per punish.
- [ ] **Explore:** a dimmed "Common mistakes" chip row under the replies; clicking plays the mistake and the punish on the board.
- [ ] **CONTEXT.md:** Mistake, Punish.
- [ ] **E2E:** Punish mode serves a mistake, a clean punish records a review visible on `#/progress`; the Explore row shows and plays a mistake.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
