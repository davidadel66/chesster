# 05: Readiness and a fuller day

**What to build:** Ready N per opening and level (Known, punish coverage, out-of-book accuracy), the Today card's two extras, full days and their toast. See the spec: "Readiness and a fuller day".

**Blocked by:** 03, 04

**Status:** ready-for-agent

- [ ] **`readiness()`** in `src/progress/readiness.ts` (pure): parts Known share (50), punish Known share (25, absent when no punish keys), accuracy over the last five games (25, absent when none; `clamp(1 − avgLoss / 150, 0, 1)`); weighted mean over present parts, rounded. Unit tests for every combination of present parts.
- [ ] **Day tally:** `punishes` and `games` counts (defaults 0); `isFullDay`; celebration flag `fullDay`. Unit tests.
- [ ] **Surfaces:** gallery "Ready N" (keeps "Not started"); progress page level bars show Ready with Known, Punish and Games sub-bars; the Today card shows the two extras with checkmarks; the "Full day" toast once a day.
- [ ] **CONTEXT.md:** Readiness, Out-of-book, Full day, Hotspot.
- [ ] **E2E:** Ready appears after a Practice line; the Full day toast after a review, a punish and a bot game on one day.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
