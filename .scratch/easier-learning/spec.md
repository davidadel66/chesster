# Easier learning: show the new move, start on the main line, accept good moves, say why

Status: done (merged into master at 13d9cc2)

Source: the learning-UX review of 2026-12-12 (12 agents: a first-run walk in a real browser, code audits, outside research; every proposal checked against the code by an adversarial verifier). Full report, screenshots and simulations: `/private/tmp/claude-501/s/352680249200/scratchpad/learning-ux/report.md` and that folder (outside the repo; read it for evidence, never copy it in). Decisions: `decisions.md` beside this file.

## Problem Statement

David: "it still feels a bit hard to learn chess still through the web app … I want to learn the right openings."

The review found that the taught moves are right (2 of 1,084 lose half a pawn or more at depth 20) but the way Practice teaches them makes learning hard:

1. **Practice tests a New move before ever showing it.** The only help is a 2–6 word idea cue ("Pawn: claim the centre" fits 1.d4 as well as 1.e4). A miss says "not quite". Seeing the move takes two more Hint presses (idea is free, then piece, then move), and then the app plays it by itself after 700 ms (`SHOW_MOVE_MS`) and records a slip. The landing promises "Miss a move and you'll see the right one" (`src/landing/StoryBelowFold.tsx:80-81`), which isn't true today.
2. **The first line is often a sideline.** `pickLine`'s New tier takes the line with the most New moves that fit the allowance; how often a line is played only breaks ties (`src/practice/session.ts:94-95, 148-150`). A fresh Italian opens on "Polerio Defense · Bogoljubow Variation · 8…Bb7" (2.2% of games); the Italian, London, Caro-Kann and Dutch all start off their main line.
3. **Sound moves are marked wrong and wrong moves aren't explained.** `consequence()` needs evals of both positions, and the evals cover tree positions only, so 18 of 29,759 legal wrong moves get a cost line (none in the Italian, Scotch, London, Caro-Kann or Scandinavian). In at least 712 of 1,084 taught positions another move is within 20 cp of the taught one, and playing it is a slip that resets Known.
4. **The why never shows in Practice.** Every move has a note (949 of yours, 1,011 replies, 882 mistake/punish notes), but Practice reads only the cues; the only route to a note is Review, in the 2.2 s before the next line starts.

## Solution

