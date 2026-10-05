# Spec: Black's own openings

Status: ready-for-agent

## Problem Statement

As Black, the gallery offers the Italian Game, Ruy Lopez, Scotch, London and Queen's Gambit "as Black". That is confusing: a Black player can't choose to face the Italian, because White chooses it on move 3. Meanwhile, Black players who answer 1.e4 with 1…c5, 1…e6, 1…c6 or 1…d5, or answer 1.d4 with 1…f5, get nothing. And 1…e5 and 1…d5 players only get the slices of their opening that start after White's third move. They never learn what to do against 2.Bc4, 2.Qh5 or 2.f4, which are the moves amateurs actually throw at them.

## Solution

As Black you choose your opening on move 1 (ADR 0002). The Black menu becomes seven openings, each one your answer to 1.e4 or 1.d4:

| Against 1.e4 | Against 1.d4 |
|---|---|
| King's Pawn Game (1.e4 e5) | Queen's Pawn Game (1.d4 d5) |
| Sicilian Defense (1.e4 c5) | Dutch Defense (1.d4 f5) |
| French Defense (1.e4 e6) | |
| Caro-Kann Defense (1.e4 c6) | |
| Scandinavian Defense (1.e4 d5) | |

How it works:
- **The trees.** Each tree branches straight away on White's real tries, and teaches your move per level by the usual rule, with the engine veto.
- **Old openings become branches.** The five openings "as Black" are removed. The Italian, Ruy Lopez and Scotch now appear as branches inside the King's Pawn Game; the London and Queen's Gambit appear inside the Queen's Pawn Game.
- **Depth.** Black openings use a 2% rarity cutoff, against White's 5%, so their lines still reach about move 7.
- **Landing.** The landing stops counting openings.

## User Stories

1. As someone who plays 1…c5 against 1.e4, I want to study the Sicilian Defense as Black, so that I know what to do against everything White tries.
2. As someone who plays 1…e6, I want to study the French Defense as Black, so that I'm ready for the Advance, the Exchange and White's quieter tries.
3. As someone who plays 1…c6, I want to study the Caro-Kann Defense as Black, so that I meet 2.d4, 2.Nf3, 2.Nc3 and 2.Bc4 with a plan.
4. As someone who plays 1…d5 against 1.e4, I want to study the Scandinavian Defense as Black, so that I learn the recapture lines players at my level use.
5. As someone who plays 1…e5, I want to study the King's Pawn Game as Black, so that I know what to do after 2.Nf3, 2.Bc4, 2.Qh5, 2.f4, 2.d4 or 2.Nc3.
6. As someone who plays 1…e5, I want the Italian, Ruy Lopez and Scotch to appear as branches of my 1…e5 tree, so that I learn them in the order they really arise.
7. As someone who plays 1…d5 against 1.d4, I want to study the Queen's Pawn Game as Black, so that I'm ready for the London, the Queen's Gambit and White's other setups.
8. As someone who plays 1…f5 against 1.d4, I want to study the Dutch Defense as Black, so that one move gives me a plan against everything White tries.
9. As someone studying as Black, I want my moves picked per level from what players at my level play and score with, so that I learn the version of my opening that works at my level.
10. As someone studying the Scandinavian, I want to know my main line can differ by level (2…Nf6 under 1400, 2…Qxd5 above), so that switching levels doesn't surprise me.
11. As someone studying as Black, I want the engine to veto a popular move of mine that is a clear mistake, so that I never learn a losing trap (e.g. the Traxler, if the engine rejects it).
12. As someone studying as Black, I want lines that reach about move 7 even in my 1…e5 and 1…d5 trees, so that I learn enough of each branch to reach a playable middlegame.
13. As someone studying as Black, I want up to five of White's most common replies at each position, so that the tree covers what I'll really face.
14. As someone studying as Black, I want notes on every White move that explain White's idea without giving away my answer, so that Practice still tests my memory.
15. As someone studying as Black, I want notes on every move of mine that explain why to play it, so that I understand my opening and don't just memorise it.
16. As someone studying as Black, I want the tree's top card to show my defining move with "Start" ("1…c5 · Start"), so that I see the tree starts from my choice.
17. As someone studying as Black, I want the board, the eval bar and the material rows to stay flipped to my side, so that nothing changes from how Black works today.
18. As someone practising as Black, I want White's first move played for me, then to play my defining move myself (1…c5), then to face White's replies, so that I practise the whole line from move 1.
19. As someone practising as Black, I want rounds to go over White's replies at the root and slipped lines to come back sooner, so that Practice works exactly as before.
20. As someone browsing the Black gallery, I want to see the seven openings in this order: King's Pawn Game, Sicilian, French, Caro-Kann, Scandinavian, Queen's Pawn Game, Dutch, so that the answers to 1.e4 come first and the most popular lead each group.
21. As someone browsing the Black gallery, I want each screen's 3D stage to play my opening's moves and fan out White's replies, seen from Black's side, so that the animation previews the tree.
22. As someone browsing the Black gallery, I want the call to action to read "Study the Sicilian Defense as Black →", so that I know what I'm opening.
23. As someone browsing the Black gallery, I want no "At this level you play …" line on these openings, so that the screen doesn't claim a first move my opening doesn't have.
24. As someone browsing the gallery, I want the White side unchanged, so that White players lose nothing.
25. As a first-time visitor, I want the landing to say "Both sides · real games · engine-checked", so that it's clear Black is covered without a count that goes stale.
26. As a first-time visitor, I want the openings section titled "Your openings, both sides.", so that it reads as a promise rather than a number.
27. As a first-time visitor, I want the landing's openings strip to stay White-only, so that the landing stays simple.
28. As someone with an old link to `#/learn/italian-black`, I want to land on the not-found page rather than a broken screen, so that removed openings fail cleanly.
29. As someone studying as White, I want every White opening, tree, note and stat unchanged, so that what I've learnt still holds.
30. As the maintainer, I want each opening's rarity cutoff to be its own setting, so that Black openings can go deeper without changing White's trees.
31. As the maintainer, I want the build to stop and report when a Black opening has fewer than two White replies at a level, or when one of my answers to White's main replies drifts out of that opening's expected moves, so that a bad tree never ships quietly.
32. As the maintainer, I want existing notes reused wherever the same position and move appear and the note fits its role, so that the 1…e5 and 1…d5 trees don't need to be rewritten from scratch.
33. As the maintainer, I want the new Black openings to replace the old ones only after they've landed, so that the Black gallery is never empty.

