# One tree decisions

Spec: [spec.md](spec.md). ADRs: `docs/adr/0008-one-tree-per-opening.md`, `docs/adr/0009-your-move-is-the-engines-best-played-move.md`.

## Approved by David (2026-11-16, the brief)

- **2026-11-16 — No levels anywhere: one tree per opening.** David. No level label, menu, Auto, picker or `band` in the UI; progress, readiness, the gallery, Practice and the analysis page are per opening. Supersedes ADRs 0006 and 0007 (ADR 0008).
- **2026-11-16 — Your move is the engine's best among the moves played in at least a minimum share of the pooled games; within 0.2 pawns (20 cp), the more popular.** David: the raw top move can be one nobody plays (the tree would end), and opening moves are often within a tenth or two. Replaces ADR 0001's popular-move rule and the engine veto (ADR 0009).
- **2026-11-16 — The opponent's replies pool every Lichess explorer rating group (0 to 2500), with the existing cutoffs (`minPathShare` 0.05 White, 0.02 Black); mistakes from the same pooled data.** David. The pool leans to mid ratings; the mistakes carry the common low-rated errors (Risks).
- **2026-11-16 — The bot plays at your rating** (the speed you play most of blitz/rapid/classical over 90 days, the newest game, Lichess preferred, Chess.com converted), about 1100 without one; the engine's floor (Skill 0, about 1300) still applies. David.
- **2026-11-16 — Revert auto-level (`56de76f..e698835`) in one commit, keeping the tolerant reader, the Chess.com→Lichess conversion and the Stockfish retry.** David.

- **2026-11-17 — Mistakes come from the games under 1400 (rating groups 0, 1000, 1200), at the positions the pooled tree reaches where it's the opponent's move, with the existing rules; the tree's replies and your moves stay pooled.** David (owner's call 2, after ticket 05's comparison: 15 of the old Under 1400 trees' 109 mistakes survived pooling). ADR 0008 addendum. Ticket 07.

## Decided while writing the spec (two-way doors; agent, 2026-11-16)

