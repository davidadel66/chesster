# Practice — the fork on the board: decisions

Spec: [spec.md](spec.md). ADR: `docs/adr/0011-a-session-reviews-each-move-once.md` (amends ADR 0003).

## Approved by David (2026-11-19, the brief, after playing the prototypes)

- **2026-11-19 — Build prototype variant D.** David: "I LOVE the fork on the board" (C) and "I like the idea cues" (D). Variants A, B and E were not chosen.
- **2026-11-19 — The fork on the board, unchanged in feel from C.** Shared moves replay fast by themselves; the differing reply lands with an accented arrow and "Now · 4…d5", beside a faded, struck-through arrow and label for the earlier reply. Compared against the most similar line already played this session (longest shared prefix), not merely the previous one. The first line has no fork.
- **2026-11-19 — Idea cues.** Before each of your moves that is New, a cue of 2–6 words naming the aim and, where natural, the piece, never the move or its destination square. None on Learning or Known moves unless asked. The Hint is a ladder (idea, the piece, the move); Show move goes; Skip stays.
- **2026-11-19 — Real line names.** The deepest real opening name on the path from the trees' own data, shortened, the family small beside it, plus the defining reply when lines share a name. Never invented. Not the external Lichess list (measured: 3 more distinct names over 801 lines, and it mislabels transpositions).
- **2026-11-19 — Side panels at desktop width; header and dots only at 390.** Left "This line", right the goal ring and the session's lines by name. Cut: due counts, full notes in the list, cards and borders, the move strip under the board at desktop width.
- **2026-11-19 — Minimal text everywhere.** David's firm preference.
- **2026-11-19 — Out of scope:** teach-first (variant E), the session rail as a list of replayable lines, hand-off cards.

## Decided by the coordinator (2026-11-19; two-way doors, David may overturn)

- **One review per move per session; the rest replays** (ADR 0011). Rejected: playing shared moves by hand in every line (the repetition David disliked); replaying them with a review credited (a review you did not perform).
- **A cue shown by itself on a New move does not affect clean; asking for the idea on a Learning or Known move is a slip.** Rejected: asking is free (Known moves would stay Known on recognition alone).
- **The session is planned up front**, re-planned on a slip and on "Learn 10 more".
- **Cues are data**, one per position of yours, written by agents from the notes and machine-checked, with a coverage test and a `cues-todo` script; a missing cue falls back to the piece rung.
- **Both sides.** Arrows, labels and the replay from Black's view.
- **Punish mode, "Practise this line", "Play on" keep working; reduced motion turns the replay into a jump with the labels shown.**

## Decided while writing the spec (agent, 2026-11-19; two-way doors, each with the alternative rejected)

