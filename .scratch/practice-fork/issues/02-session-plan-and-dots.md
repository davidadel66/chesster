# 02: The session plan and its dots

Status: ready-for-human (built on `pf/02-plan`, merged into `feat/practice-fork` at c0b2e40 beside ticket 05's hint ladder; left for a human: the feature branch's merge into master. As built notes are in decisions.md under "The planner is a fold of `pickLine`")

Blocked by: 01 (the dots are labelled by line name)

Size: M–L

## Spec

`.scratch/practice-fork/spec.md` ("5. The session plan (pure)", "8. Screen and components": end of the session); ADR 0011; decisions.md.

## What to build

A Practice session knows its lines in advance and has an end. When Practice starts, up to 8 lines are planned from your progress; the header of today's panel shows one dot per planned line (next, now, clean, slipped, skipped), each labelled with its line name. A slipped line comes back as an extra dot after two others. After the last line: "Session done · {n} of {m} clean" and one action.

- `planLines`: a fold of `pickLine` over a simulated copy of the session in which each picked line is assumed played clean. `pickLine` stays the one step rule (most due, then most New within the allowance, ties as today, skipped lines last). The session gains `plan` (entries `{ leafId, state, retryOf }`); moving to the next entry reads neither `rng` nor the clock.
- The session also gains `settled` (the keys of your moves reviewed clean this session; a slip removes the key) and `pickLine` ignores settled moves when counting due and New. In this ticket `settled` is used by the fold only; nothing replays yet (ticket 03), so you still play every move by hand and every move played is still a review.
- A requested line ("Practise this line", `?mode=practice&node=`) is the first entry; the fold continues after it.
- Slip: one retry entry inserted after the next two entries (at the end if fewer remain), once per line at a time. Skip: the entry becomes skipped and the line goes last in later picks, as today.
- End of the plan: run the step rule on the real session. A line found → "Keep going" (plans the next lines; `settled` and the allowance carry over). None but New moves left → "Learn 10 more" (allowance + 10, plan). None → "All caught up" with Review anyway (empties `settled`; lines by weight as today). An empty first plan shows the same stops at once, as today.
- The lines' retry queue (`retry`, `sinceRetry`) is replaced by the plan for Lines; Punish mode keeps `pickPunish` and the queue unchanged.
- The counters ("lines done", accuracy, "Due today", "New this session") stay on screen until ticket 08.

## Acceptance criteria

- [x] Vitest: the plan's order equals calling `pickLine` by hand on a session where each line is then played clean (fixtures: a fresh record; a record with due moves on three lines; the New allowance running out mid-plan).
- [x] Vitest: a move shared by two planned lines counts as due (or New) for the first only; the fold stops at 8 lines; a requested leaf is entry 1 and is not planned twice.
- [x] Vitest: completing a line with a slip inserts its retry two entries later (at the end when one or none remain); a second slip on the same line while its retry waits adds nothing; completing clean adds nothing.
- [x] Vitest: at the end of the plan the step rule decides between more, cap and caught-up; Learn 10 more raises the allowance by 10 and plans; Review anyway empties `settled`.
- [x] Vitest: the same `rng` seed gives the same plan; the fold makes no more `rng` calls than the picks it replaces.
- [x] Playwright (seeded Italian): the header shows the plan's dots, the first "now"; after a clean line its dot is clean and the next is now; after a slipped line an extra dot appears two places on, and that line is served there.
- [x] Playwright: a record with nothing due and no New move shows "All caught up" and Review anyway; a fresh record ends its plan with "Session done · … clean" and "Learn 10 more"; a record with more than 8 lines due ends with "Keep going", which starts another plan.
- [x] The existing progress e2e tests (due first, slip comes back, caught up, New allowance) pass with their intent unchanged.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/practice/plan.ts` (+ test), `src/practice/session.ts` (+ test), `src/App.tsx` (starting a session, the next line, the stops), `src/components/PracticePanel.tsx` (dots, the session-done state), `src/App.css`, `e2e/app.spec.ts`.

## Tests

Vitest for the planner and the session; Playwright for the dots and the three endings.