- **The tree file keeps `bands` with one entry (`bandId: 'all'`), the stats file one key `all`, each read through one accessor.** Rejected: a flat tree file (a format change across the builder, data tests, the server's trees and every reader, which can't land green beside the data rebuild). Nothing level-shaped reaches the UI, URLs or the progress record's new fields.
- **Candidates are the moves at 5% share or more (`minLearnerShare`, ADR 0001's floor); where the line continues, those with at least `minGames` (300) games come first.** A move under 300 games has no tree after it (expansion stops below `minGames`). Rejected: the veto's 2% floor (rare moves win and their lines end); a games floor everywhere (it would overrule the engine at leaves, where nothing continues anyway).
- **The near set is anchored at the best score, inclusive at 20 cp; the most played of it wins; equal games go to explorer order.** Rejected: chained ties (the window drifts below the best); a score-times-popularity weighting (one more tunable, no clearer).
- **Edge cases:** no move at 5% → the most played move alone; a missing or non-finite score never wins, all missing → the most played candidate; mates and game-over results rank by the existing `povScore`; without an evaluator the most played candidate (fixture tests stay simple).
- **`minLearnerScore`, `maxLearnerLoss` and `minCandidateShare` are removed; `pickMargin` (20 cp) added; the log line `[veto]` becomes `[pick]`.** The 45% score floor goes: with all ratings pooled a move's score says little.
- **Engine budget unchanged per decision**: the 5% candidates are a subset of the veto's 2% ones, one `evaluateMany` per position as today.
- **Ticket 01 restores code and data from `56de76f` with `git restore` and the kept files from `e698835`, rather than `git revert` of the range.** The range holds four merges; a restore is one deterministic step. Docs and `.scratch/` are kept (history; this feature's docs).
- **Ticket 01's reader folds six-level ids onto the three old ones and folds the `legacy` hold back, instead of only dropping unknown ids.** The brief asked for "dropped rather than rejected"; folding also keeps which openings you practised if ticket 01 were ever deployed alone. Any other unknown id is dropped.
- **`SUMMARY_VERSION` 5 in ticket 01 and 6 in ticket 03.** Production stored 4 and re-import runs only when a cursor is older (`<`), so each step must exceed what any deployed app wrote.
- **Progress: new fields `openingIndex` (your move and punish keys per opening), `celebrated.openings` and `rebuild`; the old level-keyed fields are read only for their opening ids.** Rejected: reusing `index` with a new value shape (an older app's reader would reject the record and could save a fresh one over the account's); a `{ all: [...] }` level key inside `index` (level-shaped in the record).
- **Every opening named by any old field (index, punish index, a `legacy` hold, mastery celebrations) is rebuilt from its new tree once, in `Root`, after the account merge.** Rejected: unioning the old keys as the index (mastery would count moves no longer taught); scanning every tree for your move keys (twelve tree downloads for every player).
- **An opening already all Known on the new tree is marked celebrated silently by the rebuild.** No stale "every move Known" toast for a carried-over opening.
- **The writer keeps `index`, `punishIndex` and `celebrated.mastered` present and empty, and writes each game's `bandId` as `'all'`, for an older app in another tab.** The six-level reader drops these instead of rejecting the record. Rejected: omitting them (the six-level reader rejects a game without `bandId`, and with it the record). A later cleanup removes them.
- **A game's stored level is ignored, never a reason to skip the game.**
- **`band=` in an old link is parsed and ignored, whatever its value.** The node opens if the one tree has it, else the root, as today.
- **The app ticket comes before the data ticket, with the accessors falling back to the three-level data's `1400-1800` entry until the data lands.** Each ticket stays green; ticket 05 deletes the fallback. Rejected: data first (it would re-pin every level-id fixture to a single `all` band only for ticket 03 to remove bands); `bands[0]` (Under 1400, whose Italian overflows the landing layout).
- **The landing shows the Italian's one tree; if its root branch count doesn't fit the §01 layout, the layout is fixed, not the data.**
- **The progress page lists one row per practised opening; Practise links carry no band.**
- **Readiness reads the last five bot games of the opening, whatever rating the bot played at.**
- **The bot's rating is your rating rounded to the nearest 50 (1100 without one); Skill 0 under 1320, else UCI_Elo capped at 3190; fixed when the game starts; the summary records the bot's rating (1300 for Skill 0).** No hysteresis (it was for levels).
- **The conversion moves from `src/level/` to `src/rating/` with `yourRating` in ticket 04.** "Level" is a retired word.
- **Your games for the rating: the account's when signed in (loaded once per sign-in and after a visit sync that changed something, restoring `e698835`'s `src/account/accountGames.ts`), the record's imported games when signed out.**
- **The data build seeds the engine cache from `e698835`'s evals files; the notes ticket harvests `e698835`'s notes before writing new ones.** Both are keyed by position, so they apply; the six-level notes cover many of the positions the pooled tree will have.
- **The branch merges to master only after tickets 04 and 06.**

## Owner's calls (open)

1. **Deploying ticket 01 alone.** It is safe for stored records (the reader folds), but it would put the three-level app and its picker back in production for the days the rest takes. Recommendation: don't; merge the branch once, after 04 and 06.
2. ~~**The pooled tree's low-rated coverage.**~~ Decided 2026-11-17: a low-rated mistakes pass (above; ticket 07).

## Decided while building ticket 07 (two-way doors; agent, 2026-11-17)

- **The mistakes are recomputed over the committed trees (`addMistakes`, `npm run build-mistakes`), not by a full rebuild.** Ticket 05's pooled explorer calls weren't kept in the cache, so a full rebuild would refetch about 1,200 positions (an hour) and could drift with the explorer's new games; the recompute fetches only the branching positions at the low ratings (most already cached from the three-level era) and leaves everything but `mistakes` as it was, `generatedAt` too. `build-tree` passes the same `MISTAKE_RATINGS`, so a later full build agrees.
- **Every node with the opponent to move gets the pass, the leaves after your move included** (the pooled build only looked where it expanded). The brief's rule is "the positions the pooled tree reaches where it's the opponent's move", and the Fried Liver's 8…Nb4 / Bd7 / Bc5 (and the Scotch's 6.g4 Nf4 / Bc5) sit at leaves at the depth limit. Leaves after a move under `minGames` (300) games are skipped: no move there can reach 300 games.
- **"Not a reply" = not one of the node's children, by SAN; at a leaf, not one of the moves the tree would keep there** (`keptReplies`: at least 5% of the pooled games, the `maxChildren` most played), which costs one pooled explorer call per leaf. The low-rated games may rank the moves differently; a move the pooled tree has (or would have) as a reply is never a mistake, and a pooled reply cut by `maxChildren` can be one (as before). Rejected: leaving leaves out (the classics stay lost); a leaf's replies from the low-rated games (a common low-rated reply would never be a mistake, but neither would the pooled tree's main reply be protected).
- **The tree file doesn't record the mistakes' ratings.** A format change for one number; the ADR addendum and `MISTAKE_RATINGS` say it.
