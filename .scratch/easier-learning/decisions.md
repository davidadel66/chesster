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

## Decided while building (agent, 2026-12-12; two-way doors)

- **01: the main-line order compares share values move by move** (`mainLine` in `src/practice/session.ts`): when two lines' New moves have the same share at a move (sibling replies played exactly as often), the next move decides; a line whose New moves run out first comes after (the same as "then the most New moves"). Rejected: treating the first differing move as decisive by node, so equal shares there fall straight to the most New moves; it would hand those rare ties to the longer line rather than the more played continuation.
- **01: the New tier drops the leaf weight as a tie-break**: after the move-order share and the most New moves, a tie goes to one rng call, as the ticket orders it. Rejected: the heavier leaf before rng (the old tie-break); with equal shares at every New move the leaf weights differ only below your last New move, which says nothing about the lines' New moves.
- **02: without a cue, a Learning or Known move's k-th wrong try reaches the k-th rung of idea, piece, move** (`ladder` in `src/practice/hint.ts`): its first wrong try shows nothing new, the second the piece, the third the move, the same as a move with a cue. Punishes never have cues, so this is how a Learning punish climbs. Rejected: counting the tries against its own two rungs (the first try shows the piece), which breaks the spec's "the second wrong try shows the piece and the third the move" for every punish.
- **02: an illegal try counts as one miss for the ladder**, as it already counted as a slip: on a New move it shows the move; on a Learning or Known move it shows the idea. Only legal wrong tries (`DrillState.wrongAttempts`) climb past that. Rejected: `wrongAttempts` alone, which would make an illegal try a slip with no help at all.
- **02: the Hint button is removed when no rung is left** (the ticket's "gone"), at your move only; while the opponent moves it stays, disabled, as before, so the foot doesn't blink between moves, and names no rung (it read "Hint piece", which on a fresh line would now flicker between two "Hint move"s). Rejected: a disabled "Hint" with nothing to give (the old behaviour); hiding the button while the opponent moves.