## Implementation Decisions

**Opening catalogue**
- **Seven new Black configs.** Each has side Black and a short Black blurb. The ids are plain, because the plain id is the side that chooses the opening; a later "as White" version gets a suffix.

  | Id | Name | Trunk |
  |---|---|---|
  | `kings-pawn` | King's Pawn Game | 1.e4 e5 |
  | `sicilian` | Sicilian Defense | 1.e4 c5 |
  | `french` | French Defense | 1.e4 e6 |
  | `caro-kann` | Caro-Kann Defense | 1.e4 c6 |
  | `scandinavian` | Scandinavian Defense | 1.e4 d5 |
  | `queens-pawn` | Queen's Pawn Game | 1.d4 d5 |
  | `dutch` | Dutch Defense | 1.d4 f5 |

- **Catalogue order:** the White five, then the Black seven in the order above. The gallery list is the catalogue order filtered by side.
- **Removed:** the five `<id>-black` configs, with their tree, evals and notes files, shims, registry cases and stats entries. They are removed only after the seven new ones are available.
- **The openings test** drops the "Black twin has the White config's name and trunk" check and checks the new configs instead.
- **What stays:** the code that lets a root carry your first move (band line, root card, stats first-move fields, gallery first-move line), per ADR 0002. No shipped opening uses it after this change; its unit tests keep it covered.

**Per-opening tree parameters**
- An opening config may override tree parameters. The Black openings set the rarity cutoff (`minPathShare`) to 0.02. Everything else uses the shared parameters, so White stays at 0.05.
- The tree builder script builds each opening with its merged parameters, and the tree file records the parameters it was built with (it already stores `params`).
- The data tests compare each tree's `params` with that opening's merged parameters.

**Trees for Black's own openings**
- Each trunk ends on Black's defining move, so White is to move at the root. The root has no first move, and its children are White's replies.
- The band line equals the trunk.
- The root card reads "{last trunk move} · Start" (e.g. "1…c5 · Start") with no reply row. This is what the existing card logic already produces.

**Drift guard**
- The tree data test holds an expected-answers table per Black opening: your moves allowed against White's replies at the root.

  | Opening | Your allowed answers at the root |
  |---|---|
  | King's Pawn Game | Nc6, Nf6, exd4, exf4, d5, d6, Qe7, g6 |
  | Sicilian | Nc6, d6, e6, cxd4, a6, Nf6, g6 |
  | French | d5, c5 |
  | Caro-Kann | d5 |
  | Scandinavian | Qxd5, Nf6, d4, c5, dxe4, Bg4 |
  | Queen's Pawn Game | e6, Nf6, c6, dxc4, Nc6, c5, Bf5 |
  | Dutch | Nf6, e6, fxe4, g6, d6 |

- Each Black opening also needs at least 2 White replies at the root, at every level.
- A build whose answers fall outside the table stops for a report; never tune parameters to pass. A sound main-line answer may be added to the table, but only with the reason given in the commit message.

**Data**
- **Build order.** Each opening is built by id in the catalogue order: tree, then evals, then notes, then availability, then stats.
- **Notes.** Each opening gets a notes file written by content agents under the role rules:
  - White-move notes never name or point at your answer, and never name an opening.
  - Your-move notes explain why to play the move, and never call it a mistake.
- **Note reuse.** Matching keys from the five old `<id>-black` notes files and the White notes files may be reused when they pass the role rules. Mine the old Black files before they're deleted, or from git history.
- **Evals and stats.** Each new opening's evals come from the evals build. The tree build's engine cache is seeded from every committed evals file, so build the new openings before deleting the old Black ones. Stats for the removed ids are deleted from the stats file.

