# 05: The note writer and verifier

**What to build:** `npm run write-notes -- <id>` drafts missing notes (taught and punish moves) from the facts pack, verifies every checkable claim with chess.js, and writes a review file. See the spec: "Notes".

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] **Verifier** (`server/validate/note.ts`, pure, unit-tested): attacks/defends a square, develops, castles, wins/loses material, pins, forks, "opens the file/diagonal" (checkable: the line is empty after the move), illegal moves, numbers, length ≤ 240.
- [ ] **Script:** `scripts/write-notes.ts` runs `notes-todo`'s list through the facts pack and the provider, runs the verifier, and writes `src/data/<id>.notes.review.md` (move, line, facts summary, draft, verifier result); never edits `notes.json`.
- [ ] **Golden set:** `evals/notes/cases.json` (50 moves with human notes as references) and the rubric (faithful to the human note's reason, clarity, level fit).
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`; a dry run on one opening with the fake provider.
