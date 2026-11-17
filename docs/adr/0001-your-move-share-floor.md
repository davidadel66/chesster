# Your move must be played in at least 5% of games, for both sides

Status: superseded by ADR 0009 (your move is the engine's best among the moves players choose) on 2026-11-16.

Refines "Learner's move = most-played reply that scores ≥ 45%" in `docs/decisions.md`. Your move is now the most-played move among those played in at least 5% of games that score at least 45% for you (the engine veto still applies), on both sides. Black's main moves often score 42–45%, so without a floor the 45% rule taught fringe sidelines with 2–4% share (…Ng4, …Bd6, …a6) in Black trees. The same floor fixes two White Ruy Lopez picks, one of them backed by only 16 games, so we took one rule for both sides over keeping the White trees byte-identical.