**Gallery and landing**
- **No first-move line.** The Black gallery shows no first-move line for these openings, because their stats have no first move.
- **Stage and call to action.** The stage plays the trunk and fans out White's replies, seen from Black's side, as today. The call to action reads "Study the {name} as Black →".
- **Landing copy.** The hero pill reads "Both sides · real games · engine-checked". The openings section title reads "Your openings," with "both sides." in italics.
- **Landing strip.** It stays White-only.

**Docs at close-out**
- `CLAUDE.md`:
  - The Black menu is seven openings chosen on move 1.
  - The per-opening rarity cutoff.
  - The trunk gotcha: Black's own trunks end on Black's move, so the root has no first move.
- `docs/BACKLOG.md`.
- `CONTEXT.md` and ADR 0002 are already written.

## Testing Decisions

**What makes a good test:**
- It checks behaviour you can see from a seam's public interface (for example, "a Black opening built at a 2% cutoff keeps a line a 5% build drops"), not the builder's internals.
- White's tests keep their intent and stay green, unchanged.

**Seams** (all existing; agreed 2026-10-05):
1. **Tree builder, with a fake explorer client.** Prior art: the existing builder tests. The per-opening override:
   - a path at 3% expands at a 2% cutoff and stops at 5%;
   - the override changes only `minPathShare`;
   - the tree records the merged params.
2. **Data tests over every available opening.** Prior art: the opening-tree, evals, notes and stats data tests. For each Black opening:
   - White is to move at the root and there is no first move;
   - at least 2 replies per level;
   - your answers to the root replies are in the expected-answers table;
   - params equal the merged params;
   - give-aways are checked by role.
   - The mainstream first-move table for the removed ids goes; the first-move test still applies to any opening whose trunk ends on your move (none today).
3. **Playwright on the real routes.** Prior art: the app and gallery e2e suites.
   - **Migration:** the Black tests that use the Italian as Black move to the Sicilian; anything they asserted about a first move at the root is rewritten.
   - **Study:** the root card "1…c5 · Start", the flipped board, the chip, and the eval bar's orientation.
   - **Practice, seeded:** White plays 1.e4, you play c5, then the line goes on and completes.
   - **Gallery:** the Black list equals the seven in order; there is no `gallery-first-move`; the CTA text and link; `#/learn/italian-black` shows not-found.
   - **Landing:** both copy strings.

**Allowed edits to existing tests:**
- the openings test's twin check and config count;
- the tree data test's mainstream table (replaced by the expected-answers table);
- the Black e2e tests' fixture (the Italian as Black becomes the Sicilian) and their first-move assertions;
- the two landing copy assertions;
- builder tests, only to add the override.

## Out of Scope

- "As White" versions of the new openings (e.g. the Sicilian as White).
- A repertoire picker ("choose your defense to 1.e4 and 1.d4"). It belongs with the profiles feature.
- The King's Indian, Nimzo-Indian, Pirc and Slav (too rare at amateur levels, or thin at 1800+).
- Changes to White's five openings.
- Raising the depth limit beyond move 7. Revisit after playing through it.
- Relabelling the "Rating band" dropdown.
- Profiles, progress and gamification (the next feature).

## Further Notes

- **Dry runs (2026-10-05), using cached Lichess data with no engine veto:**
  - **The Sicilian, French and Caro-Kann are clean at every level.** The French and Caro-Kann answer …d5 to everything. The Sicilian answers mostly …Nc6, and …cxd4 against 2.d4.
  - **The Scandinavian's main line differs by level:** 2…Nf6 under 1400, 2…Qxd5 above. That's accepted, like the Ruy Lopez's per-level defenses.
  - **Thin spots:**
    - The French at 1800+ has exactly 2 replies.
    - The Dutch at 1800+ answers 2.e4 with fxe4 by fallback, because no move scores 45%.
    - The engine veto may replace the Traxler (4.Ng5 Bc5) under 1400 with 4…d5, as the old Italian-as-Black tree did.
  - **The King's Pawn Game and Queen's Pawn Game at the 2% cutoff:** about 375 and 390 positions across the three levels, with main lines reaching move 7. That makes about 840 moves needing notes, 485 of which already exist in the old Black notes. The five defenses add their own notes.
  - **Reach** (share of all games at the level, u1400 / 1400–1800 / 1800+):

    | Opening | u1400 | 1400–1800 | 1800+ |
    |---|---|---|---|
    | Sicilian | 5.9% | 10.9% | 15.5% |
    | French | 4.5% | 6.0% | 6.9% |
    | Caro-Kann | 3.0% | 4.2% | 5.4% |
    | Scandinavian | 6.8% | 5.7% | 4.8% |
    | Dutch | 0.3% | 0.4% | 0.7% |

    1…e5 is 59% / 46% / 29% of answers to 1.e4, and 1…d5 is 55% / 48% / 36% of answers to 1.d4.
- **Explorer budget:** the cache was warmed for 1…e5 and 1…d5 at 2%, plus a warm-up run for the five defenses.
- **Terms:** use `CONTEXT.md`'s terms. Code keeps its existing names.
