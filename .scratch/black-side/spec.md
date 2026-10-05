# Spec: the five openings as Black

Status: ready-for-agent

## Problem Statement

You can only study the Italian Game, Ruy Lopez, Scotch, London and Queen's Gambit as White. When you're Black and your opponent plays one of them, the app can't help: its trees branch on Black's moves and teach White's. Half your games, you're on the side the app ignores.

## Solution

Each of the five openings can also be studied **as Black**:
- **The tree:** it branches on White's common replies and teaches one Black move (your move) at each turn.
- **Your first move after the trunk** (e.g. 3…Bc5 against the Italian) is picked automatically per level by the same rule as every other move. So the Italian Game as Black is the Two Knights (3…Nf6) under 1400 and the Giuoco Piano (3…Bc5) above.
- **Explore and Practice** work as they do for White, but from Black's side: the board, the eval bar and the material rows are flipped, White's moves are played for you, and you can move only Black pieces.
- **The openings gallery** gets a White / Black toggle. Black screens show your first move at that level, and the 3D stage plays it before White's replies fan out.

The rule for your move also gains a 5% share floor, on both sides (ADR 0001). This stops Black trees teaching fringe sidelines, and it fixes two thin picks in the White Ruy Lopez tree.

## User Stories

1. As someone studying as Black, I want to pick "the Italian Game as Black", so that I can prepare for the openings White players throw at me.
2. As someone studying as Black, I want the tree to branch on White's most common replies at my level, so that I learn the positions I'll actually face.
3. As someone studying as Black, I want exactly one move taught for me at each turn, so that I have one clear plan to memorise.
4. As someone studying as Black, I want my first move after the trunk chosen from what players at my level actually play and score with, so that I learn a defence that works at my level.
5. As someone studying as Black, I want that first move to change with the level I pick, so that the tree matches what my opponents and peers really play.
6. As someone studying as Black, I want my moves to be scored from Black's side (wins for Black plus half the draws), so that the app never teaches me a move that does well for White.
7. As someone studying as Black, I want the engine to veto a popular move that is a clear mistake for Black, so that I never learn a trap that loses.
8. As someone studying either side, I want my move to be one that at least 5% of players choose, so that I never memorise a fringe sideline just because it scored well in a small sample.
9. As someone studying as Black, I want the board drawn with Black at the bottom, so that it looks like the games I play.
10. As someone studying as Black, I want the coordinates to follow the flipped board, so that I can read squares naturally.
11. As someone studying as Black, I want the eval bar flipped with Black's share at the bottom, so that my side sits next to my pieces.
12. As someone studying either side, I want the eval number to stay in White's view (+0.3 = White better), so that it reads like Lichess and doesn't change meaning when I switch sides.
13. As someone studying as Black, I want the material rows to show White on top and me at the bottom, so that they line up with the board.
14. As someone studying as Black, I want an "as Black" chip next to the opening name in the study header, so that I always know which side I'm on.
15. As someone studying as White, I want an "as White" chip in the same place, so that both sides look consistent.
16. As someone studying as Black, I want the tree's top card to show White's last trunk move with my first move under it ("3.Bc4 → 3…Bc5"), so that the whole tree reads "their move → my move" from top to bottom.
17. As someone studying as White, I want the tree's top card unchanged ("3.Bc4 · Start"), so that nothing I know moves.
18. As someone studying as Black, I want the move list, line names and "main line" badge to include my first move after the trunk, so that the line I see is the line I play.
19. As someone studying as Black, I want a note on every White reply that explains White's idea without giving away my answer, so that Practice still tests my memory.
20. As someone studying as Black, I want a note on every move of mine that explains why to play it, so that I understand rather than memorise.
21. As someone studying as Black, I want clicking a card in the tree to replay the line from the start, White and Black moves in turn, so that I see how the position arises.
22. As someone practising as Black, I want White's moves played for me automatically, starting with 1.e4 or 1.d4, so that I only play my own side.
23. As someone practising as Black, I want to play every Black move from the first one (1…e5, 2…Nc6, then my first move after the trunk), so that I practise the whole line from memory, as White does today.
24. As someone practising either side, I want to be able to click or drag only my own pieces, so that a misclick on an opponent piece doesn't count as a slip.
25. As someone practising as Black, I want the status to read "White replies…" while the opponent moves, so that the copy matches my side.
26. As someone practising as Black, I want "Play Black's move" as the prompt on my turn, so that the instructions match my side.
27. As someone practising as Black, I want the label rows to show "Opponent" with White's swatch on top and "You · Black" with Black's swatch below, so that the labels match the board.
28. As someone practising as Black, I want lines picked and rounds run over White's replies, with slipped lines coming back sooner, so that Practice works exactly like it does for White.
29. As someone practising as Black, I want "Review this line" to take me back to Explore at that line as Black, so that I can study what I missed.
30. As someone browsing the gallery, I want a White / Black toggle, so that I can browse the openings from the side I play.
31. As someone browsing the gallery, I want the toggle to default to White, so that the gallery opens the way it does today.
32. As someone browsing the gallery, I want the side in the URL (`#/openings/black`), so that Back from "Study the Italian Game as Black" returns me to the Black list.
33. As someone browsing the gallery, I want switching sides to keep my level and return to the first opening, so that I don't land mid-list on an unrelated opening.
34. As someone browsing the Black gallery, I want each screen to say "At this level you play 3…Bc5", so that I see what I'll learn before I click in.
35. As someone browsing the Black gallery, I want the 3D stage to play the trunk plus my first move and then fan out White's replies, so that the animation shows the tree I'm about to study.
36. As someone browsing the Black gallery, I want the 3D stage viewed from Black's side, so that it matches the flipped boards in the study view.
37. As someone browsing the Black gallery, I want the reply cards drawn from Black's side and ordered most-played first, left to right as I see them, so that they read like the White gallery.
38. As someone browsing the Black gallery, I want the punish rate to count White replies I can punish, so that the stat is about my side.
39. As someone browsing the Black gallery, I want the call to action to read "Study the Italian Game as Black →", so that I know which side I'm opening.
40. As someone on a browser without WebGL, I want the 2D gallery fallback to show the Black position after my first move, flipped to Black's side, so that the fallback tells the same story.
41. As a first-time visitor, I want the landing to say "Five openings, both sides", so that I know Black is covered.
42. As a first-time visitor, I want the landing's openings strip to stay White-only, so that the landing stays simple and picking a side happens in the gallery.
43. As someone studying as White, I want every White screen, tree and note unchanged apart from the two Ruy Lopez fixes, so that what I've learnt still holds.
44. As the maintainer, I want Black's openings to become available one at a time as their data lands, so that one slow opening doesn't block the rest.
45. As the maintainer, I want the build to stop and report when a level's first move isn't a mainstream defence or leaves fewer than two White replies, so that a bad tree never ships quietly.

