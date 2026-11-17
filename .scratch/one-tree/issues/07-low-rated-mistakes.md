# 07: Mistakes from the games under 1400

Status: ready-for-human (built on `ot/07-low-mistakes`; left for a human: the merge into `feat/one-tree`. Notes coverage stays red for ticket 06)

Blocked by: 05

## What to build

Owner's call 2 (decisions.md): the tree stays pooled, the opponent's mistakes come from the explorer's games under 1400 (rating groups 0, 1000, 1200), at the positions the pooled tree reaches where it's the opponent's move, with the existing rules (2% share and 300 games, not a reply, at most 3, at least +100 cp for you after the engine's best answer, which is the punish). Rebuild the mistakes data; evals for the new punish positions; stats.

## Acceptance criteria

- [x] A builder unit test (fixture explorer split by ratings, fake analyser): mistakes from the low-rated games, replies and your moves from the pooled ones.
- [x] All twelve trees carry the low-rated mistakes; with `mistakes` stripped, every tree file is identical to `c9b1089`'s.
- [x] build-evals for the new positions; build-stats (unchanged apart from `generatedAt`: the punish rate reads the tree and evals, not the mistakes, so the stats file was left as it was).
- [x] London's allowlist removed from the data test (every opening has mistakes).
- [x] ADR 0008 addendum, decisions.md, CONTEXT.md "Mistake", CLAUDE.md commands.

## Comments

**2026-11-17, build (agent).** `MISTAKE_RATINGS` in `src/openings.ts`; `findTreeMistakes` in `src/tree/build.ts` runs after the tree is built (both `buildTree`, with `mistakeRatings`, and the new `addMistakes`), over every node with the opponent to move: the root, the expanded nodes, and the leaves after your move (the pooled build had only looked where it expanded, which left the Fried Liver's 8…Nb4 / Bd7 out at the depth limit). At a leaf the replies it must not be are those the tree would keep there (≥ 5% pooled, the 5 most played: one pooled call per leaf); a leaf after a move under 300 games is skipped. `npm run build-mistakes` recomputes the committed trees (ticket 05's pooled explorer calls weren't in the cache, so a full rebuild would have refetched about 1,200 positions and could drift). The engine cache moved to `scripts/engine-cache.ts`, shared with build-tree.

Mistakes per opening (pooled → under 1400; at branching nodes + at leaves): italian 17 → 65 (23 + 42), ruy-lopez 6 → 53 (16 + 37), scotch 5 → 31 (10 + 21), london 0 → 8 (1 + 7), queens-gambit 3 → 33 (3 + 30), kings-pawn 8 → 74 (18 + 56), sicilian 3 → 39 (6 + 33), french 6 → 48 (14 + 34), caro-kann 2 → 28 (6 + 22), scandinavian 7 → 55 (14 + 41), queens-pawn 1 → 23 (3 + 20), dutch 1 → 8 (2 + 6). 109 → 465 in all.

Coverage against the old Under 1400 trees' 109 mistakes (by position and move): 42 are in the trees now (15 before), of the 43 at positions the one tree reaches; the other 66 are at positions it doesn't reach (the Ruy Lopez's 19, the Queen's Gambit's 8, the Queen's Pawn's 3 and most of the Scandinavian's are in lines the pooled tree doesn't teach). Back: the Fried Liver's 8…Nb4? and 8…Bd7? (9.Qf7#), 4.Ng5 h6? Nxf7, King's Pawn 4.Ng5 d5 5.Bxd5? Nxd5, Caro-Kann Nh4, Scotch 4…Bc5 5.Nxc6 Bxf2+? and 4…Nf6 5.Nxc6 bxc6 6.e5 Ng4?, Scandinavian …Nh4, London 4…e5. Still missing: the Fried Liver's 8…Bc5 (3.2%), cut by `maxMistakes` (3: 8…Ne7, Nb4, Bd7 are more played there).

Explorer: about 1,710 network calls (the leaves' pooled positions and the low-rated ones the three-level cache didn't hold) and 670 cache hits, about 88 min at 3.1 s; one ECONNRESET on the Dutch, rerun from the cache. Engine: the mistakes' analyses inside build-mistakes, a few minutes; build-evals 767 new positions, about 45 min. `notes-todo` punish notes missing / punish moves: italian 96/130, ruy-lopez 98/98, scotch 56/62, london 14/14, queens-gambit 60/60, kings-pawn 136/140, sicilian 72/74, french 92/92, caro-kann 52/54, scandinavian 102/104, queens-pawn 38/38, dutch 14/16 (optional notes; the tree notes counts are unchanged).
