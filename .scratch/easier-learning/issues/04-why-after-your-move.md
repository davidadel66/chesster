# 04: Why, after your move

Status: ready-for-agent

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

- [ ] Vitest: the shared note lookup (a move with a note, without one, a punish).
- [ ] Playwright (fresh record, Italian): after 1.e4 played by hand, "Why" is in the foot; pressing it shows 1.e4's note; the reply waits while it is open; Escape closes it and the reply comes.
- [ ] Playwright: at the end of a line, pressing Why holds the next line past `NEXT_LINE_MS`; closing lets Next work.
- [ ] Playwright (1440 wide): clicking an earlier move in This line shows its note; the reply you are to answer is not clickable.
- [ ] Pressing Why never changes the line's "n of m clean".
- [ ] `npm run lint && npm test && npm run build`, and the Practice e2e specs, green.

## Files likely touched

`src/components/lineView.ts` (+ test), `src/components/PracticePanel.tsx`, `src/components/PracticeFoot.tsx`, `src/components/LinePanel.tsx`, `src/App.css` (tokens only), `e2e/app.spec.ts` or a new `e2e/practice-why.spec.ts`, `CLAUDE.md`.
