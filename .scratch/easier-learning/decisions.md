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
- **04: `noteFor` stays in `src/components/lineView.ts`, exported, taking the line and a move's index** (`noteFor(notes, line, i)`); `lineView()` and `PracticePanel` both call it. "Out of lineView.ts" read as out of the `lineView()` function, as the ticket's file list (lineView.ts and its test only) has it. Rejected: a new module under `src/tree/` keyed by (position before, UCI), which would leave each caller to find the position before the move.
- **04: Why comes first among the foot's buttons** (Why · Hint · Skip; Why · Review · Play on · Next): the buttons are right-aligned, so Hint and Skip stay put when Why appears after the first move by hand. Rejected: Why last, which moves Hint and Skip left at that moment.
- **04: one open note, by move:** Why opens or closes the note of your last move by hand; a click in This line opens another move's (or closes its own); the open move is underlined in This line, and Why reads as pressed only for its own. Rejected: Why and This line with separate notes, which would need two slots or a rule between them.
- **04: any try at your move, right or wrong, and a Hint press close the note**, not only a move played: the slip line, or the rung asked for, shows in the slot the note held. The move rung's own play (a Learning or Known move, after 700 ms) closes it too, and is not held. Rejected: closing on a correct move only, which hides a wrong try's "not quite" behind the note.
- **04: a closed note lets the held ply and the next line go after their full time** (550 ms, 2.2 s from closing), not the time left. Rejected: resuming the time left, which needs a clock in state for no visible gain.
- **04: Next and Enter still go on while a note is open;** only the timer waits. Rejected: holding Next too (it is an explicit action).
- **04: in This line only a move with a note is a button;** the others stay text (nothing to open). The hold covers every ply at the normal pace, so also your settled move playing itself after the replay. Rejected: every move a button.
