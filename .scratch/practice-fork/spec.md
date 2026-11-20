# Spec: Practice — the fork on the board

Status: approved design (David, 2026-11-19: prototype variant **D**, in the brief); tickets 01–08 in `issues/`. Decisions: [decisions.md](decisions.md). ADR: `docs/adr/0011-a-session-reviews-each-move-once.md` (amends ADR 0003). Glossary: `CONTEXT.md` "Practice" (session, session plan, replay, fork, line name, idea cue, hint).

Prototype (read only, throwaway): branch `prototype/practice` at 9f3000b, `src/proto/practice/` (variants C and D; A, B and E were not chosen). It was White-only, Italian-only, with a mocked record and hand-written cues for five lines.

## Problem Statement

"When I practise a line and finish it, it goes to the next line, but I'm not sure which line it's talking about." (David)

- Every line starts from move 1, so the first minute of each line looks the same as the last one. Nothing shows where this line leaves the one I just played.
- The line's name is "Hidden until complete", and when shown it is the leaf's full Lichess name, which most lines share: 86 of the 801 lines in the 12 openings have a name of their own.
- I replay the same opening moves by hand in every line, and each replay is counted as a review.
- A New move comes with no help short of a hint, and a hint goes straight to the piece.
- The panel is full of text and counters (status, sub-line, done, accuracy, due today, New this session).

## Solution

Prototype D, for both sides and all 12 openings:

1. **The fork on the board.** When a line starts, the moves you already played this session replay by themselves, fast. Then the opponent's reply that makes this line different lands with an accented arrow and a small label ("Now · 4…d5"), beside a faded, struck-through arrow and label for the reply the earlier line had ("4…Bc5"). The first line of a session has no fork: you play it from the start.
2. **Idea cues.** Before each of your moves that is New, a cue of two to six words says what the move is for ("Knight: hit f7 again"), without naming the move or its square. The Hint is a ladder: the idea, then the piece, then the move. Show move is gone; Skip stays.
3. **Real line names.** Each line is called by the deepest real opening name on its path, shortened, with the opponent's replies that set it apart ("Fried Liver Attack · 7…Ke6") and its family small beside it ("Two Knights Defense").
4. **Calm side panels** (desktop). Left, "This line": its moves filling in as you play, each move you played gaining its cue, the fork reply accented. Right: today's goal as a ring and the session's lines by name (clean, slipped, now, next). At phone width only the header, the dots, the board and the foot remain.
5. **One review per move per session** (ADR 0011). A move you played plays itself for the rest of the session.
6. **Minimal text everywhere.**

## User Stories

**Which line am I on**
1. As you, I want a new line to replay the moves I already played this session by themselves, so that I don't repeat them by hand.
2. As you, I want the opponent's reply that makes this line different shown with an arrow and a label, so that I see where this line starts.
3. As you, I want the reply the earlier line had shown faded and struck through beside it, so that I see what changed.
4. As you, I want the comparison made with the most similar line I played this session, not just the last one, so that the fork is as deep as it can be.
5. As you, I want the first line of a session to start from move 1 with no fork, so that nothing is compared with nothing.
6. As you, I want to skip the replay with a key or a tap, so that I'm never waiting.
7. As you with reduced motion on, I want the board to jump to the fork with both labels shown, so that I get the information without the animation.
8. As you playing Black, I want the replay, arrows and labels from Black's side of the board, so that the Sicilian works like the Italian.
9. As you, I want the fork labels to stay until I play my next move, so that I can read them.
10. As you, I want a line that came back after a slip marked "again" and replayed up to the move I slipped on, so that I go straight to what I got wrong.

**Line names**
11. As you, I want each line called by a real opening name, so that I can look it up and talk about it.
12. As you, I want the name shortened by what the page already says, so that "Italian Game:" isn't repeated on every line.
13. As you, I want lines that share a name told apart by the opponent's reply, so that two "Fried Liver Attack" lines are different things.
14. As you, I want the family ("Two Knights Defense") small beside the name, so that I know the neighbourhood.
15. As you, I never want an invented name, so that what I learn is what books and sites call it.
16. As you, I want the name from the start of the line, not after it, so that I know what I'm playing.

