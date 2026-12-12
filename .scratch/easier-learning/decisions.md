# Easier learning: decisions

## Approved by David (2026-12-12)

After the learning-UX review, Claude proposed four changes and asked whether the diagnosis made sense; David answered "yes do all of them". That approves, with the owner's calls the review listed:

- **The ladder on a New move is shortened** to the free idea cue, then the move (it was idea, piece, move, approved in practice-fork), and **the move is not played by itself on a New move**: you play it. This amends practice-fork's ladder (spec §6) and its decision on the move rung.
- **The simple engine verdict is unparked as far as Practice goes** (`docs/BACKLOG.md`, "The simple engine verdict"): a move within 20 cp of the taught one is also good. The slip rule is the review's recommendation: **no slip on a New move** (it was a guess from the cue), **a slip in a neutral tone on a Learning or Known move** (the repertoire move wasn't recalled).
- **A one-word "Why" text button** in the Practice foot.
- **Main line first**: no owner call needed (a two-way door); recorded in ADR 0012.

## Decided while specifying (Claude, 2026-12-12; two-way doors)

- **Learning and Known moves keep their move rung's auto-play.** The approval covered New moves; making the learner play the shown move everywhere is a later call once David has played this. Rejected for now: one behaviour for every move.
- **Only "four" of the review's sixteen items.** "All of them" answered a table of four; the other twelve stay in the report. Rejected: building all sixteen (several need product calls David hasn't made: repertoire defaults, bot games before a line ends, the eval's point of view).
- **The cost data includes punish positions**, and Punish uses the same rules for also-good and costs, so the two modes don't differ in what a wrong try says.
- **Equal means within 20 cp at `ENGINE_DEPTH`**, the margin `build-tree` uses to pick your move (ADR 0009, `pickMargin`), so "also good" agrees with how the taught move was chosen. Rejected: 30 cp (the current "edge" line), which would call moves good that the picker would not have taught.