1. **A miss on a New move shows the move, and you play it yourself.** On a New move the ladder is the idea cue (free, as now), then the move: the first wrong try or the first Hint press rings the move's from- and to-squares, and nothing plays by itself; you play it by hand. It is still a slip, so the move stays Learning and due, and the slipped line still comes back after two others in the session (the recall from memory). Learning and Known moves keep idea, piece, move, but each further wrong try climbs a rung by itself.
2. **Each chapter starts on its main line.** New lines that fit the allowance are ranked by how often their New moves are played, compared in move order: the more played reply wins at the first difference. Then most New moves, then chance.
3. **Every legal move at a position where Practice asks for yours has a cost**, from a build step on the engine. A move within 20 cp of the taught one (ADR 0009's margin) is *also good*: "{san} is also good · this line plays another", in a neutral tone. On a New move it is no slip: the move is shown and you play it, and the review is clean. On a Learning or Known move it is a slip, said in the neutral tone. Every other move says what it costs with the existing texts. Nothing names the taught move.
4. **"Why", after your move.** A quiet one-word text button in the foot shows the note of the move you just played by hand in the foot's left slot. It is free. While it is open the next reply and the next line wait. At desktop width a click on a played move in This line shows its note too, except a reply you haven't answered yet.

## User Stories

1. As a learner on a New move, when my first try is wrong, I see the right move ringed on the board at once and play it myself, so the error is corrected while I still remember it.
2. As a learner on a New move, when I ask for a hint, the cue is already there, so the one press shows the move.
3. As a learner on a Learning or Known move, I still recall it from the idea first, but I can't get stuck guessing: each further wrong try gives me the next rung.
4. As a learner starting an opening or a chapter, my first line is the main line, so every later line is one changed reply off a line I know.
5. As a learner who plays a sound move that this tree doesn't teach, I am told it's also good and shown the line's move, instead of being told "not quite".
6. As a learner who plays a bad move, I learn what it costs ("costs about 2 pawns", "allows a forced mate"), in every opening.
7. As a learner, after I play a move, I can ask why in one press and read the reason before the game goes on.
8. As a learner reviewing a line, I can click any move I've already met in This line and read its note.

## Acceptance Criteria

- A fresh record's first Italian line is the Two Knights main line (the most played reply at every branch); every opening's first plan opens on its first chapter's main line (a data test over all 12 trees).
- On a New move with a cue: the cue shows by itself; one wrong try, or one Hint press, rings both squares of the move; nothing plays by itself; playing it records a slip; the button then offers nothing more.
- On a New move without a cue: one wrong try or one Hint press shows the move the same way.
- On a Learning or Known move: the ladder is idea, piece, move; the second wrong try shows the piece and the third the move (no press needed); the move rung still plays itself after `SHOW_MOVE_MS`.
- Every position where Practice asks for your move or a punish, in all 12 openings, has a cost for every legal move other than the taught one (data test).
- A move within 20 cp of the taught one reads "{san} is also good · this line plays another", neutral, not struck through, no red flash; on a New move it shows the move and the review is clean; on a Learning or Known move it is a slip.
- A worse move shows its cost with the existing texts in every opening; no text names the taught move.
- After any move played by hand that has a note, "Why" shows in the foot; pressing it shows the note, costs nothing, and holds the reply and the next line while open; a second press, Escape or your next move closes it.
- At desktop width, clicking a played move in This line shows its note; the reply you are to answer is not clickable.
- `npm run lint && npm test && npm run build && npm run e2e` green.

## Implementation Decisions

- **The ladder** stays pure in `src/practice/hint.ts`. `HintMove` gains what it needs (the wrong tries at the move, from `DrillState.wrongAttempts`, and whether a tried move was also good). New moves: rungs idea (when there is a cue), move; the first wrong try or the first press reaches the move. Learning and Known: idea, piece, move; the rungs shown are at least the wrong tries at the move (so the second wrong try shows the piece). `cleanReview` stays the one clean rule and learns the also-good case.
- **No auto-play on a New move**: `PracticePanel`'s move-rung timer runs only when the move was not New before this review. The landing's promise becomes true; its sentence is checked against the new behaviour.
- **The main line first** is a change to `pickLine`'s New tier only (`src/practice/session.ts`); `Line` (`src/practice/lines.ts`) carries each key's node share (trunk keys 1). The due tier, the 'fewest' fallback and the planner fold are unchanged. ADR 0012 gets an addendum.
- **The cost data** is built by a script on the Stockfish pool and committed beside each opening's evals; the app never runs an engine for it. Equal is decided at `ENGINE_DEPTH` against the taught move's eval at the same depth; a clearly worse move may be screened at a lower depth (named in the file). The table is compact (keyed by your position, then the tried move), because the evals files load per opening and are ~20 KB today. `consequence()` reads it when the eval pair is missing and gains the `equal` kind.
- **Why** reads notes through one pure helper shared with Explore (`noteFor`, now in `src/components/lineView.ts`). It is a text button beside Hint and Skip; the note replaces the foot's left slot while open; no new panel, no description text (minimal text, calm screen).
- **Docs**: each ticket corrects the sentences of `CLAUDE.md` and `CONTEXT.md` it makes false (the hint ladder, the 700 ms move rung, the step rule, what a slip is, the data commands) and the landing copy it makes false.

## Testing Decisions

Seams (pre-agreed; test here and nowhere else):

- **Vitest, pure modules:** `ladder` / `press` / `cleanReview` (`src/practice/hint.test.ts`); `pickLine` and `planLines` (`src/practice/session.test.ts`, `plan.test.ts`; update the pins the new order changes); `consequence` (`src/practice/consequence.test.ts`); the cost table's reader; a data test that every opening's first plan opens on its first chapter's main line and that every asked position has a full cost table (`src/data/`).
- **Playwright, behaviour** (`e2e/*.spec.ts`, Chromium): a wrong try on a New move rings the move and nothing plays by itself; the Learning ladder climbs on wrong tries; an also-good move on a New move is no slip; a worse move shows its cost; Why shows the note and holds the next line; a click in This line shows a note. Update the e2e lines the new first line changes (`e2e/app.spec.ts`, the seed-42 line).
- Scripts: the builder's pure parts (bucketing, the table's shape) get Vitest tests; the engine run itself is not tested.

## Out of Scope

The review's other twelve items (Start learning opening Practice, the first-session ending, Punish notes, the next opening's due moves, a game from move 1, real games feeding Practice, a repertoire picker, the chapter map, plan lines, the two false notes, White answers to other first moves, Explore on a phone). A show-first prototype (the move shown before the first try) waits until David has played this build. "Engine also likes {move}" in Explore. Re-running `audit-moves`.

## Tickets

Order: 01, 02, 04 and 05 all change `PracticePanel.tsx` and `e2e/app.spec.ts`, so they are built one after another on the integration branch. 03 is data and scripts only and runs beside them on its own branch.

| # | Ticket | Blocked by | Size |
|---|---|---|---|
| 01 | [The main line first](issues/01-main-line-first.md) | — | S |
| 02 | [A miss on a New move shows the move](issues/02-a-miss-shows-the-new-move.md) | 01 (shared files) | M |
| 03 | [A cost for every move](issues/03-a-cost-for-every-move.md) | — | M |
| 04 | [Why, after your move](issues/04-why-after-your-move.md) | 02 | M |
| 05 | [Also good, and what a move costs, in Practice](issues/05-also-good-in-practice.md) | 03, 04 | M |

## Comments

- 2026-12-13: merged into master at 13d9cc2 (merge of `feat/easier-learning`, at David's request); closed.
