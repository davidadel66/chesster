# Practice is driven by progress, not rounds

Practice used to cycle through White's (or Black's) root replies in rounds. It now picks lines from what your browser remembers about each of your moves (New, Learning or Known on a 1/3/7/21-day schedule):
- **Order:** a slipped line comes back after two others, then the line with the most due moves, then the line with the most New moves within the session's allowance (10, plus 10 for each "Learn 10 more").
- **When nothing is left:** Practice stops with "That's 10 new moves this session" if New moves remain, or "All caught up" if none do; Review anyway falls back to the old weighted pick.

Rounds couldn't tell what you already know or bring back what you're about to forget, and mastery, the daily goal and the streak all read the same record. The record lives in the browser only, one versioned key, so accounts and sync can come later without changing these rules (`.scratch/progress/spec.md`).
