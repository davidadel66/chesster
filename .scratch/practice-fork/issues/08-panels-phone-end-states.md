# 08: Side panels, the phone layout, the end states

Status: ready-for-human (built on `pf/08-panels`; left for a human: the merge into `feat/practice-fork` and the feature branch's merge into master. As built notes are in decisions.md under "Lines / Punish sits at the top of the session panel")

Blocked by: 02 (the plan the session panel lists), 04 (the fork reply the line panel accents), 06 (the cues the line panel shows)

Size: L

## Spec

`.scratch/practice-fork/spec.md` ("8. Screen and components", "10. The vision map"); decisions.md; prototype reference `src/proto/practice/VariantDE.tsx` and `proto.css` on `prototype/practice` (read only) and the screenshots `d-3-side-panels-mid-line.png`, `d-5-fried-liver-mid-line.png`, `d-7-end-of-session.png`, `d-390-new-line.png`.

## What to build

Practice in its final shape: three calm columns at desktop width, one at phone width, and almost no text.

- **Header:** context small, the line name in the serif face, "again" on a retry, the dots.
- **This line (left):** numbered rows of your move and the reply, filling in as played; replayed moves muted; the fork reply accented; a slipped move marked; under each move you played by hand, its cue.
- **Session (right):** the Lines / Punish toggle, the goal ring with "{n} of {goal} today", the plan's lines by name with a state mark (clean, slipped, now, next, skipped); a retry does not add a row.
- **Foot:** left, the wrong-move line or the cue; right, Hint and Skip, or Review, Play on and Next after a line.
- **End of a line:** "{n} of {m} clean" on the board; the next line after 2.2 s or on Enter. **End of the session:** "Session done · {n} of {m} clean", no auto-advance, one action (Keep going, Learn 10 more, or "All caught up" with Review anyway).
- **Cut:** the status title and sub-line, the side labels, "Click a piece…", "Thinking…", the done and accuracy counters, "Due today", "New this session", the name card, panel cards and borders, the move strip under the board at desktop width. The status stays as a visually hidden live region.
- **Phone (≤ 760 px):** no side panels; the toggle in the header row; the cue wraps under its piece; when no cue or wrong-move line shows, the line so far as one row of moves.
- **Punish mode** in the same shell: the punish's name; dots and list of the punishes done and the current one; This line with the moves to the position muted, the mistake accented, your punish; stops as today.
- Remove what nothing uses any more (the accuracy helper, old styles and test ids).
- Docs: rewrite `CLAUDE.md`'s Practice paragraph; update `.vision/map.json` with the vision skill as the spec lists; one line in `docs/BACKLOG.md`.

## Acceptance criteria

- [x] Playwright at 1440 × 900: both panels visible; the page does not scroll; none of the cut texts or counters is present; no move strip under the board.
- [x] Playwright: after your first hand-played move with a cue, its row in This line shows the cue; replayed rows are muted; the fork reply's cell is accented; a slipped move's cell is marked.
- [x] Playwright: the session panel lists the plan's lines by display name; states follow the dots; the ring's text matches today's tally and goal.
- [x] Playwright: a clean line shows "{m} of {m} clean" and the next line starts after 2.2 s; Enter starts it at once; Review opens Explore on the line; Play on starts a bot game from the line's last position.
- [x] Playwright: the last line of a plan shows "Session done · … clean" and stays; each of the three actions appears in its case.
- [x] Playwright at 390 × 844: no side panel, no horizontal scroll, the board fits the width, the cue and Hint and Skip are below it, the toggle is reachable.
- [x] Playwright: Punish mode shows the punish's name, the mistake accented in This line, and completes with the ladder; its stops read as today.
- [x] Playwright: `?mode=practice&node=<id>` and Explore's "Practise this line" start on that line in the new shell.
- [x] The live region announces "Your move", "Not quite" and the result (asserted by role).
- [x] Colours are tokens on `:root`; motion is inside `prefers-reduced-motion: no-preference` blocks.
- [x] `.vision/map.json` passes its check with the new steps; `CLAUDE.md` describes the new Practice.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/components/PracticePanel.tsx` (split into header, line panel, session panel, foot), `src/App.tsx` (today's tally to the panel), `src/App.css`, `src/practice/session.ts` (dead helpers), `e2e/app.spec.ts` (the layout, "fits one screen", review, punish and black-side practice tests), `CLAUDE.md`, `.vision/map.json`, `docs/BACKLOG.md`.

## Tests

Playwright for the layout at two widths, the states and the entries; no new unit seam.