**Idea cues and the hint ladder**
17. As you meeting a New move, I want a short cue of its aim before I play, so that I learn why and not only where.
18. As you, I want the cue never to name the move or its square, so that I still have to find it.
19. As you on a move I've seen before, I want no cue unless I ask, so that I recall it myself.
20. As you, I want Hint to give the idea first, then the piece, then the move, so that I take only the help I need.
21. As you, I want the Hint button to say what the next press gives ("Hint piece"), so that I know before pressing.
22. As you, I want a cue shown by itself on a New move not to cost me a clean review, so that learning a move isn't a slip.
23. As you, I want asking for the idea on a move I'm supposed to know to count as a slip, so that Known means I recalled it.
24. As you on a move with no cue written yet, I want the first hint to highlight the piece, so that the ladder still works.
25. As you, I want each move I played to show its cue in the line list afterwards, so that the line reads as a plan.

**The session**
26. As you, I want to see how many lines this session has and where I am, as dots, so that I know how long it is.
27. As you, I want the session's lines listed by name with their state, so that I see what I did and what's next.
28. As you, I want a slipped line to come back after two others, so that I get a second go while it's fresh.
29. As you, I want each move reviewed once per session, so that my daily tally is moves I recalled, not trunk moves repeated.
30. As you, I want a move I slipped on to come back by hand, so that a slip isn't hidden by the replay.
31. As you, I want a session to end with "Session done · 5 of 6 clean", so that it has a finish.
32. As you with more due after a session, I want one button to keep going, so that I can clear the day.
33. As you at the New allowance, I want "Learn 10 more" as today, so that I choose when to take on more.
34. As you with nothing due and nothing New, I want "All caught up" and Review anyway, as today.
35. As you, I want today's goal as a ring beside the board, so that I see progress without a row of counters.

**The line itself**
36. As you finishing a line, I want "4 of 4 clean" on the board, so that the result is one glance.
37. As you, I want the next line to start by itself after a moment, or at once on Enter, so that the session flows.
38. As you, I want Review (Explore on this line) and Play on (a bot game) still offered at the end of a line, so that nothing I use is lost.
39. As you making a wrong move, I want the move struck through with "not quite", the cue, and what my move costs, so that the slip teaches without giving the answer away.
40. As you, I want Skip to drop the line and move on, as today.

**Everything else keeps working**
41. As you, I want Punish mode to work in the new layout, named by the position and the mistake, so that the toggle doesn't lead to an old screen.
42. As you coming from Explore's "Practise this line" or a hotspot on My Games, I want that line first, so that the link does what it says.
43. As you on a phone, I want the header, the dots, the board, the cue and two buttons, so that it fits one screen.
44. As you using a screen reader, I want the status ("Your move", "Not quite", the result) announced, so that the cut text isn't cut for me.

**Cue data**
45. As the owner, I want one cue for each of the 949 positions of mine across the 12 openings, so that no New move is without one.
46. As the owner, I want every cue machine-checked (length, the piece, no move or destination square, claimed attacks real), so that agents can write them safely.
47. As an agent writing cues, I want a script that lists the moves missing a cue with their notes, so that I know what to write and from what.
48. As the owner, I want a review table of cues beside notes, so that I can skim an opening's cues in a minute.

## Acceptance Criteria

Checked by Vitest (`npm test`), Playwright (`npm run e2e`) or the running app.

