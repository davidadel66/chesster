# Spec: pick your branch from the board, and focus the tree on your line

Status: ready-for-agent

Agreed with David on 2026-10-06; there was no full grilling session, so the decisions are recorded here.

## Problem
In Explore, the board only shows where you are. To see where the line can go next, you look away at the tree on the left, where every branch looks equally important, so it's hard to tell which line you're on.

## Solution
- **Options on the board.** At your current position, the board shows the opponent's replies:
  - **Arrows:** one per reply, thicker for more popular ones.
  - **Chips:** a row under the board, e.g. "4.c3 · 33% → 4…Nf6". Hovering a chip highlights its arrow (and its card in the tree). Clicking a chip moves you to that branch, animating only the two new moves (their reply, then your answer).
  - **End of a line:** the row says "End of line", with a "Practise this line" button.
- **Tree focus.** The path from the start to your position is fully opaque, with accent-coloured, thicker edges. The current options are slightly dimmed, and everything else fades to about 35%. The tree pans smoothly to keep your position in view. Clicking a card in the tree still plays the full branch replay, as today.

## Decisions
- Terms follow `CONTEXT.md`: the opponent's moves are **replies**, the move the tree teaches is **your move**, a path through the tree is a **line**.
- **Which options show:** the options are the replies (children) of the tree node at the cursor. When the cursor is stepped back mid-line (⏮ ◀), the chips show the replies of the node at that ply (via the existing node-at-ply mapping). When the cursor is on a band-line ply, they're the root's replies.
- **Arrows:** from react-chessboard v5's `arrows` option. Width and opacity scale with each reply's share; the hovered chip's arrow uses the accent colour. Colours are tokens, or the stage-style constants where the board needs literal colours. Explain any literal in a comment, as `src/gallery/stage/colors.ts` does.
- **Reduced motion:** clicking a chip jumps without animation.
- **Keyboard:** the chips are buttons in tab order; Enter or Space picks one.
- **Practice is unchanged.**

## Out of scope
Changing Practice; arrows for your own moves; editing the tree; changing the gallery.
