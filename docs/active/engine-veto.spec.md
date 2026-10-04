# Spec: engine-veto

Stop teaching engine mistakes. When the tree's usual pick for White's move (most played with ≥ 45% score) is clearly worse than another commonly played move, the tree teaches the engine's better choice instead. David approved this on 2026-10-03.

This is a lightweight spec: there's one obvious design, so there's no reviewer pass. Status: [ ] = not started, [x] = done.

## Context

- **Builder:** `src/tree/build.ts`'s `pickLearnerMove` chooses White's reply from Lichess `replyPos.moves`.
- **Problem:** today, 7 taught White moves lose ≥ 1.0 by Stockfish. Three of them flip the eval:
  - 4…Nxe4 5.Nxf7: +3.1 → −0.5
  - 4…Nxe4 5.Nxe4: +3.1 → −1.5
  - 6…d6 7.Nc3: −0.2 → −1.8
- **Reusable pieces:**
  - `scripts/stockfish.ts` already has `evaluateAll`: depth 20, a pool, deterministic.
  - `src/tree/annotations.ts` has `positionKey`.
- **Conventions:** see `CLAUDE.md` and `docs/done/study-board.spec.md` (§1.2 conventions, TDD, never import `scripts/stockfish.ts` from `src/`).

## Design

**Params.** `src/openings.ts` `TreeParams` gains two fields; set them in `TREE_PARAMS`:
- `maxLearnerLoss: 100` (centipawns)
- `minCandidateShare: 0.02`

**Types.** `src/tree/types.ts` gains:

```ts
export interface PositionEvaluator { evaluateMany(fens: string[]): Promise<Evaluation[]> } // same order; White's point of view
```

**Annotations.** `src/tree/annotations.ts` gains `evalScore(ev: Evaluation): number`, a sortable number in White's view:
- `{cp}` → `cp`
- `{mate: m}` → `m > 0 ? 100000 - m : -100000 - m`, so a faster mate is more extreme
- `{result}` → `'1-0'` gives `1e6`, `'0-1'` gives `-1e6`, a draw gives `0`

**Builder.** `buildBandTree(opening, band, client, params, evaluator?)` and `buildOpeningTree(..., log?, evaluator?)` gain a trailing optional `evaluator`.
- **Without an evaluator,** behaviour is exactly as today, so the existing tests are untouched.
- **With an evaluator,** after `popular = pickLearnerMove(...)`:
  1. **Candidates:** the `replyPos.moves` with `games / total(replyPos) ≥ minCandidateShare`, in explorer order. Add `popular` if it isn't among them.
  2. **Evaluate:** call `evaluator.evaluateMany(candidates.map(c => playSan(opp.fen, c.san).fen))` **once** per learner decision.
  3. **Best candidate:** the max `evalScore`. Ties go to more games, then to explorer order.
  4. **Veto:** if `evalScore(best) − evalScore(popularEval) ≥ maxLearnerLoss`, the learner move is `best`. Otherwise it's `popular`.
  5. The chosen move flows through unchanged: the node id, `learnerMove` (with that move's own `games`), `fen`, and the next `client.position` path.
  6. Call `log?.('[veto] <band label> <SAN line>: <popular san> → <best san>')` for each override.

  That last step means `buildBandTree` gains an optional `log` param before `evaluator`. `buildOpeningTree` passes its `log` through.

**CLI.** `scripts/build-tree.ts` always passes a real evaluator built on `evaluateAll({ depth: 20, workers: 4 })`.
- Results are cached by `positionKey` in `scripts/.cache/evals-d20.json`, which is gitignored via `scripts/.cache`.
- Only cache misses are evaluated, and the file is rewritten after each `evaluateMany`.

**Out of scope:**
- Choosing moves outside the Lichess candidates; a never-played engine move would have no data under it.
- Engine checks on Black's moves.
- UI changes, including any "engine pick" badge.
- Changing the 45% rule.

## Tests (a test-writer appends; no existing test changes)

**`src/tree/build.test.ts`**, using a fake evaluator (a map from FEN to Evaluation that records each `evaluateMany` call):
- **Keep popular:** popular is kept when the best is < 100 better, at exactly 99 and exactly 100 (the boundary at 100 vetoes).
- **Replace:** popular is replaced when the best is ≥ 100 better. The id, `learnerMove` (san/uci/games), `fen` and the next client path all use the new move.
- **Candidate filter:** the `minCandidateShare` filter applies, and `popular` is still evaluated when it falls below the share.
- **Scoring:** mate beats cp, `result` `'1-0'` beats mate, and ties go to more games.
- **Call count:** `evaluateMany` is called exactly once per learner decision, with FENs in candidate order. It isn't called for reply positions with fewer than `minGames` games.
- **No evaluator:** the output is identical to today.
- **Log:** `log` receives a `[veto]` line per override.

**`src/tree/annotations.test.ts`:** `evalScore` ordering:
- mate 1 > mate 5 > cp 2000 > cp 0 > cp −2000 > mate −5 > mate −1
- `result` extremes, with a draw equal to 0.

## Stages

- [x] **E1 Code (TDD):** params, types, `evalScore`, builder veto and the CLI evaluator. Gates: `npm test`, lint and build.
- [x] **E2 Regenerate data:**
  1. Run `npm run build-tree`, which needs `LICHESS_API_KEY`; cached Lichess calls make this fast, and only new subtrees hit the network. Paste the `[veto]` lines.
  2. Run `npm run build-evals` to evaluate the new positions.
  3. `italian.tree.test.ts` and `italian.evals.test.ts` must pass. If a band falls outside 15–150 nodes, stop and report.
- [ ] **E3 Notes delta:** a content agent removes notes for moves that are no longer showable, and writes notes for new moves using the same rules. `italian.notes.test.ts` must pass and `notes-todo` must report 0 missing.
- [ ] **E4 Verify:**
  - Run `npm test`, lint, build and `npm run e2e` (all green).
  - Re-run the "taught White moves losing ≥ 1.0 vs the position before" check. Every remaining case must be one where no candidate was ≥ 1.0 better.
  - Run the code-reviewer, then close out.
