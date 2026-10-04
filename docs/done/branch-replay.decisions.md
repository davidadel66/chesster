# Decisions: branch-replay

## Clicking a branch node replays parent position → Black's move → White's reply (David requested)
**Why:** The tree shows where a line goes; replaying the last two moves on the big board shows how you got there.
**Date:** 2026-10-03

## R1: Replay restarts with the same timing as on mount (REPLAY_START_DELAY_MS, then REPLAY_STEP_MS)
**Why:** The button runs "the same sequence as on mount"; the effect picks the 500 ms delay whenever the cursor sits at `replayStart`, so both entry points share one timer path.
**Date:** 2026-10-03

## R1: re-clicking the already-selected node doesn't replay
**Why:** `App`'s `select` sets the same id, so the panel's `key` is unchanged and it doesn't remount; `↻ Replay` covers that case without touching App state.
**Date:** 2026-10-03

## R1: one effect schedules one step at a time, keyed on `[autoplay, cursor, start, last]`
**Why:** Each cursor change clears the pending timer and schedules the next, so a manual navigation (which sets `autoplay` false in the same render as its cursor change) cancels cleanly, and unmount clears the timer.
**Date:** 2026-10-03

## R1: `prefers-reduced-motion` is read once per mount with a lazy `useState`
**Why:** The spec says "checked once"; the panel remounts per selection, so a changed OS setting applies from the next click.
**Date:** 2026-10-03

## Replay re-runs after a Practice → Explore switch (intentional)
**Why:** Switching modes remounts `ExplorePanel`, so the selected branch replays again; it works as a quick refresher of how the position arose, and suppressing it would need App-level state the spec keeps out.
**Date:** 2026-10-03
