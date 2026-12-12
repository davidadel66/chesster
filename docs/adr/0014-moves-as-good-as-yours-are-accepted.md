# Moves as good as yours are accepted, and every move says what it costs

Status: accepted (David, 2026-12-12: "yes do all of them", on the learning-UX review's four changes, with the review's slip rule). Unparks the Practice half of the simple engine verdict (`docs/BACKLOG.md`). Spec: `.scratch/easier-learning/spec.md`; decisions: `.scratch/easier-learning/decisions.md`.

Practice marked every move but the taught one "not quite", though in at least 712 of 1,084 taught positions another move is within 20 cp of it; trying one was a slip that reset Known. And a wrong move rarely said what it cost: the line needs the evals of both positions, and the evals cover tree positions only, so 18 of 29,759 legal wrong moves had one (none in five openings).

Decided:

- **Every move tried where Practice asks for yours has a cost**, from the cost table `build-costs` commits in each `<id>.evals.json` (easier-learning 03). `consequence()` reads the evals when both positions have one, else the table.
- **Within 20 cp of the taught move is also good** (`equal`): ADR 0009's margin, the one `build-tree` picks your move by, so Practice never calls a move good that the picker would not have taught. It reads "{san} is also good · this line plays another", in a neutral tone: not struck through, no "not quite", no red flash; the hidden status says "Also good". Nothing names the taught move.
- **On a New move it is no slip.** It was a guess from the cue; the move is shown (the ladder's move rung) and you play it, and the review is clean. **On a Learning or Known move it is a slip**, still in the neutral tone, climbing the ladder like any wrong try: the repertoire move wasn't recalled. `cleanReview` (`src/practice/hint.ts`) is the one rule, and it also decides the session's slip.
- **Any other move says what it costs** with the existing texts (also playable, gives up some of your edge, costs about n pawns, allows or misses a forced mate), now in every opening. Punish follows the same rules.

## Considered Options

- **Accept an equal move outright and go on down its line**: the tree teaches one move a position; there is no line to follow after another.
- **No slip on a Learning or Known move either**: a repertoire you never recall would stay Known.
- **30 cp** (the "edge" line): calls moves good that the picker would not have taught.

## Consequences

- The evals files carry the table (about 3–4× their old size; 7–24 kB gzip each), loaded with the opening as before.
- e2e wrong moves are chosen from the table: 1.d4, 1.e3, 1.c4 and 1.Nf3 are all also good against 1.e4.
- Explore still says nothing of other good moves ("Engine prefers" stays in the backlog).
