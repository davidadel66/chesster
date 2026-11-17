# One tree per opening, with no levels

Status: accepted (David, 2026-11-16); supersedes ADR 0006 and ADR 0007. Spec: `.scratch/one-tree/spec.md`.

Levels go. Each opening has one tree, whose opponent replies are the Lichess explorer's games of every rating group pooled (0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500; blitz, rapid and classical, as before), with the same share cutoffs (`minPathShare` 0.05 for White's openings, 0.02 for Black's). Your moves are the engine's best among the moves players actually choose (ADR 0009), so they no longer depend on who is playing them. No level label, menu, Auto or picker remains, and no `band=` in URLs: progress, readiness, the gallery, Practice and the analysis page are per opening. The bot plays at your rating (your Lichess rating in the speed you play most over 90 days, or your Chess.com one converted to Lichess's scale; about 1100 without one), down to the lite engine's floor of about 1300. Decided by David to simplify: six levels meant six trees, six sets of notes and a picker most players can't answer, for trees that differ mostly in the opponent's frequencies.

We got here by reverting the auto-level feature in one commit and keeping three pieces of it: the tolerant progress reader, the Chess.com→Lichess conversion (`src/level/convert.ts`, moved to `src/rating/convert.ts` by one-tree 04 for the bot's rating) and the Stockfish retry.

The trap this records, again (ADR 0007): stored records may hold three-level ids, six-level ids, a `legacy` hold and a `level` field, on this device and on the account. The one-tree reader reads all of them and never rejects a record over a level id; the per-opening index is rebuilt from the new tree for every opening the old record names at any level. The record stays version 1, and the writer keeps the old level-keyed fields present but empty, and writes each game's old level field as `'all'`, so an old app still open in a tab drops those parts instead of rejecting the record and saving a fresh one over the account's.

## Considered Options

- **Keep six levels** (ADR 0007): six trees, six sets of notes and stats to rebuild and review on every data change, and a choice most players can't make well; auto-picking it needed a rating rule with hysteresis.
- **One tree from the low ratings only**: closer to most of our players' opponents, but the explorer is thin there and the tree would stop sooner; the pool's mistakes still carry the common low-rated errors, and the gap is a named risk in the spec.
- **A flat tree file** (no `bands` array): cleaner, but a format change across the builder, the data tests, the server's trees and every reader, which can't land green beside the data rebuild. The file keeps `bands` with one entry (`bandId: 'all'`) read through one accessor; a later refactor may flatten it.
