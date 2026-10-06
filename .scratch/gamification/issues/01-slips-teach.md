# 01: Slips teach

**What to build:** A wrong attempt in Practice shows the taught move's note and, when the evals allow, one line about what the wrong move costs. See the spec: "Slips teach".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] **Pure wording module** (`src/practice/consequence.ts`): given the eval after the taught move and the eval after the wrong move (White's view) and your side, return one of: costs about a pawn (≥ 1.0 worse), gives up some of your edge (0.3–1.0), also playable (< 0.3, with the "the tree teaches {san} because it's what works at your level" sentence), allows a forced mate, misses a forced mate, or null when either eval is missing. Unit tests for each band and both sides.
- [ ] **PracticePanel:** on a wrong attempt the sub-line becomes a card with the note for the expected move (from the opening's notes table) and the consequence line when present. The card stays until the right move is played; a hint or Show move replaces it as today. Reduced motion: no animation.
- [ ] **Eval lookup:** the position key after the wrong move, from the opening's evals table; absent → note alone.
- [ ] **E2E:** a seeded wrong move shows the note text from the notes JSON; a wrong move with an eval in the data shows a consequence line; the card disappears after the right move.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