- **"Settled" is by position and by your latest review this session: clean settles a move, a slip unsettles it.** A slipped move is therefore played by hand the next time it comes up, in whichever line. Rejected: "once played, always replayed" (a slip would be hidden until the line's retry, and the retry is the only re-test); "only the returning line re-tests it" (a special case on top of the rule).
- **A settled move plays itself wherever it comes up, also after the fork** (a transposition, or the moves of a half-skipped line). Rejected: playing it by hand without recording (two rules; a wrong attempt there would be either ignored or undo a clean review made minutes before). 123 of the 949 positions are reached by more than one move order, so this is not a corner.
- **The fork is by moves, against lines completed this session; ties go to the most recently completed; a skipped line is not compared against; the same line (a retry) has no fork and is tagged "again".** Rejected: similarity by positions (a line could then fork twice against the same line).
- **A retry with nothing left for you to play is dropped.** This is the one place the result differs from "a slipped line returns after two others": it happens only when the slipped moves were replayed clean in a line between. Rejected: bringing it back as a line that plays entirely by itself.
  - *As built (ticket 03; two-way doors):*
    - **Any entry with nothing left for you to play is dropped when its turn comes, not only a retry** (`nextPlanned`). After "Review anyway" the picks by weight can plan a line twice; the second would play entirely by itself. Rejected: the retry alone (a line reading "0 of 0 clean").
    - **The replay ends after your last settled move of the leading run** (`replayEnd`); the opponent's reply after it comes at the normal 550 ms. So as Black on the first line 1.e4 is not a replay. Ticket 04 puts the fork's pause before that reply.
    - **With reduced motion the jump happens only when the line opens with a replay**; a first line as Black still gets 1.e4 after 550 ms. The board then shows no piece animation in Practice.
    - **Space, Enter and → are left alone while a button or link has focus** (the key keeps its own meaning there).
    - **While moves play themselves the status reads "Replaying…"**, until the panels ticket cuts the status.
    - **Punish drills pass no settled moves to the ply rule**: a punish reviewed clean is played by hand again when it returns.
- **A plan holds at most 8 lines (`PLAN_LINES`), retries extra; then "Session done" and, if more is due, "Keep going".** Rejected: planning everything due (a week away gives 30 dots and no finish); no plan bound with dots truncated (the list would not match the session). See owner's call 3.
- **The planner is a fold of `pickLine`, which stays the one step rule and learns to ignore settled moves.** Rejected: a second ranking inside the planner (two places for the order of preference).
  - *As built (ticket 02; two-way doors):*
    - **The end of a plan is derived, not stored.** `planEnd(session, tree, progress, now)` runs the step rule on the session and record as rendered ('more', 'cap' or 'caught-up'; null while a line is in hand or to come). Only whether a line is found matters, so it takes no `rng`. Rejected: deciding it in the handler that completes the last line, which runs before that line's last review reaches the record and `settled`, so the move just played would still count as due or New.
    - **"Keep going", "Learn 10 more" and "Review anyway" each replace the plan** (the dots start again); the session's counters, `settled` and allowance carry over. Rejected: appending to the old plan (the dots would grow without bound).
    - **"Session done · {n} of {m} clean" counts each line played once, by its latest state**; skipped lines are left out, and a plan in which every line was skipped reads "Session done".
    - **Skipping the plan's last line ends the plan**; the skipped lines are still to learn, so the action is "Keep going".
    - **`retryOf` is the index of the entry the retry repeats.**
    - **The last line's moves stay in the panel under "Session done"**, with Review this line and Play on beside the one action.
    - **After "Review anyway", every new plan starts with nothing settled** ("Keep going" included), and its eight weighted picks may name a line twice, as picks by weight always could; "{n} of {m} clean" counts such a line once.
    - **The panel is not remounted when the stop arrives with the plan's last move** (the board stays for that move); it is for every other stop.
    - **Dropping a retry that has nothing left to play is ticket 03's** (it needs the ply rule: until then every move is played by hand, so a retry always has moves for you).
- **Line names: title = the last segment left after dropping what the root's name and the opening's name already say; context = the segment before; replies chosen deepest divergence first among lines with the same title, until unique.** Measured: all 801 lines unique; 82 need no reply, 477 one, 240 two, 2 three; longest 40 characters. Rejected: the prototype's single reply (221 of 801 lines would still share a name); the full remaining name as title (up to 59 characters); uniqueness only within the session's lines (a line's name would change from day to day).
  - *As built (ticket 01):* "the same move at that ply" is compared by SAN, the label you read (5.Bb5+ and 5.Bb5 are two replies); that gives the measured 82 / 477 / 240 / 2. The longest name is 42 characters, not 40 ("Accelerated London System · 4.Nf3 · 5.Bxd6", Queen's Pawn Game: 4.Nf3 and 5.Bxd6 are each shared, so it needs both); the data test allows 42.
- **Cues live in a `cues` table inside each opening's notes file.** Rejected: a separate `<id>.cues.json` (12 more files, 12 shims, 12 loader cases, a fourth lazy request, and the "available" rule growing a fourth file) for about 3 KB an opening. The notes test's shape check is relaxed to allow the key.
- **A cue is a plain string, the piece an optional "Piece:" prefix.** The piece is checkable from the move, so no structured field is needed. Rejected: `{ piece, text }` objects (the prototype's shape).
- **The checker verifies a closed vocabulary** (squares named, attack words with pieces, check, capture words) and lists the rest as "unchecked". Rejected: free-text cues with no attack check; an LLM judge in CI.
  - *As built (ticket 06):* the checker's "unchecked" is the list of words outside the vocabulary, so the reviewer sees which claim to skim. Rule 7 is applied as written, which rules out two idioms: "take the centre" (the spec's own shape example; no capture) is written "claim the centre", and "block the check" (the move gives none) is written "block …". Rejected: exempting idioms word by word (the vocabulary would stop being closed). The leading piece counts toward the 2–6 words and the 40 characters. The data test also refuses a cue used more than three times in an opening.
  - *As built (ticket 06):* the ladder counts the rungs asked for, not the presses, so a wrong attempt after "Hint idea" shows nothing more by itself, and a press after a wrong attempt gives the piece. The cue shown after a wrong attempt carries no "New" tag.
- **A castling cue may not say "castle".** It would name the move. Rejected: allowing it as "the aim".
- **The fork arrows and labels are the app's own overlay, not react-chessboard's `arrows`.** Tokens for colours, orientation handled in one place, testable elements. Rejected: literal colours in a component (breaks the tokens rule).
  - *As built (ticket 04; two-way doors):*
    - **The session keeps the lines it completed (`played`, leaf ids, oldest first), across plans.** "Keep going" replaces the plan, so the plan alone would forget them and the first line after it would have a replay but no fork. Rejected: reading the completed lines off the plan.
    - **The earlier reply shows whenever the fork reply is about to be played**, also when the replay stopped earlier and the reply comes at the normal 550 ms (it then shows for that long). The 1000 ms pause applies only when every ply so far played itself.
    - **Space, Enter, → and a click also skip the fork's pause.**
    - **The arrows and labels go when the line ends**, and stay through a wrong attempt.
    - **Label placement:** "Now · …" is centred on the top edge of its square (inside the square on the top row); the earlier label sits low on its square. On the a- and h-files a label is aligned to the board's edge instead of clamped by measuring. Arrows are straight, knight moves included, as in the prototype.
    - **Reduced motion** removes the label's and arrow's entrance, nothing else.
    - **Review (ticket 04):** the overlay is stacked over a sliding piece; the earlier label moves up its square when it is right above the new reply's square, so the two labels do not overlap.
- **Replay timings from the prototype:** 500 ms, then 260 ms a ply (180 ms animation), 1000 ms before the fork reply; skip with Space, Enter, → or a click on the board.
- **The slip card goes; a slip shows the struck move, "not quite", the cue, and the consequence line, and the "also playable" sentence stops naming the taught move.** The prototype David approved showed only "d3 not quite". The old card was headed by the taught move, which gave the answer away before the ladder could. Amends gamification "Slips teach" (stories 1 and 4). See owner's call 2.
- **End of a line: "{n} of {m} clean" on the board, m = your moves played by hand; auto-advance stays at 2.2 s; Enter is Next; no "Again" button.** Rejected: the prototype's 2.8 s and its Again (R) button (not asked for; a slipped line returns by itself).
- **The cut status text stays as a visually hidden live region.** Rejected: removing it (screen readers would lose the turn and the result).
- **Punish mode gets the shell (name, ladder, panels showing what is done and now) but no plan, replay, fork or cues.** Rejected: planning punishes ahead (a second planner for a one-move drill).
- **Lines / Punish sits at the top of the session panel; in the header row at phone width.**
  - *As built (ticket 08; two-way doors):*
    - **The side panels are rendered from 1100 px wide, not from 761.** Between 761 and 1099 a board of any use leaves each panel under 150 px. From 1100 the board gives way so each panel keeps at least 180 px. The phone rules (the header wraps, the cue wraps under its piece, smaller fork labels) stay at 760. Below 1100 the toggle is in the header row and the line so far shows under the board when no cue does. Rejected: the prototype's 1180 (the panels fit sooner); CSS `display: none` (the spec says not rendered, and two toggles would share a test id).
    - **The live region keeps the status titles as they were** ("Your move", "Black replies…", "Replaying…", "Not quite", "Line complete!", "Punished!", "Session done · …", "All caught up") and adds the result at the end of a line ("Line complete! 4 of 4 clean"). The explanatory sub-lines are gone for everyone. "Line 2" / "Punish 2" stays as visually hidden text beside the header's heading. After a plan's last line the region reads "Session done · 3 of 4 clean. This line: 4 of 4 clean".
    - **A stop shows one line at the foot's left, beside its one action:** "All caught up", "That’s 10 new punishes this session", or "No mistakes to punish here yet". After a plan ("Session done · …" on the board) only "All caught up" shows there; Keep going and Learn 10 more need no line.
    - **The chip is in the danger tone with a "!" when a line had a slip**, as in the prototype; "Session done · …" is always in the success tone.
    - **This line shows a cue's text without its piece** (the move beside it names the piece), as in the prototype. The cue under the board keeps the piece, bold.
    - **Button labels are shortened:** Skip (was Skip line), Review (was Review this line), Next with ↵. Enter is Next unless a button or link has focus, like the replay's keys.
    - **Punish's list:** the session's `plan` holds the punishes done and the one in hand (`startPunish`, `completePunish`, `skipPunish`); one that comes back after a slip is one more dot (dashed, "again" in the header), not one more row; one picked again after a skip or a clean go is not marked. The dots show the latest 12 (the list is not bounded like a plan of lines; the session panel lists them all). The retry queue is unchanged.
    - **The bot game keeps the older board-and-340px-panel layout** and the `.practice-*` classes it uses (out of scope); Practice's shell has its own (`.practice-shell`, `app-body--drill`).
    - **Left in place:** the session's `done` and `clean` counters. Nothing shows them now ("Session done" counts from the plan), but `finishLine` and the unit tests still keep them; removing them is a refactor of its own.

## Owner's calls (not decided here; the spec builds the recommendation)

1. **The daily goal gets harder.** With one review per move per session, a line is worth about half the reviews it was. Recommendation: leave 10/20/30/50 alone, use it for a week, then decide.
2. **The note no longer shows on a slip.** Recommendation: accept (cue plus consequence on the slip; the note after the line via Review). The alternative is the note behind a "Why" link on the slip, which gives the move away.
3. **A session ends after 8 lines with "Keep going" when more is due.** Recommendation: accept; the number is one constant.