## Implementation Decisions

**Opening catalogue**
- Five new opening configs: `italian-black`, `ruy-lopez-black`, `scotch-black`, `london-black`, `queens-gambit-black`. Each has the same name and trunk as its White config, side `black`, and a new blurb written for Black. The config's side field (today `learner: 'white'`) widens to `'white' | 'black'`, and so does the tree file's.
- The catalogue lists the White five, then the Black five. Names and trunks are unique per side, not overall.
- The available list grows one opening at a time, as each one's tree, evals and notes land.
- **The trunk rule changes.** Old: trunks must have odd length. New: a trunk must be legal and must branch. If you are to move after the trunk, the tree's root carries your move. Each level still needs at least 2 replies at the root; for a Black opening those are White's replies after your first move.

**The rule for your move** (ADR 0001)
- Your move is the most-played move among those with share ≥ 5% and score ≥ 45% for you. If none qualify, it falls back to the most-played move.
  - The score is from your side: (your wins + draws/2) / games.
  - The 5% floor is a new tree parameter, `minLearnerShare: 0.05`, shared by both sides.
- **The engine veto works from your side.** A candidate's eval is negated for Black before comparing, and the gain must be ≥ 100cp. The veto's own candidate floor stays at 2%. A NaN gain never vetoes. Stored evals stay in White's view.
- The new parameter changes every tree file's params block. With the floor, the White Ruy Lopez changes two picks, and their subtrees change with them:
  - u1400: …Qd4 Ng4 Qxe4+ Ne3 Be6 → O-O (was Qe2, 16 games).
  - 1800+, Marshall: …O-O c3 d5 → exd5 (was d3).
  - The other four White trees should change only in `params` and `generatedAt`.

