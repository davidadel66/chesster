# 02: Practice serves due moves first

**What to build:** Practice picks your next line from your progress.
- **Order:** a line through your due moves first. When nothing is due, a line that introduces New moves, at most 10 per session. When neither applies, "All caught up at {level}" with a "Review anyway" button.
- **Retry queue:** a slipped line still comes back after two others.
- **Panel:** "Due today: N" and "New this session: x/10" replace the "This round" bar.

See the spec: "Practice line picking".

**Blocked by:** 01

**Status:** ready-for-agent

- [x] **Picker unit tests (session tests):**
  - the line with the most due moves wins, with ties broken by weight and then the random number generator;
  - New moves are introduced only when nothing is due, capped at 10 per session;
  - caught up, and "Review anyway" falling back to today's weighted pick;
  - the retry queue is unchanged.
  - Rounds over root replies are removed: list every existing session test expectation that changes.
- [x] **StrictMode:** the random number generator is still only called in handlers and timers (the existing determinism tests pass).
- [x] **Practice panel:**
  - it shows "Due today: N" and "New this session: x/10" instead of the round bar;
  - the caught-up state shows its message and the "Review anyway" button;
  - lines done and first-try accuracy stay.
- [x] **E2E:**
  - after a slip, the next lines bring that move back;
  - the fake clock advanced past due dates makes due lines come first;
  - a level whose moves are all Known and not due shows "All caught up", and "Review anyway" continues;
  - existing Practice e2e tests that assert the round bar are updated (listed in the commit message).
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
