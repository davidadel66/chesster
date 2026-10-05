# 01: Tracer bullet: Practice remembers your moves

**What to build:** Practice records every review of your moves into progress that survives a reload, and a minimal progress page shows it. When you practise a line and reload, the app knows which of your moves are New, Learning or Known. `#/progress` lists the openings you've practised with their mastery and due count. See the spec: "A pure progress module", "Storage", "App state" and "What counts as a review in Practice".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] **Pure progress module** (no React, no storage, time passed in):
  - **Record:** versioned (v1).
  - **Recording reviews:**
    - a slip makes the move Learning, resets its clean count to 0 and makes it due now;
    - a clean review of a New or due move advances it, with due gaps of 1, 3, 7, 21 days, then ×3;
    - Known comes at 3 clean reviews in a row;
    - a clean review of a not-yet-due move changes nothing in its schedule.
  - **Index:** the membership index per opening and level.
  - **Queries:** move state, is due, and due count and mastery for an opening and level from the index, with stale keys ignored.
  - **Bad records:** an unknown version or corrupt data is ignored.
  - **Tests:** unit tests with explicit times.
- [ ] **Storage:** one key holds the record as JSON, read at startup and saved after each change. Every access is guarded. When storage is unavailable, progress lives in memory and the app knows it.
- [ ] **App state:** the record lives in the app's root state and flows down as props. Practice reports reviews upward.
- [ ] **Reviews from Practice:**
  - each of your moves (trunk moves included) produces exactly one review once it's played;
  - it's clean if it was the first attempt with no hint and no Show move, otherwise a slip;
  - opponent moves and Skip-line moves produce nothing;
  - Explore produces nothing;
  - starting Practice on an opening and level writes its index entry.
- [ ] **`#/progress` (new route), minimal:**
  - the openings you've practised, each with its side, level, mastery ("Known x of y") and due count;
  - the storage-unavailable notice when it applies;
  - the empty state "Practise any opening to start your streak", with a button to the openings.
- [ ] **E2E:**
  - a clean seeded Practice line, then a reload, shows the line's moves on `#/progress`;
  - a slip shows that move as Learning;
  - with storage blocked, the app works and `#/progress` shows the notice.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