**Tree shape**
- When you are to move after the trunk, the level's root node carries `learnerMove` (your first move). Its position and ply are *after* that move. Its children are the opponent's replies to it. Its `games` is the game count of the position after your move, so root children's shares still equal games / root games. Its opening name is the one after your move, falling back to the trunk's.
- The root's first move also records `share`: its share of the trunk position's games (the root's `games` counts the position after it). No other move carries `share`.
- If the trunk position has fewer than the minimum games, or no moves, the root is a leaf: no `learnerMove`, and the position is the trunk end.
- Node ids stay paths of moves after the **band line**, so your first move is never part of a child id.
- When the opponent is to move after the trunk (every White opening), the root is unchanged.

**Band line**: one definition of "the moves before the branches"
- A new helper `bandLine(tree, band)` returns the trunk plus the root's `learnerMove` if present (UCI); `bandLineSan` returns the same in SAN.
- Every consumer that used the trunk to mean "moves before the branches" switches to it: line moves, showable moves, learner-replies lookup, node-at-ply mapping, the drill, the gallery stage, and the root card.
- The gallery has stats but no tree. Its band line is the trunk plus the stats' first-move UCI for that level.

**Tree view helpers**
- `povScore(eval, side)`: White → the existing score; Black → its negation.
- Showable moves gain `role: 'learner' | 'opponent'` and include each level's first move.
- **The learner-replies lookup** decides parity from the tree's side, not from White/Black. For an opponent move key it returns your distinct answers:
  - a trunk opponent move → the next band-line move;
  - the last trunk move, when your first move differs by level → the distinct first moves, in level order;
  - a tree opponent move → the node's `learnerMove`.
  - Keys for your own moves return nothing.
- Node-at-ply maps every band-line ply, your first move included, to the root.

**Drill** (Practice's state machine)
- It is generalised by side to move, and the White behaviour is unchanged.
  - At the start the status is your move if your side is to move, else opponent to move.
  - Before the root, the expected or played move is the next band-line move, and who plays it follows the side to move.
  - When the band line is complete, the node becomes the root. After that, today's node logic runs, with "you" and "opponent" by side.
- The drill state's trunk field keeps its name but holds the band line, and the state gains `side`, defaulting to White when absent.
- Edge case: a Black root that is a leaf (no first move) completes the drill when the trunk ends on the opponent's move.
- The Practice session (line picking, rounds, retry queue) is unchanged; rounds run over the root's children, which are White's replies in Black trees.

**Stats** (gallery)
- Stats computation takes the side, defaulting to White, and the stats script passes the opening's side.
- **Punishable replies** are measured from your side: your-side eval after the reply − before ≥ 100.
- **Reach, games and W/D/L** come from the trunk position, so they equal the White opening's. The eval at the root is the root position's, i.e. after your first move for Black.
- Each level's stats gain your first move as `rootLearnerUci` and `rootLearnerSan`. Both are omitted (not `null`) when there's no root move, so the White entries keep their shape.

**Data scripts and data**
- **Notes-todo:**
  - Output: each row also carries `role`.
  - Coverage: the root's first move is listed with its opening name and share.
- **Tree build:**
  - Order: build each Black opening by id, in this order: italian, ruy-lopez, scotch, london, queens-gambit. Then build evals, notes, the available list and stats.
  - Sanity check, per level: the first move must be mainstream, and there must be at least 2 White replies. If either fails, stop and report; never tune parameters to get past it.
  - Mainstream first moves:

    | Against | Mainstream |
    |---|---|
    | Italian | …Bc5, …Nf6 |
    | Ruy Lopez | …a6, …Nf6, …Bc5, …d6 |
    | Scotch | …Bc5, …Nf6, …Qh4 |
    | London | …Nf6, …c5, …Bf5, …e6, …c6, …Nc6 |
    | QG | …e6, …c6, …dxc4, …Nf6 |
- **Notes:**
  - Each Black opening gets its own notes file, written per opening (one content agent each).
  - Same rules as today, applied by role:
    - opponent-move notes describe White's idea, and never name your answer or an opening;
    - your-move notes explain why to play it.
  - A note may be reused from the White file with the same key only if it passes these rules.
- **White rebuild:**
  - Rebuild the five White openings one id at a time. A no-argument build would also rebuild every Black tree over the network.
  - Only the Ruy Lopez may change beyond params and `generatedAt`. The changed Ruy positions get new evals and notes, and Ruy stats are rebuilt.
- **Landing data:** an opening's tree and evals land together, because the data tests iterate every tree file present. Its notes land together with its place in the available list.

**Study UI**
- **Orientation follows your side:**
  - The study board, the Practice board, the tree's mini boards and the gallery's 2D fallback get the orientation.
  - The landing's animated board stays White-only (the landing is White-only), so it gets no orientation prop.
- **Eval bar:**
  - For Black it fills from the bottom and carries `data-orientation="black"`.
  - `aria-valuenow` stays White's share, and the number stays White's view.
- **Material rows:** the opponent's row on top, yours at the bottom.
- **Side chip:** `side-chip` reads "as White" or "as Black", outside the `h1`, so the heading text stays the opening name.
- **Root card:**
  - White is unchanged.
  - Black: the move is the last trunk move (3.Bc4), the aside is "Start", the reply row is "→ 3…Bc5", and the last-move highlight is your first move.

**Practice UI**
- Clicking and dragging are limited to your pieces, on both sides. Dragging an opponent piece is simply not allowed: no slip.
- Status copy:
  - "White replies…" or "Black replies…" while the opponent moves.
  - "Play Black’s move. The tree is hidden, so it’s all from memory." on your turn (and "Play White’s move. …" for White).
- Label rows: "Opponent · typical replies at {level}" with the opponent's swatch, and "You · Black" or "You · White" with yours.

**Gallery**
- **Toggle:**
  - Labels: White / Black, same markup as the level switcher (a button group with `aria-pressed`), placed after the gallery label.
  - Test ids: `gallery-side-white` and `gallery-side-black`.
- **Routes:** `#/openings` is White and `#/openings/black` is Black. Switching sides keeps the level and resets to the first opening. The screen list is the available openings for that side. The empty state applies per side.
- **Black screens:**
  - A line under the name, "At this level you play 3…Bc5" (`gallery-first-move`).
  - The CTA reads "Study the Italian Game as Black →" and links to `#/learn/italian-black`.
  - White's CTA is unchanged.
- **3D stage:**
  - It takes the side.
  - For Black, the board and the branch group rotate 180° about the vertical axis, so the view is from Black's side. Camera and light stay put, and the cards stay behind the board as seen.
  - Card textures are drawn from Black's side, ordered most-played first, left to right as seen.
  - The stage plays the band line, then the replies.
  - The stage timeline, `data-phase`/`data-played`, the overlay's trunk text, the stats' trunk text, card ply labels and the reply text all use the band line.
- **2D fallback:** shows the band-line end, with your first move as the last move, flipped for Black.

**Landing**
- The hero pill reads "Five openings, both sides · real games · engine-checked".
- The openings section title reads "Five openings," with "both sides." in italics.
- The openings strip filters to White.

**Docs at close-out**
- `CLAUDE.md`:
  - the opening count and both sides;
  - the trunk rule (replace "Trunks must have odd length");
  - the gallery route.
- `docs/decisions.md`: the registry entry mentions odd trunks; point it at the new rule.
- `CONTEXT.md` and ADR 0001 are already written.

## Testing Decisions

**What makes a good test:**
- It checks behaviour you can observe from a seam's public interface, e.g. "a Black tree's root teaches 3…Bc5 and branches on White's replies", not how the builder gets there.
- White's existing tests keep their intent.
- New Black tests mirror them rather than inventing new shapes.

**Seams** (all existing; agreed 2026-10-04):

1. **Tree builder** with a fake explorer client and a fake engine. Prior art: the existing builder tests.
   - The 5% floor (a fringe 46% move loses to a 44% main move; a 6% move scoring 50% wins).
   - Black's first move after the trunk: score and veto from Black's side, root position/ply/games, children after it.
   - A thin or empty trunk position gives a root leaf.
   - A White fixture builds the same tree as before when no fringe move is involved.
2. **Data tests** over every available opening's tree, evals, notes and stats files. Prior art: the existing opening-tree, evals, notes and stats data tests.
   - The tree test checks each Black root's first move: present, legal and in the mainstream list. It also checks for ≥ 2 replies per level.
   - The notes test checks give-aways by role, not by colour.
   - The stats test checks `rootLearnerUci`/`rootLearnerSan` for Black and their absence for White.
3. **Drill state machine.** Prior art: the existing drill tests.
   - A Black drill starts with the opponent to move.
   - The trunk alternates, your first move is expected from you, and the node becomes the root after it.
   - Targeted lines complete, and a root-leaf Black drill completes at the trunk end.
   - White is unchanged.
4. **Playwright** on real routes. Prior art: the app and gallery e2e suites.
   - **Black study (`#/learn/italian-black`):**
     - the h1 square is at the board's top-left;
     - the eval bar has `data-orientation="black"`;
     - White's material row is on top;
     - `side-chip` reads "as Black";
     - the root card shows "→ 3…Bc5" (or that level's first move, read from the tree file).
   - **Black Practice, seeded:**
     - White moves first;
     - you play e5, Nc6, then your first move;
     - only black pieces respond;
     - the line completes and the counters work.
   - **Gallery:**
     - `gallery-side-black` goes to `#/openings/black`, and its list equals the available Black openings, first "Italian Game";
     - Back from the CTA returns to the Black list;
     - the replies equal that level's Black stats branches;
     - switching side resets to the first opening and keeps the level;
     - the CTA text and link are as above.
   - **Landing:** both new copy strings.

**Small helpers** (band line, `povScore`, learner-replies lookup, showable-move roles, node-at-ply, stats for Black) are tested in their existing unit test files.

**Allowed edits to existing tests** (keep their intent for White):
- **Opening-tree data test:** the root ply/position checks and the expected-move list use the band line. The root-share check uses the root's games, which now means the position after your first move.
- **Evals data test:** its root-position check uses the root's position.
- **Notes data test:** its parity helpers become role-based.
- **Whole-object fixtures:** fixtures in the annotations and drill tests gain `role` and `side`.
- **Openings test:**
  - the unique-name and distinct-trunk checks become per side;
  - the config count and trunk-rule checks follow the new rule.
- **Builder tests:** may change only where the 5% floor changes a fixture's pick (list each).
- **E2E:**
  - the landing-strip helper filters White;
  - the gallery's opening list filters by side;
  - the two landing copy assertions change to the new strings.

## Out of Scope

- Black's own openings (Sicilian, Caro-Kann, French, King's Indian…): the next spec, which this model already supports.
- Choosing your first move by hand, or overriding a level's pick. For example, the Ruy Lopez at 1400–1800 is the Steinitz (3…d6), because that's what the level plays.
- Mixing sides in one Practice session.
- An LLM tutor.
- A landing redesign; the landing gets copy changes only.
- Relabelling the level dropdown's "Rating band" to "Level" (later, separately).
- Flipping stored evals to your side's view.
- Any change to White trees beyond the 5% floor's effect.

## Further Notes

- **Dry run (2026-10-04), cached Lichess data, veto ignored:**
  - Of 213 Black positions, R0 (45% only) picked a sub-5% move 5 times, all fringe lines with 76k+ games. The 5% floor removes all five and changes no root.
  - Expected first moves per level (u1400 / 1400–1800 / 1800+):
    - Italian: Nf6 / Bc5 / Bc5
    - Ruy Lopez: Nf6 / d6 / a6
    - Scotch: Bc5 / Bc5 / Bc5
    - London: Nf6 / Nf6 / Nf6
    - QG: e6 / e6 / e6
  - The rule correctly skips 4…Nxd4 in the Scotch (most-played but 44%), which would leave White one reply.
  - Ruy 1800+, Scotch 1400–1800 and London 1800+ have exactly 2 White replies: at the limit. Live data may differ, so these are the likeliest places to trip the stop-and-report rule.
- **Explorer budget:** 567 Black positions aren't cached yet, so the Black builds need the network (about 20 requests/min), roughly an hour or more. Run them in the background, one opening at a time.
- **Terms:** use the `CONTEXT.md` terms (opening, trunk, side, you, opponent, your move, reply, line, level). The code keeps its existing names (`learner`, `band`).
