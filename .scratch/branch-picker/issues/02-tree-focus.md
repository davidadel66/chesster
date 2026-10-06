# 02: The tree focuses on your line

**What to build:** in Explore's tree, the line from the start to the selected node is in focus: its cards are fully opaque, and its edges are accent-coloured and thicker. The current options (the selected node's children) are slightly dimmed, and every other card and edge fades to about 35%. Hovering an option chip under the board lights up that child card in the tree. The tree pans smoothly to keep the selected node in view (instantly under reduced motion). Clicking a tree card keeps today's full branch replay. See `.scratch/branch-picker/spec.md`.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] **Pure helper,** unit-tested: given the band and the selected node, each visible node's and edge's focus level (path, option or faded).
- [x] **Styling:**
  - path cards are opaque with the accent edge;
  - option cards are slightly dimmed;
  - everything else is at about 35%;
  - tokens only, with transitions off under reduced motion.
  - React Flow `nodeTypes` stays module-scope (CLAUDE.md).
- [x] **Hover link:** hovering an option chip highlights its tree card (shared hover state lifted to the Explore panel).
- [x] **Auto-pan:** the selected node is kept in view when it changes (smooth; instant under reduced motion), without fighting a user who is dragging or zooming at that moment.
- [x] **E2E:**
  - after selecting a deep node, path cards have the focus marker and off-path cards are faded (assert via data attributes and computed opacity);
  - hovering a chip marks its card;
  - the selected node is inside the tree viewport after picking a far branch.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
