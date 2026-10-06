# 01: The replies at your position, on the board

**What to build:** in Explore, the board shows the opponent's replies at the cursor's position, as arrows (thicker for more popular ones) and as a row of chips under the board ("4.c3 · 33% → 4…Nf6"). Hovering a chip highlights its arrow. Clicking a chip moves the selection to that child node and animates only its two moves. A leaf shows "End of line" with "Practise this line". See `.scratch/branch-picker/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] **Pure helper,** unit-tested: the options at a cursor (node + ply), each with reply SAN and label, share, the answer's SAN, and the arrow squares. It gives the root's replies on band-line plies, the node's children at a node's ply, and nothing on a leaf.
- [x] **Arrows** on the Explore board for each option, with width and opacity by share and the hovered option in the accent colour. Colour literals stay out of `App.css` (or are documented constants, as stage colours are). _(Opacity only: react-chessboard 5.12 takes one width for every arrow, so share is the stroke's alpha; constants documented in `src/components/replyOptions.ts`.)_
- [x] **Chips under the board** (above the note): buttons with a test id per option, showing the move label, share and "→ your answer".
  - Click or keyboard selects the child node and animates its two moves. Reduced motion jumps without animating.
  - At a leaf, "End of line" plus "Practise this line" (it opens Practice on that line, as "Review this line" does in reverse).
- [x] **Layout:** the chip row fits under the board without breaking "fits one screen" at 1440×900. Existing layout tests are updated only where the new row takes space, and listed.
- [x] **E2E:**
  - the chips at the root equal the root's children (labels, shares, answers);
  - clicking one moves the tree selection and the moves panel to that child;
  - hovering changes the arrow highlight (assert on the board's arrow SVG);
  - a leaf shows End of line, and Practise this line opens Practice on it.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
