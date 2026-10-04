# Spec: branch-replay

When you click a branch node in Explore, the big board **animates the branch**: it starts at the position before Black's move, plays Black's move, pauses, then plays White's reply. The note card and eval bar follow each step. David requested this on 2026-10-03.

This is a lightweight spec: there's one obvious design and no reviewer pass. Status: [ ] = not started, [x] = done.

## Context

`src/components/ExplorePanel.tsx`:
- It's remounted on every selection change via `key={\`${bandId}:${selectedNodeId}\`}` in `App.tsx`. Its local `cursor` starts at `last = moves.length - 1`, where `moves = lineMoves(TREE, band, nodeId)`.
- The board, `MoveNote` and `EvalBar` all derive from `cursor`.
- Navigation is `step-start`/`step-prev`/`step-next`/`step-end`, the ←/→/Home/End keys (a `window` keydown effect), and clicking a `line-move`.

It renders the board through `StudyBoard`, which uses react-chessboard v5 (`showAnimations` and `animationDurationInMs` options). Conventions are in `CLAUDE.md`: key resets, plain CSS, and Playwright for UI.

## Design

**Constants** (exported from `ExplorePanel.tsx`): `REPLAY_START_DELAY_MS = 500`, `REPLAY_STEP_MS = 900` and `BOARD_ANIMATION_MS = 300`.

**`replayStart(node)`:**
- For a non-root node, `moves.length - 1 - (node.learnerMove ? 2 : 1)`. That's the index of the move *before* the node's opponent move, i.e. the parent's position.
- For root, no replay happens.

**On mount**, when `nodeId !== 'root'` and the user hasn't set `prefers-reduced-motion: reduce` (checked once with `window.matchMedia`):
1. The initial `cursor` is `replayStart`, and local state `autoplay` is `true`.
2. After `REPLAY_START_DELAY_MS`, the cursor advances by 1 (Black's move).
3. Every `REPLAY_STEP_MS` after that it advances by 1 again, until it reaches `last`. Then `autoplay` becomes `false`.
4. The timers are cleared on unmount and whenever `autoplay` turns false.

**Otherwise** (root, or reduced motion), the cursor starts at `last` with no autoplay, as today.

**Cancel:** any manual navigation (the 4 step buttons, the 4 keys, or clicking a `line-move`) sets `autoplay = false` **before** applying its own cursor change. Once cancelled, autoplay never resumes on its own.

**Replay button:** `<button data-testid="replay-branch">↻ Replay</button>`, placed in the step-buttons row.
- It's rendered only for non-root nodes, and is disabled under reduced motion.
- Clicking it sets the cursor to `replayStart` and `autoplay = true`, which runs the same sequence as on mount.

**Board animation:** `ExplorePanel` passes `showAnimations: true, animationDurationInMs: BOARD_ANIMATION_MS` in its `StudyBoard` options, so pieces slide. Practice is unchanged.

**State shape:** the autoplay is local to `ExplorePanel`: a `useState` flag plus one `useEffect` that schedules the next step. App state is untouched, and so is `TreeCanvas` focus.

**Out of scope:**
- Animating the whole line from move 1 (⏮ followed by ▶ already does that).
- Replay in Practice.
- Sound.
- Configurable speed.

## Tests (a test-writer appends to `e2e/app.spec.ts`; existing tests must stay green and are adjusted only if the replay genuinely changes what they observe)

**13. Branch replay.** Use the default band; let `N` be the first child of `root.children[0]` whose `learnerMove` isn't null.
- First expand `root.children[0]` so `N` renders (click its `node-toggle`). Then click `N`.
- **Immediately** (within 300ms), `line-move` index `replayStart` has `aria-current=step`, and `move-note-title` reads `Why <moveLabel(replayStart)>`.
- Then index `replayStart+1` gets `aria-current` (Black's move). Then `last` does, within about 3s in total.
- The eval bar's `data-eval` ends at `formatEval` of the last position.

**14. Cancel and replay.**
- Click `N` again via the tree. While autoplay is running (right after the click), press `ArrowLeft`.
- After 2.5s, `aria-current` is still on the index you navigated to, so autoplay didn't resume.
- Click `replay-branch` → the cursor goes back to `replayStart`, then reaches `last`.

**15. Reduced motion.** `page.emulateMedia({ reducedMotion: 'reduce' })`, then click `N` → `last` has `aria-current` immediately, and `replay-branch` is disabled.

**Existing tests 2, 6 and 10:** they click nodes and then assert the end-of-line state. Playwright's web-first assertions retry for 5s, so they should still pass as written. If one fails only because it observes mid-replay state, the test-writer may add `await page.emulateMedia({ reducedMotion: 'reduce' })` at its start. That's the only permitted change.

## Stages

- [x] **R1:** the test-writer adds tests 13–15. The executor implements. Gates: `npm test`, lint, build, `npm run e2e` (all green). Read a screenshot taken mid-replay to confirm the pieces are moving.
- [x] **R2:** code-reviewer pass and close-out (shared with engine-veto).
