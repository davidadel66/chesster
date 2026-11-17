# Your move is the engine's best among the moves players choose

Status: accepted (David, 2026-11-16); supersedes ADR 0001, and with it the engine veto (`docs/done/engine-veto.spec.md`) and "Learner's move = most-played reply that scores ≥ 45%" in `docs/decisions.md`. Spec: `.scratch/one-tree/spec.md`.

At each position where you move, the candidates are the moves played in at least 5% of the position's games (all ratings pooled); where your move's line will be expanded, those with at least `minGames` (300) games come first, so the line continues. Stockfish (depth 20) evaluates every candidate; your move is the best, except that when other candidates score within 0.2 pawns (20 centipawns) of the best, the most played of them is taught. Decided by David: the engine's raw top move is often a move nobody plays, with no games after it, so the tree would end there; and opening moves are often within a tenth or two of each other, where the popular one is the one you'll meet the answers to.

The old rule (the most played move scoring at least 45% for you, overruled by the engine only when a commonly played move was a full pawn better) taught moves that scored well at a level but were worse than an equally common move. With one pooled tree a move's score mixes all ratings and says little, so the engine decides and popularity only breaks near-ties.

## Considered Options

- **The engine's top move, played or not**: the tree would end after it (no explorer games), and you'd learn moves no opponent has answers recorded for.
- **Keep ADR 0001 with the veto**: popularity first, engine only for blunders of a pawn or more; it taught clearly second-best moves.
- **A 2% candidate floor** (the veto's): rarer moves win more often and their lines end soon; 5% is ADR 0001's floor and keeps every candidate a real choice.
- **Chained ties** (A within 0.2 of B within 0.2 of C): the window could drift far below the best; it is anchored at the best score.
