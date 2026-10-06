# 02: The Socratic hint in Practice

**What to build:** Practice's Hint asks the coach for a nudge, shows it with "Show the square", falls back to the ring, and keeps counting as a slip; an A/B arm per browser. See the spec: "Hints", "Client", "Online outcomes".

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] **Client** (`src/coach/client.ts`): 2 s timeout for hints; unset `VITE_COACH_URL` → immediate fallback; browser id and arm from the progress record (`coach.arm`, assigned once at random on first use).
- [ ] **PracticePanel:** on Hint, the nudge card (text, thumbs, "Show the square"); the square ring on fallback or on "Show the square"; a hint is one slip as today. Arm `square` keeps today's behaviour.
- [ ] **Events:** `POST /events` with `{ task: 'hint', arm, moveKey, model, traceId }` on hint, and `{ task: 'hint-outcome', moveKey, clean }` at the move's next review (from the progress rules: the next review of a hinted key reports its outcome once).
- [ ] **E2E:** stubbed coach → nudge then square; coach down → ring immediately; unset URL → ring; the slip is recorded either way.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