**Names**
- For every line of every available opening, the name module returns a non-empty title, and title plus replies is unique within the opening (data test). Measured today: 801 lines; by full Lichess name 86 are distinct and none is unnamed; under the rule below 82 need no reply, 475 one, 242 two, 2 three; the longest is 42 characters (as built; first measured as 477 / 240 and 40).
- Italian: the leaf of 3…Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 is "Fried Liver Attack · 7…Ke6" with context "Two Knights Defense"; the Traxler line is "Traxler Counterattack" with no reply.
- London (root named "Queen's Pawn Game: Accelerated London System"): a line with only the root's name is titled "London System" plus its replies.
- King's Pawn Game as Black: a line named "Scotch Game: Classical Variation" has title "Classical Variation", context "Scotch Game".

**The fork and the replay**
- In a seeded Italian session, line 2 starts with no click: the shared moves appear by themselves, then the fork reply; an element with the text "Now · {label}" and a struck-through element with the earlier reply's label are on the board, each with an arrow; they are gone after your next move.
- Line 1 of a session shows neither label and waits for your first move (White) or plays the opponent's first move at normal pace (Black).
- Pressing Space during the replay shows the fork position at once, labels included. So does a click on the board.
- With `prefers-reduced-motion: reduce`, line 2 shows the fork position and both labels without intermediate positions.
- The same flow passes on `#/learn/sicilian` with the board facing Black and labels such as "Now · 3.d4".

**Reviews**
- After two seeded lines sharing a five-ply prefix, today's tally equals the number of distinct moves of yours played by hand, not the sum of both lines' moves; the progress record has one review's worth of schedule for each.
- A move slipped in line 1 and shared with line 2 is not replayed for you in line 2: the replay stops before it.
- A slipped line reappears as the third line after it, tagged "again"; its replay stops at the first move you slipped on.

**Cues and the ladder**
- On a New move with a cue, the cue is visible before any click and the Hint button reads "Hint piece"; playing the move first try records a clean review.
- On a Learning or Known move no cue is visible and the button reads "Hint idea"; pressing it shows the cue and the review is then a slip.
- Presses go idea → piece (the from-square ringed) → move (both squares ringed, the move played for you after 700 ms, a slip). No "Show move" button exists.
- A move without a cue: the button reads "Hint piece" from the start.
- `npm run cues-todo` prints `# <id>: 0/<m> cues missing` for all 12 openings (949 in all, 57 for the Italian); the cue data test passes with no opening exempt.

**Session, panels, states**
- The header shows one dot per planned line; the right panel lists the same lines by name; states change to clean or slipped as lines finish.
- A finished line shows "{n} of {m} clean" on the board, m being your moves played by hand in it; the next line starts 2.2 s later or on Enter. Review and Play on are present and work as today.
- After the last planned line: "Session done · {n} of {m} clean" and exactly one of Keep going, Learn 10 more, or "All caught up" with Review anyway.
- At 1440 wide: both panels visible, no counters row, no move strip under the board. At 390 wide: no side panels, no horizontal scroll, the cue and the two buttons below the board.
- Punish mode: the header reads "{title} · {mistake}?" and the hint ladder works; no fork labels.
- `#/learn/italian?mode=practice&node=<id>` starts on the line through that node; Explore's "Practise this line" likewise.
- `npm run lint && npm test && npm run build && npm run e2e` green.

## Implementation Decisions

Pure modules in the practice folder, time and `rng` passed in, as `session` and `punish` are today. State stays in `App` (`useState`), flowing down as props; local view state (selection, the wrong-move flash, the hint rung, "replay skipped") lives in the panel and is reset by its `key`, never by an effect. No state library.

### 1. Line names (pure)

`lineNames(tree)` returns, for every leaf, `{ full, context, title, replies }`; `displayName` joins title and replies with " · ". Memoised per tree like `linesOf`.

