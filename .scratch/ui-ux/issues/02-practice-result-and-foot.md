# 02: Practice: the result in the foot, and the foot that fits

Status: done (merged into master at 2a03eaa)

Blocked by: 01 (tokens, the chip and overlay styles)

Size: M

E2E port: 5302 (`E2E_PORT=5302 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (stories 3–8; Solution 2).
- Plan items 1.1, 1.3, 1.4, 1.6, 1.7, 1.8 and 6.7, each with its verifier correction (`plan.md`, "The verifier's corrections": 1.1, 1.3, 1.4, 1.6, 1.7, 1.8; "Missing from the plan": the empty This line, 0-of-0 lines).
- decisions #2 (the result off the board, its tone, m = 0, the fork labels stay), #3 (the result survives a bot game), #4 (the playable copy).
- ADR to write: `docs/adr/0015-the-line-result-sits-in-the-foot.md` (it amends practice-fork decisions.md:68 "on the board" and the ticket 08 As built "danger tone with a '!' when a line had a slip").
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/game-d-exit.png` (0 of 0 clean after Leave) against `.../sweep/shots/practice-d-g-end.png` (the chip over the queen; the session row broken as "Fried Liver Attack · 7…" / "Ke6"); `.../verify/c-1366x650-why.png`, `.../verify/c-1280x600-why.png` (the Why note cut); `.../critic/shots/practice-wrong-1366x650.png` (the empty This line); `.../cardless/shots/practice.png` (the chapter list as a popover inside the panel).

## What to build

### The result in the foot (1.3, decisions #2; ADR 0015)

- Remove the result chip from the board: `PracticePanel.tsx:518-533` (`.success-chip.practice-done-chip`) and its CSS (`App.css:1964-1977`). `.success-chip` stays only if another screen still uses it.
- The line's result goes in `PracticeFoot`'s left slot (`src/components/PracticeFoot.tsx`), beside Review · Play on · Next (and beside a stop's one action):
  - after a line: "7 of 8 clean" (m = your moves played by hand on the line);
  - after the plan's last line: "Session done · 3 of 4 clean" (`planScore`), followed by the stop's line when there is one ("Session done · 3 of 4 clean · All caught up in Two Knights Defense"); with no line counted, "Session done";
  - a stop with no line just played keeps its one line as today ("All caught up", "That’s 10 new moves this session", "No mistakes to punish here yet").
- What the left slot shows, in order: an open note (Why, or a move clicked in This line), else the wrong-move line or the cue while a move is asked, else the result, else (below 1100px) the LineStrip. So the result replaces the LineStrip below 1100px and gives way to an open note.
- Tone, one rule (a pure helper, e.g. `resultTone(clean, total)` with the text, in `src/practice/result.ts`): every move clean → success (the check icon may stay, small); any slip → neutral (`--text`, no "!"); 0 clean of m > 0 → danger. **m = 0** (every move played itself, e.g. Review anyway on settled lines): "Line complete", no count, neutral. The session's "n of m clean" counts lines by the same rule (all clean → success; some → neutral; none → danger; no line → "Session done", neutral).
- The hidden live region keeps its titles (`drill-status`, `PracticePanel.tsx:643-646`): "Line complete! 4 of 4 clean"; with m = 0 it says "Line complete!" with no count, never "0 of 0 clean".
- The fork labels stay where practice-fork put them.
- Test id: the foot's result line gets its own id (e.g. `practice-outcome`, with `data-tone`); `practice-result` is already the live region's span. Update the three uses of `practice-done-chip` in `e2e/app.spec.ts` (`:1589`, `:2435`, `:5189`).

### The result survives a bot game (1.1, decisions #3)

- Today App renders `GamePanel` in place of `PracticePanel` (`src/App.tsx:302-314`); on Leave the panel remounts with `hand = []` (`PracticePanel.tsx:182`), so the result reads "0 of 0 clean" in the success tone, This line loses its cues and slip marks, and Why is gone.
- Extend `CompletedLine` (`PracticePanel.tsx:65-68`: `leafId`, `slips`) with the hand list (`{ ply, clean }[]`). App sets it in `updateDrill` (`src/App.tsx:248-255`); PracticePanel hands its latest list with each drill update (for example `onDrill(next, hand)`, with the move just played already in it, so a line that ends on your move and one that ends on the opponent's reply both carry it). PracticePanel starts with `completed.hand` when it mounts on a completed line.
- Do not keep PracticePanel mounted under the game (its 2.2 s `NEXT_LINE_MS` timer and Enter handler would still advance the session).
- The remount restarts the 2.2 s auto-advance: the e2e reads the result straight after Leave.

### "not quite … also playable" (1.4, decisions #4)

- `src/practice/consequence.ts:73` (`said`, the `playable` verdict): stop saying "also". Text: "{san} is a little worse." The head stays "not quite"; the slip stays (ADR 0014). No other verdict changes.
- Update `src/practice/consequence.test.ts:32-34`, `:94` and `:103` (and its title) to the new text.

### The foot in view on short windows (1.6, verifier)

- The foot's buttons already stay in view (the foot is top-aligned); what breaks is the Why note's text: 1.e4's 131-character note ends 16px past the shell at 1366×650 and 36px past it at 1280×600, and `.practice-shell[data-wide]` has `overflow: hidden` (`App.css:1626-1629`), so the tail can't be reached. Over all 2,842 notes the median is 122 characters, p90 139, max 170.
- Let the wide shell scroll (`overflow: hidden auto`), so nothing is ever cut.
- On short windows (for example `@media (max-height: 800px)`), size `--drill-board-size` (`App.css:107` and the ≥1100px override at `:113`) for a four-line foot (subtract about 172px in place of 156), so a note of up to about 170 characters is in view without scrolling. At 1440×900 the board stays 680px.

### The toast at the top (1.7)

- `.toast-region` (`App.css:3962-3971`): from `bottom: 24px` to the top centre under the header (`top: calc(var(--header-h) + var(--space-3))`), on every page; the enter animation rises from -8px; reduced motion stays static. Toasts come only from Practice reviews, so at the top they cover only the line name for about 4 s.

### No line breaks inside moves (1.8)

- Move tokens never break: in the session list (`SessionPanel.tsx:70-73`, title and replies), the header's line name (`PracticeHeader.tsx:48-50`), the chapter list (`ChapterPicker.tsx:91-95`) and the plan dots' labels, wrap each move token ("7…Ke6", "3.Bc4") in a nowrap span. A pure helper splits a name into text and move tokens (e.g. `splitMoves` in `src/practice/names.ts` or its own file, Vitest).
- Hyphenated terms in cues ("d-pawn", "c-file": 34 cues across the notes files) never break: render the hyphenated word in a nowrap span (keeps the text identical, so screen readers and the e2e `cueOf` helpers read the same string), or use U+2011 as the plan says and normalise in the e2e helpers.

### The chapter list and the empty This line (6.7)

- At ≥1100px the chapter list opens in place in the session panel (`App.css:1998-2068`, "In the session panel the picker is the list's heading"): make it a plain indented list under the heading: no surface, border, shadow or radius; rows as text with the progress muted at the right; the current chapter marked by a 2px accent left rule and weight. Below 1100px it stays a popover in the one overlay style (ticket 01).
- This line (`LinePanel.tsx:55-79`) shows nothing (no heading) until the first move, keeping its grid column so the board doesn't move. Update `e2e/app.spec.ts:2389` (it expects the heading at the start).

## Acceptance criteria

- [ ] Vitest: the result's text and tone (all clean, one slip, none clean, m = 0; the session's count, none counted); `splitMoves` (a name with one move, two, none, "1.e4", "7…Ke6"); the new playable text in `consequence.test.ts`.
- [ ] Playwright (Italian, fresh record, 1440×900): a clean line ends with "n of n clean" in the foot, success tone; nothing is drawn over the board (no element inside `.practice-board` other than the board and the fork overlay).
- [ ] Playwright: a line with one slip reads neutral; a line with no clean move reads danger; an open Why note replaces the result and closing it brings it back.
- [ ] Playwright (below 1100px, e.g. 1000×800): at a line's end the result replaces the LineStrip.
- [ ] Playwright: a line where every move plays itself (settle the moves, then Review anyway) reads "Line complete" with no count; the live region never contains "0 of 0".
- [ ] Playwright (`e2e/bots.spec.ts` or a new spec, scripted engine): end a line with a slip, Play on, Leave game: straight after, the foot reads the same "n of m clean" in the same tone, This line (1440) keeps the slip mark and cues, and Why is offered.
- [ ] Playwright: a worse-but-playable try reads "{san} not quite" and "{san} is a little worse.", never "also playable".
- [ ] Playwright at 1366×650 and 1280×600: with 1.e4's Why note open, the note's bottom is inside the viewport; at 1440×900 the board is 680px.
- [ ] Playwright: the goal toast shows under the header and doesn't overlap the foot at 1366×650.
- [ ] Playwright (1440): no session row or chapter row breaks inside a move token (each `.move-token` is one line high).
- [ ] Playwright (1440): the chapter list in the session panel has no border or shadow; This line has no visible text before the first move and shows it after.
- [ ] `docs/adr/0015-the-line-result-sits-in-the-foot.md` written.
- [ ] `npm run shots` BEFORE/AFTER for the Practice routes; `npm run lint && npm test && npm run build && E2E_PORT=5302 npm run e2e` green.

## Files likely touched

`src/components/PracticePanel.tsx`, `src/components/PracticeFoot.tsx`, `src/components/LinePanel.tsx`, `src/components/SessionPanel.tsx`, `src/components/ChapterPicker.tsx`, `src/components/PracticeHeader.tsx`, `src/components/PlanDots.tsx`, `src/App.tsx`, `src/practice/consequence.ts` (+ test), `src/practice/result.ts` (new, + test), `src/practice/names.ts` (+ test), `src/App.css`, `e2e/app.spec.ts`, `e2e/bots.spec.ts`, `docs/adr/0015-the-line-result-sits-in-the-foot.md`.

## As built

Branch `feat/ui-ux-02`. ADR: `docs/adr/0015-the-line-result-sits-in-the-foot.md`.

### What exists now, where

- **The result** is the foot's left slot, `<p class="practice-outcome" data-testid="practice-outcome" data-tone>` in `PracticePanel.tsx` (the slot's order: open note, wrong-move line, cue, result, stop line, then the LineStrip below 1100px). Text and tone come from `src/practice/result.ts`: `resultTone(clean, total)`, `lineResult(clean, total)` ("7 of 8 clean"; "Line complete" for m = 0) and `sessionResult(score, stopLine)` ("Session done · 3 of 4 clean · All caught up in …"; "Session done" with no line). Tests: `src/practice/result.test.ts`. A 16px check icon (an inline svg filled `--success`) shows only on success. The chip over the board and its CSS are gone; `.success-chip` stays for the landing's Practice demo.
- **The live region** keeps its titles. With m = 0 it says "Line complete!" with no count. After the plan's last line it says "Session done · n of m clean. This line: n of m clean", followed by the stop's line when there is one.
- **Surviving a bot game:** `CompletedLine` now extends `LineSoFar` (`hand: HandMove[]`, `replayTo`, `fork`; `PracticePanel.tsx`). `onDrill(next, line)` hands it up with each drill update, and `updateDrill` in `App.tsx` keeps it with the completed line. A panel mounted again on a completed line starts from it, so after Leave game the result, This line (slip marks, cues, which replies are muted or accented) and Why are as they were. Practice is not kept mounted under the game.
- **The playable verdict** reads "{san} is a little worse." (`consequence.ts`); the head stays "not quite" and the slip stays.
- **Short windows:** the wide shell inherits `overflow: hidden auto`. The board's chrome reserve is a token, `--drill-chrome-h`: 156px, and 180px under `@media (max-height: 800px)`. Both `--drill-board-size` formulas read it, and at 1440×900 the board stays 680px. The foot wraps: `.practice-foot` has `flex-wrap: wrap`, the left side is `flex: 1 1 200px`, and the actions take `margin-left: auto`.
- **The toast** sits top centre under the header (`.toast-region`, `top: calc(var(--header-h) + var(--space-3))`) and comes in from -8px. Reduced motion keeps it static.
- **No breaks inside moves:** `splitMoves` in `src/practice/tokens.ts` (+ test) finds move tokens (`1.e4`, `7…Ke6`, `4…Bc5?`, `8.O-O-O`) and hyphenated words (`c-file`, `e-pawn’s`, `Caro-Kann`). `src/components/Unbroken.tsx` renders them as `.move-token` / `.word-token` nowrap spans, with the text unchanged. It is used in the session rows (title and replies), the header's line name, the chapter toggle and options, and every cue (the foot, the slip line and This line).
- **The chapter list** in the session rail (≥1100px) is a plain indented list: no surface, border, shadow or radius. The current chapter has a 2px accent left rule and weight 600, and hover turns a row accent. Each option is two rows: the name, then the reply (if any) and "n of m · k due" muted at the right. Below 1100px it stays the popover, with the same rows.
- **This line** is an empty, `aria-hidden` aside (no heading) until the first move. It keeps its grid column, so the board doesn't move.
- **e2e:** `e2e/practice-result.spec.ts` (14 tests: one per acceptance item, plus the result sharing the buttons' row at 1366×650). `e2e/app.spec.ts` reads `practice-outcome` in place of the chip, a session's end may be followed by the stop's line, the Why test checks that the result gives way to the note, and This line is empty at the start.

### Two-way doors decided

- **180px, not 172px**, for the short-window reserve. At 172px the 1280×600 Why note on 1.e4 ended 4px past the viewport. It costs the board 24px on windows ≤ 800px tall (1440×723 gets a 479px board).
- **The foot wraps** when its left side would drop under 200px. Without the wrap, at a line's end on short windows a note sat in a 97–147px slot beside four buttons, and 2,639 of the 2,842 notes overflowed at 1366×650. With it, the note takes the board's width and the buttons drop to a row of their own, right-aligned. A line's result is a short phrase, so its slot is as wide as its text (`.practice-foot-left:has(> .practice-outcome)`, `flex-basis: auto`): it stays on the buttons' row at 1366×650 and 1000×800, and takes its own row only when that row is too narrow (390px, or a long "Session done · … · All caught up in …").
- **Nowrap spans, not U+2011,** for hyphenated words: the text stays byte-for-byte the same for screen readers, copy and the e2e cue helpers.
- **PlanDots is unchanged.** Its labels are a `title` and visually hidden text, so nothing visible can break.
- **Chapter rows put the name on its own row** (reply and progress under it), in the rail and the popover alike. At the rail's 236px a name / progress grid broke "Two Knights Defense" over three lines.
- **The session result carries the stop's line** ("· All caught up …") in the same tone. The separate `practice-stop` line now shows only for a stop with no line just played.
- **The result fades in** with the cue's 240ms `cue-in` (no-preference only).
- **m = 0 can't be reached in the normal flow.** `nextPlanned` drops plan entries whose moves are all settled, and Review anyway clears `settled`. Its only real path was the bot-game return, which this ticket fixes. So "Line complete" (no count) is pinned by Vitest (`lineResult(0, 0)`), and the e2e checks that the live region never says "0 of 0" after Leave game, in place of the acceptance's "settle, then Review anyway" e2e.

### Note fit (all 2,842 notes, after)

| Size | Mid-line, note past the viewport | Line's end, note past the viewport |
| --- | --- | --- |
| 1440×900 | 0 | 0 |
| 1366×650 | 0 | 0 |
| 1280×600 | 178 (6%; the shell scrolls to them) | 0 |
| 1000×800 | 0 | 819 (see deferred) |
| 390×844 | 0 | 0 |

### Deferred

- At 1000×800, a line's end with a note open can run past the viewport (819 notes; the shell scrolls). Below 1100px the header wraps to extra rows that `--drill-chrome-h` doesn't count. This belongs to ticket 03 (header fits) and ticket 19 (phone practice).
- The toast covers the line name for about 4s (accepted by plan 1.7).

### Shots

`/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/02/before/` and `.../after/` (17 each, from `practice.shots.ts` in that folder): the start, clean, slip and none-clean ends at 1440×900, the end at 1000×800 and 390×844, the session's end, after a bot game, the playable try, the session rows, the chapter list open at 1440 and 1000, Why at 1366×650 and 1280×600, and the toast at 1366×650. `npm run shots` for the Practice routes is at `shots/02-before/` (taken on feat/ui-ux) and `shots/02-after/` in the worktree (git-ignored).

### Checks

`npm run lint`, `npm test` (83 files, 2,998 tests) and `npm run build` are clean. Playwright with `E2E_PORT=5302`: app, bots, chapters, header, practice-result, side-mark and a11y (153 tests). Six failed under load in the first run. Two were real and are fixed: the session end now carries the stop's line. The others (Explore expand/collapse, zoom, two bots-at-rating first loads) are untouched by this ticket and pass alone, repeatedly.

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
