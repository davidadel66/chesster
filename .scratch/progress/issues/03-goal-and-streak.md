# 03: Daily goal and streak

**What to build:** every review counts toward a daily goal (default 20; choose 10, 20, 30 or 50 on the progress page). Meeting the goal on consecutive local days builds a streak, which stays alive until midnight. The streak shows as a chip in the study and gallery headers once it's at least 1. A "Progress" link appears in those headers and in the landing nav. A quiet toast says "Daily goal reached · N-day streak" once per day. See the spec: rules on days and streak, and "Surfaces".

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] **Progress module:**
  - per-day tallies by local date (reviews, and that day's goal);
  - goal met when the tally reaches that day's goal;
  - the streak ends today if today is met, otherwise yesterday;
  - a celebration flag so the goal toast shows once per day.
  - Unit tests cover crossing days, a broken streak, goal changes mid-streak and local midnight.
- [ ] **Progress page:** today's tally against the goal, the goal picker (10/20/30/50, saved in the record) and the streak.
- [ ] **Headers:**
  - the study and gallery headers show a "Progress" link and, when the streak is at least 1, a streak chip ("N-day streak");
  - the landing nav shows a "Progress" link;
  - colour tokens on `:root` only.
- [ ] **Toast:**
  - a reusable component: a polite live region that auto-dismisses after about 4 s and doesn't animate under reduced motion;
  - "Daily goal reached · N-day streak" shows once per day when the goal is met.
- [ ] **E2E with the fake clock:**
  - reaching the goal shows the toast once;
  - the streak chip appears;
  - the next day without practice the streak is still shown;
  - skipping a whole day resets it;
  - the goal picker changes the target.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
