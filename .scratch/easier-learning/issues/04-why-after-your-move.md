# 04: Why, after your move

Status: done (merged into master at c4fa784)

Blocked by: 02 (the foot's left slot and the ladder it shares)

Size: M

## Spec

`.scratch/easier-learning/spec.md` (Solution 4, "Why"); `decisions.md` (the one-word button). The owner's preferences: minimal UI text, a calm Practice screen. Evidence: the review's §4.

## What to build

- Move the pure note lookup out of `src/components/lineView.ts` (`noteFor`, used by Explore) so Practice and Explore share it; no behaviour change in Explore.
- In Practice (Lines and Punish), after a move you played by hand that has a note, the foot's actions show a quiet text button, "Why", beside Hint and Skip (and beside Review / Play on / Next after a line). Pressing it shows that move's note in the foot's left slot, in place of what is there, until a second press, Escape, or your next move. It costs nothing (no slip, no review).
- While the note is open: a reply still to play waits (the `OPPONENT_MS` timer is held), and the next line waits (the `NEXT_LINE_MS` timer is held); closing it lets them go on. The replay and the fork pause are not affected.
- At desktop width (side panels shown), a click on a played move in This line (`LinePanel`) shows its note the same way. The opponent's reply you are about to answer is not clickable (its note can give your move away); every move before it is.
- No new text beyond the button and the note; no new panel.
- Docs: `CLAUDE.md`'s Practice description (the foot's buttons, This line).

## Acceptance criteria

- [x] Vitest: the shared note lookup (a move with a note, without one, a punish).
- [x] Playwright (fresh record, Italian): after 1.e4 played by hand, "Why" is in the foot; pressing it shows 1.e4's note; the reply waits while it is open; Escape closes it and the reply comes.
- [x] Playwright: at the end of a line, pressing Why holds the next line past `NEXT_LINE_MS`; closing lets Next work.
- [x] Playwright (1440 wide): clicking an earlier move in This line shows its note; the reply you are to answer is not clickable.
- [x] Pressing Why never changes the line's "n of m clean".
- [x] `npm run lint && npm test && npm run build`, and the Practice e2e specs, green.

## Files likely touched

`src/components/lineView.ts` (+ test), `src/components/PracticePanel.tsx`, `src/components/PracticeFoot.tsx`, `src/components/LinePanel.tsx`, `src/App.css` (tokens only), `e2e/app.spec.ts` or a new `e2e/practice-why.spec.ts`, `CLAUDE.md`.

## As built

- `noteFor(notes, line, i)` (`src/components/lineView.ts`, exported): the note of move `i` of a line, read from the position it is played in; undefined without a note or a move `i`. `lineView()` (Explore's note card) and `PracticePanel` both use it; Explore is unchanged.
- `PracticePanel`: one open note, by move (`noteAt`). "Why" (`practice-why`, `aria-expanded`) is the first of the foot's buttons once your last move by hand has a note, in Lines and Punish, during the line and after it (beside Review, Play on and Next, and a stop's action); it toggles that move's note. The note (`practice-note`, 14px) takes the foot's left slot. Escape, a second press, any try at your move or a Hint press closes it; so does the move rung's own play. While it is open the ply at the normal pace (the reply, or a settled move of yours after the replay) and the `NEXT_LINE_MS` timer wait; the replay and the fork pause don't; closed, they run their full time again. Next and Enter still work. No review, no slip.
- `LinePanel`: a cell whose move has a note is a button (`aria-expanded`; underlined on hover, in the accent while open) that toggles its note through the same state; the reply you are to answer (the last move, the opponent's, while the line runs; in Punish the mistake) stays text, as does a move without a note. Rendered only at desktop width, as before.
- CSS (tokens only): `.practice-note`, `button.line-move` and its states, Why's pressed colour.
- Tests: `lineView.test.ts` "noteFor" (a move with a note, without one, out of range, the Nd4 mistake and its punish). e2e (`e2e/app.spec.ts`): "practice Why" (clocked: Why after 1.e4, the note, the reply held past 4 × 550 ms, a second press and Escape close it, the reply then comes; the note replaces the New cue until the next move closes it; the line ends "m of m clean"; at the end Why holds the next line past 2.2 s and, closed, the next line comes), "practice This line notes" (1440: 1…e5 not a button while you are to answer it, 1.e4 opens and closes its note, 1…e5 opens once answered and holds the reply, every move a button at the end, a note holds the next line, Next goes on); the Punish leaf test gains Why (the punish's note) and the mistake shut until punished; the happy path's foot reads Why, Review, Play on, Next; the fits-one-screen test checks a note open. Both holds checked to fail when removed.
- Docs: CLAUDE.md (This line, the foot, a "Why" bullet, the end of a line). Seven build decisions in `decisions.md`.
- Deviation: none from the ticket.

## Comments

- 2026-12-13: merged into master at c4fa784 (merge of `feat/easier-learning`, at David's request); closed.
