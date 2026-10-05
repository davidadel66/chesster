# 05: Practice as Black

**What to build:** Practice on the Italian Game as Black works like White's, from Black's side.
- **Moves:** White's moves are played for you, starting with 1.e4. You play every Black move from 1…e5, then 2…Nc6, then your first move after the trunk.
- **Session:** lines, rounds, the retry queue and the counters work the same.
- **Pieces:** on both sides, you can click or drag only your own pieces.

See the spec: "Drill" and "Practice UI".

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] **Drill** (generalised by side to move):
  - A Black drill starts with the opponent to move.
  - The band line alternates, with your first move expected from you, and the node becomes the root after the band line.
  - After the root, today's node logic runs by side.
  - The drill state's trunk field holds the band line, and the state gains `side` (default White).
- [ ] **Drill unit tests:**
  - a Black drill's start and trunk;
  - your first move;
  - a targeted Black line completing;
  - a Black root leaf completing at the trunk end;
  - all existing White tests passing (whole-object fixtures may gain `side`).
- [ ] **Your pieces only:** on both sides, clicking and dragging are limited to your pieces, and dragging an opponent piece is not a slip.
- [ ] **Copy:**
  - "White replies…" or "Black replies…" while the opponent moves;
  - "Play Black’s move. The tree is hidden, so it’s all from memory." on your turn (and "Play White’s move. …" for White);
  - label rows "Opponent · typical replies at {level}" with the opponent's swatch, and "You · Black" or "You · White" with yours.
- [ ] The Practice board is flipped for Black.
- [ ] Review this line returns to Explore on the Italian as Black at that line.
- [ ] **E2E, seeded, on Black Practice:**
  - White moves first;
  - you play e5, Nc6, then your first move;
  - only black pieces respond to clicks and drags;
  - the line completes and the counters update.
- [ ] **E2E on White Practice:** dragging a black piece does nothing and counts no slip. Other White Practice tests are unchanged.
- [ ] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
