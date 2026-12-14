# The line's result sits in the foot, in one of three tones

Status: accepted (David, 2026-12-13: "yes go. do all of them", on the UI/UX plan's item 1.3, an owner call). Amends `.scratch/practice-fork/decisions.md` ("End of a line: '{n} of {m} clean' on the board") and its ticket 08 As built ("The chip is in the danger tone with a '!' when a line had a slip; 'Session done · …' is always in the success tone"). Spec: `.scratch/ui-ux/spec.md` (stories 3–5); decisions: `.scratch/ui-ux/decisions.md` #2 and #3; ticket: `.scratch/ui-ux/issues/02-practice-result-and-foot.md`.

At a line's end a chip sat on the board's top edge ("7 of 8 clean"): it covered the back rank (in the Fried Liver, the queen on d8), and one slip in eight turned it red with a "!", an alarm for a line that went well. After a bot game it read "0 of 0 clean" in the success tone, because the panel came back with no memory of the moves played by hand.

Decided:

- **The result is the foot's left slot**, beside Review · Play on · Next (or a stop's one action): "7 of 8 clean", m being your moves played by hand on the line. After the plan's last line: "Session done · 3 of 4 clean", then the stop's line when there is one ("Session done · 3 of 4 clean · All caught up in Two Knights Defense"); "Session done" when no line was counted. A stop with no line just played keeps its one line ("All caught up"). Nothing is drawn over the board but the fork's arrows and labels.
- **What the slot shows, in order:** an open note (Why, or a move clicked in This line), else the wrong-move line or the cue while a move is asked, else the result, else (below 1100 px) the line so far. The result takes the line strip's place and gives way to an open note.
- **One tone rule** (`resultTone` in `src/practice/result.ts`), for a line's moves and a session's lines alike: all clean → success, with a small check; some → neutral (`--text`, no "!"); none → danger.
- **A line with no move played by hand** (every move played itself) reads "Line complete", neutral, with no count; the live region says "Line complete!" and never "0 of 0 clean".
- **The result survives a bot game.** `CompletedLine` carries what the line showed: the moves played by hand (`{ ply, clean }[]`), where its replay ended and its fork (`LineSoFar`), handed up with each drill update; Practice mounted again on the completed line starts from them, so Leave game shows the same result, cues, slip marks, muted and accented replies, and Why. Practice is not kept mounted under the game (its 2.2 s next-line timer and Enter would still run).
- **The fork's labels stay on the board**, where practice-fork put them.

## Considered Options

- **Keep the chip, move it off the back rank** (below the board's top edge, or at its foot): still a box over the board, and the foot already had the free slot at a line's end.
- **Neutral tone for every result**: a clean line earns its success tone, and a line with no clean move should read differently from one slip.
- **Keep Practice mounted (hidden) under the bot game**: its timers and key handler would advance the session while the game is on screen.

## Consequences

- e2e reads the result at `practice-outcome` (`data-tone`); `practice-result` stays the live region's span.
- Below 1100 px the line strip no longer shows at a line's end (This line's moves are in the strip until then).
- The landing's Practice demo keeps its own chip (`.success-chip`), a picture of the board, not Practice.

## Addendum (ui-ux 29, 2026-12-14): the slot as built by the later tickets

Two later tickets put more in the same slot and one beside it, without changing the rule above. The order is now: an open note, else the wrong-move line or the cue, else "Punish it" (ui-ux 16: at 1100 px and wider, a punish before its first try), else the line's result, else the stop's line, else below 1100 px the line so far. A field opened by "/" (ui-ux 24) sits beside whatever the slot shows. At a Lines stop with nothing left due here, the stop's one action can be the link "Next: {opening} · N due" (ui-ux 23); the result's text and tones are unchanged.
