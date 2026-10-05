# 04: Study the Italian as Black from Black's side

**What to build:** in Explore, the Italian Game as Black looks like a Black game.
- **Board:** Black at the bottom, on the main board and the tree's mini boards.
- **Eval bar:** flipped, with the number still in White's view.
- **Material rows:** White on top.
- **Chip:** an "as Black" chip by the opening name (and "as White" on White openings).
- **Top card:** reads "their move → your move" ("3.Bc4 → 3…Bc5").

See the spec: "Study UI".

**Blocked by:** 03

**Status:** ready-for-agent

- [x] The study board and the tree's mini boards take the orientation from the opening's side, and coordinates follow it.
- [x] For Black the eval bar fills from the bottom and carries `data-orientation="black"`. `aria-valuenow` stays White's share and the number stays White's view.
- [x] The material rows show the opponent on top and you at the bottom.
- [x] `side-chip` reads "as White" or "as Black" and sits outside the `h1`; existing `h1` text assertions still pass.
- [x] The root card:
  - White is unchanged ("3.Bc4 · Start").
  - Black shows the last trunk move with "Start" as its aside and a reply row "→ {first move}", highlighting your first move as the last move.
- [x] **E2E on `#/learn/italian-black`:**
  - the h1 square is at the board's top-left;
  - the eval bar has `data-orientation="black"`;
  - White's material row is on top;
  - the chip reads "as Black";
  - the root card shows "→ " plus that level's first move, read from the tree file.
- [x] **E2E on White:** the chip reads "as White" and nothing else changes.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
