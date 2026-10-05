# 04: Mastery everywhere and the full progress page

**What to build:**
- **Gallery:** each screen shows your mastery at the selected level ("Known 42%"), or "Not started" when you've never practised that opening at that level, read from progress without loading trees.
- **Progress page:**
  - openings grouped by side, each with mastery per level as three small bars, its due count and a Practice link;
  - Reset progress, behind a confirmation;
  - the finished empty state.
- **Mastery toast:** "{Opening} · {level}: every move Known", once per opening and level.
- **Docs:** they describe progress.

See the spec: "Surfaces".

**Blocked by:** 01, 03

**Status:** ready-for-agent

- [ ] **Gallery:**
  - "Known N%" (mastery at the selected level from the progress record's index), or "Not started" when there's no index entry for that opening and level;
  - it still loads no tree data.
- [ ] **Progress page:**
  - grouped by side, with per-opening per-level mastery bars, due counts and a Practice link to `#/learn/<id>`;
  - the total due count;
  - Reset progress with a confirmation dialog that clears the record;
  - the empty state and the storage notice.
- [ ] **Mastery toast:**
  - when an opening and level reaches 100% Known, the toast shows once (celebration flag);
  - a unit test covers the flag.
- [ ] **E2E:**
  - the gallery shows "Not started", then "Known N%" after practice;
  - the progress page groups openings and Practice links work;
  - Reset clears everything after confirming, and Cancel keeps it;
  - the 100% toast (seed a record through browser storage or practise a small fixture level).
- [ ] **Docs:**
  - `CLAUDE.md` describes progress: the module, storage, the `#/progress` route and the Practice picking.
  - `docs/BACKLOG.md`: progress moves to "Recently done", and bot games become "Next" with a pointer to `.scratch/bot-games/research.md`.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