- **Full name:** the `opening.name` of the deepest node on the path that has one (the root included). No line is unnamed today; should one be, its full name is the opening's configured name.
- **Segments:** split the full name at ": " and then ", " ("Italian Game: Two Knights Defense, Fried Liver Attack" → three segments). Drop the leading segments it shares with the root's own name, then a leading segment equal to the opening's configured name. That is "the prefix the page already shows".
- **Title:** the last remaining segment; with none left, the opening's configured name ("London System"). **Context:** the segment before the title, if any.
- **Replies:** among the lines of the opening with the same title, take the reply at this line's deepest divergence from any of them; keep only the lines that play the same move at that ply; repeat until none is left. The replies are written in move order as move labels ("4…Bc5", "5.Bd3"). The divergence is always the opponent's reply, because you have one move per position.
- The external Lichess opening list is not used: measured on the prototype, it adds 3 distinct names over 801 lines and mislabels transpositions.
- Punish: the name of a punish is the same rule applied to its node (title and context from the node's deepest name), followed by the mistake's move label and "?".

### 2. Settled moves and who plays a ply (ADR 0011)

The session gains `settled`: the keys of your moves whose latest review this session was clean. A clean review adds the key; a slip removes it. "Review anyway" and a fresh session empty it.

For the ply about to be played on the current line: the opponent's ply plays itself; yours plays itself if its key is settled, else it waits for you. A move that plays itself records no review. This one rule covers the replay at the start of a line, a transposition into a position you already played, the moves of a line you skipped half-way, and a returning line (everything but the slipped moves plays itself).

### 3. The fork (pure)

`forkOf(completed, next)` takes the move lists (standard UCI from the start position) of the lines completed this session, in order, and the next line's. It returns null or `{ of, ply, reply, earlier }`:

- `ply`: the length of the longest common prefix, by moves, between `next` and any completed line; `of`: the completed line that has it, the most recently completed on a tie.
- `reply`: the next line's move at `ply`; `earlier`: the other line's move there.
- Null when nothing is completed yet (the first line), and when the most similar line is the same line (a line back after a slip: tagged "again", no fork).
- Skipped lines are not compared against (they were not played), though the moves you did play in them are settled.
- Transpositions: similarity is by moves, not positions. A line that reaches an already-played position by another move order forks where its moves first differ; if your move in the reached position is settled it plays itself (rule 2).
- Punish drills have no fork.

### 4. Replay timing

Constants beside the existing ones (`OPPONENT_MS` 550, `SHOW_MOVE_MS` 700, `NEXT_LINE_MS` 2200 stay):

- While every ply so far has played itself and the ply is before the fork: the first after 500 ms, then one every 260 ms (piece animation 180 ms). This also applies to a returning line, up to its first move for you.
- Before the fork reply: a 1000 ms pause, during which the earlier reply's faded arrow and struck-through label show. Then the fork reply is played and its accented arrow and "Now · {label}" show.
- From the fork on: self-playing plies use the normal 550 ms.
- Both arrows and labels stay until you play your next move by hand, or the line ends.
- **Skip:** Space, Enter, → or a click or tap on the board during the replay puts the board at the first ply that waits for you (or the end of the line), with the fork arrows and labels if the fork was passed. It records nothing.
- **Reduced motion:** the same jump happens by itself when the line starts; piece animation is off.
- If the replay stops before the fork (a slipped move in the shared part), you play from there, and the fork reply later arrives at normal pace with its arrows and labels.

The arrows and labels are the app's own overlay on the board (SVG and positioned labels as children of `Board`), coloured by tokens on `:root`, placed by square and the board's orientation, so they work from Black's side and keep the no-literal-colours rule; react-chessboard's `arrows` option needs literal colours and is not used. Labels are clamped inside the board. When both replies end on the same square, the earlier label sits on its origin square.

### 5. The session plan (pure)

`pickLine` stays the one step rule and the only place the order of preference lives: the line with the most due moves, else the line with the most New moves that fit the room left in the allowance (none fits: the fewest), ties to the heavier line, then one `rng()` call, skipped lines last. Two changes: it ignores settled moves when counting due and New, and the retry queue moves into the plan.

`planLines(session, tree, progress, now, rng)` folds `pickLine` over a simulated copy of the session, assuming each picked line is played clean (its moves become settled, its New moves count against the allowance), until the rule finds no line or the plan holds `PLAN_LINES` = 8. The result is stored in the session as `plan`: entries `{ leafId, state: 'next' | 'now' | 'clean' | 'slipped' | 'skipped', retryOf }`. Advancing to the next entry needs neither `rng` nor the time.

- **A requested line** ("Practise this line", a `?mode=practice&node=` link) is the plan's first entry; the fold continues after it.
- **A slip:** when a line completes with a slip, one retry entry for it is inserted after the next two entries (at the end if fewer remain), once. When a retry's turn comes and none of your moves on it is unsettled, it is dropped. Retries do not count toward the 8.
- **Skip:** the entry becomes `skipped`, the line joins `skipped` (last in later picks, as today), the next entry starts.
- **End of the plan:** the step rule is run once on the real session. A line found: "Keep going" plans the next lines (same session: settled moves and the allowance carry over). None, with New moves left: "Learn 10 more" raises the allowance by 10 and plans. None at all: "All caught up", with Review anyway (empties `settled`, plans by weight as today).
- **Consequences for the counts** (the coordinator's question): a due move reviewed clean stops being due, so "most due moves" already ignores it in the real record; the settled filter is what makes the same true inside the fold. A slipped move stays due and unsettled, so it still counts. The New allowance counts each New move once, when you first play it by hand (`introduced`, unchanged); the fold counts a planned line's New moves once across the plan. A session of five Italian lines introduces the same New moves as before but records about half the reviews.
- Punish mode keeps `pickPunish` and the retry queue as they are; its drills are not planned ahead.

### 6. Hint ladder and the clean rule (pure)

For the move you are on: `rungs` are idea, piece, move; without a cue, piece, move. `shown` starts at idea when the move is New (by the record before this review) and has a cue; otherwise at nothing. Each Hint press shows the next rung. The button's label names the next rung ("Hint idea", "Hint piece", "Hint move") and is disabled after the last.

- The review is clean when there was no wrong attempt and no Hint press. The automatically shown cue is not a press.
- The move rung rings both squares and plays the move after `SHOW_MOVE_MS`, recording a slip, as Show move did.
- After a wrong attempt the cue (if any) shows at no further cost: the review is already a slip.
- A line's result counts moves, not presses: "{clean} of {played} clean", `played` being your moves played by hand in it.

### 7. Cues are data

- **Where:** a `cues` table beside `notes` in each opening's notes file, keyed by move key like the notes: `{ "notes": {…}, "cues": {…} }`. It loads with the notes (no new chunk, shim or loader case); the note-table type gains the optional `cues`. The notes test's "only a `notes` key" check allows `cues`.
- **Shape:** a string of two to six words, no full stop, optionally starting with the moving piece and a colon: "Knight: hit f7 again", "take the centre". The UI bolds the piece.
- **Check** (one pure checker, used by the data test and the script). For the cue of move M in position P:
  1. its key is one of your move keys in the tree (no orphans), and the move has a note;
  2. two to six words, at most 40 characters, no trailing full stop;
  3. a leading "Piece:" names the piece that moves (the king for castling);
  4. M's SAN does not appear as a whole token (check marks ignored, as the notes test does), nor does its destination square; for castling, no word starting "castl";
  5. every square named is attacked, after M, by the moved piece or by a piece of yours that did not attack it before M (chess.js `attackers`; defending your own man counts);
  6. after an attack word (hit, attack, kick, chase, threaten, target, pressure, fork) each opponent piece named is attacked in the same sense; "fork" needs two;
  7. "check" requires check after M; take, capture, recapture and win require M to be a capture.
  Claims outside this vocabulary are not verified; the script lists such cues as "unchecked" for a human skim.
- **Coverage test** beside the notes test: an opening with a `cues` table must have a valid cue for every one of your moves; once ticket 07 lands, every available opening must have the table.
- **`cues-todo` script** (like `notes-todo`, optional opening id): JSONL of your moves missing a cue (`openingId`, key, move label, SAN, piece, line, the note), then `# <id>: n/m cues missing`; `-- --all` prints a Markdown review table (move, cue, note, check result).
- **Pipeline, per opening:** run `cues-todo`; an agent writes each cue from the move's note and position; run the data test until no violation; a second agent reads the `--all` table against the board for sense (the checker cannot judge that); commit that opening's notes file alone.
- **Fallback:** a move without a cue has a two-rung ladder and shows nothing by itself.
- Punishes have no cues in this spec.

### 8. Screen and components

The Practice body becomes three columns at desktop width: This line | the board column | the session. `PracticePanel` remains the one component `App` mounts (same `key` per line and per stop); inside it, small named components: the header (context, line name, "again", dots), the fork overlay, the line panel, the session panel, the foot.

- **Header:** context small, the line name in the serif face, "again" for a retry, one dot per plan entry (state by colour and shape, the line's name as its accessible label).
- **Board:** as today (680 at desktop; only your pieces move; drag or click), plus the fork overlay and the result chip.
- **Foot, left:** after a wrong attempt, the tried move struck through, "not quite", and the consequence line; else the cue when one is showing, tagged "New" when shown by itself; else nothing at desktop width (at phone width, the line so far as one row of moves). **Right:** Hint and Skip while playing; Review, Play on and Next after a line.
- **This line (left):** numbered rows of your move and the reply, filled as played; replayed moves muted; the fork reply accented; a slipped move marked; under each move you played by hand, its cue.
- **Session (right):** the Lines / Punish toggle, the goal ring ("12 of 20 today", from today's tally), the plan's lines by name with a state mark. A retry does not add a row: a line shows its latest state.
- **Cut:** the status title and sub-line, the side labels and "Click a piece…", "Thinking…", the done and accuracy counters, "Due today", "New this session", the per-line name card, borders and cards around panels, the move strip under the board at desktop width. A visually hidden live region keeps announcing the status ("Your move", "Not quite", the result, the stop).
- **Slip:** the slip card goes. The foot shows what the tried move costs (`consequence`, unchanged except that the "also playable" sentence no longer names the taught move). The full note is one click away after the line (Review). This amends gamification "Slips teach" (decisions.md).
- **End of a line:** the chip on the board reads "{n} of {m} clean" (success tone when n = m). Auto-advance after 2.2 s stays; Enter or Next goes at once. No "Again" button: a slipped line returns by itself.
- **End of the session:** "Session done · {n} of {m} clean" (lines), no auto-advance, one action as in section 5.
- **Phone (the existing 760 px breakpoint):** the panels are not rendered; the toggle moves into the header row; the cue wraps under its piece.
- **Punish mode:** the same shell. Header: the punish's name; dots and the session list show the punishes done and the current one (nothing ahead, as they are not planned); This line shows the moves to the position muted, the mistake accented, then your punish; the hint ladder applies with two rungs; stops and their texts as today. Out of scope there: planning ahead, the replay, the fork, cues.
- **Entries kept:** "Practise this line", `?mode=practice&node=`, hotspot links, "Play on" from the end-of-line actions, Review back to Explore.

### 9. What does not change

The progress record (version 1, no new field), `recordReview` and the spacing, the daily goal sizes, the streak, the index written when Practice starts, account sync of reviews, Explore, bot games, the landing's `PracticeDemo`.

### 10. The vision map

When the last ticket lands, update `.vision/map.json` with the vision skill: under "Practise a line", new steps for the session plan (`planLines`), the fork (`forkOf`), the replay and settled moves, line names (`lineNames`), and the hint ladder; "Pick the next line" notes the settled filter; "Your attempt" and "Slip card" are rewritten; facts gain `PLAN_LINES` 8 and the replay timings; the notes data gains the cue count (949); the "Practice session" part's summary and refs follow; one history entry.

## Testing Decisions

Good tests here assert what you see or what is recorded, never internal shape: a name, a fork's ply and two replies, the order of a plan, a review being clean, a label on the board.

- **Vitest, pure modules** (`node` env, colocated): names; fork (first line, ties, the same line, a skipped line, a transposition fixture); plan (the fold equals stepping `pickLine` by hand; settled moves ignored; retry insertion and drop; the cap of 8; a requested line first; Review anyway); the ply rule; the hint ladder and clean rule; the cue checker (each rule failing on a fixture). Catches the logic; misses timing and layout. Prior art: `session.test.ts`, `punish.test.ts`, `consequence.test.ts`.
- **Vitest, data tests** over the committed files: line names unique and non-empty for every available opening; cue coverage and validity. Catches bad data; misses whether a cue makes sense. Prior art: `opening-notes.test.ts`, `opening-tree.test.ts`.
- **Playwright** (Chromium, `?seed=`): the flow as in Acceptance Criteria, including one run with reduced motion emulated, one on the Sicilian as Black, one at 390 wide, Punish mode, and the two entry links. The existing Practice tests in `e2e/app.spec.ts` are rewritten ticket by ticket as the texts and controls they assert go away; the progress tests that drive Practice (due first, slip comes back, caught up, New allowance, daily goal, mastery toast) keep their intent with new tally numbers. Catches wiring, timing and layout; slower, so each behaviour is asserted once.
- No new test dependency.

## Dependencies

- Master at 1b9fa2d. Nothing external: no service, no key, no schema.
- The notes of all 12 openings (complete today) are the source for the cues.
- Ticket 07 needs agents to write 892 cues; the checker and `cues-todo` from ticket 06 come first.

## Risks

- **The daily goal gets harder** (about half the reviews per line). Contained by leaving the goal sizes alone and telling the owner (decisions.md, owner's call 1).
- **E2E churn:** about 35 Playwright tests drive Practice. Contained by each ticket rewriting only the tests its change breaks, and by keeping test ids where the element survives.
- **A cue that passes the checker but misleads.** Contained by the second-agent table read and the owner's skim; a wrong cue is one line of JSON to fix.
- **Timers:** the replay adds timers to a component already driven by them. Contained by the existing pattern (effect events, a newer state cancels a pending timer) and by a pure ply rule the timers only execute.
- **Labels over pieces or off the board** on edge files and from Black's side. Contained by clamping and a Black e2e run.
- **"Fork" also means a chess tactic.** The glossary says which is which; cues may use the chess sense.
- **Persistence:** none new. A session lives in memory only; a reload starts a fresh one, as today.

## Verification

`npm run lint && npm test && npm run build && npm run e2e`, plus `npm run cues-todo` (0 missing). By hand: `npm run dev`, Italian as White: play two lines and watch the fork; slip once and see the line return "again"; climb the hint ladder on a Known move; finish the session. Then the Sicilian as Black, reduced motion on in the OS, and a 390-wide window.

## Out of Scope

- Teach-first (variant E): showing a New move before testing it.
- The session list as a rail of replayable lines; hand-off cards between lines (variants A, B).
- Cues for punishes; planning or a fork in Punish mode.
- The external Lichess opening names.
- Changing the daily goal sizes, the spacing, or the progress record.
- An "Again" button at the end of a line.
- Explore, the landing demo, bot games, My Games.

## Further Notes

- Measurements were taken on the committed trees with throwaway scripts (lines, names, your moves: 949; 123 of them are reached by more than one move order in their opening, mostly in the Black openings, which is why rule 2 is by position).
- `CLAUDE.md`'s Practice paragraph is rewritten by the last ticket.

## Tickets

- 01 Line names in Practice (blocked by: none)
- 02 The session plan and its dots (blocked by: 01)
- 03 One review per move, and the replay (blocked by: 02)
- 04 The fork on the board (blocked by: 03)
- 05 The hint ladder (blocked by: none)
- 06 Cues: the format, the checker, the Italian's 57 (blocked by: 05)
- 07 Cues for the other eleven openings (blocked by: 06)
- 08 Side panels, the phone layout, the end states (blocked by: 02, 04, 06)
