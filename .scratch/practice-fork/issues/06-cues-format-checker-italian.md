# 06: Cues: the format, the checker, the Italian's 57

Status: ready-for-human (built on `pf/06-cues`, merged into `feat/practice-fork` at 0d4caaf beside ticket 02's session plan; left for a human: the feature branch's merge into master. See As built and Comments)

Blocked by: 05 (the ladder the cue becomes the first rung of)

Size: L

## Spec

`.scratch/practice-fork/spec.md` ("7. Cues are data", "6. Hint ladder and the clean rule"); decisions.md (where cues live, their shape, the checker's vocabulary); prototype cues for 14 Italian moves in `src/proto/practice/cues.ts` on `prototype/practice` (read only; rewrite them in the new shape and check them).

## What to build

Idea cues, end to end, for the Italian Game. Before each of your moves that is New, its cue shows by itself, tagged "New" ("Knight: hit f7 again"), and costs nothing. On a Learning or Known move the button reads "Hint idea" and pressing it shows the cue and makes the review a slip. After a wrong attempt the cue shows too.

- Data: a `cues` table beside `notes` in the opening's notes file, keyed by move key; a cue is a string of 2–6 words, optionally starting "Piece:". The note-table type gains optional `cues`; the notes test allows the key.
- A pure checker with the spec's seven rules (a known key with a note; length; the piece; no SAN, destination square or "castl…"; named squares attacked; attack words; check and capture words), returning violations and an "unchecked claim" flag.
- A cue data test beside the notes test: an opening that has a `cues` table must have a valid cue for every one of your moves. Openings without the table are skipped until ticket 07.
- `npm run cues-todo [-- <id>] [-- --all]`: JSONL of your moves missing a cue with their notes, then `# <id>: n/m cues missing`; `--all` prints the review table (move, cue, note, check result, unchecked flag).
- The Italian's 57 cues, written from its notes, passing the checker, then read once more against the table for sense.
- A move without a cue keeps the two-rung ladder.

## Acceptance criteria

- [x] Vitest (checker): one failing fixture per rule (seven), and passing fixtures including a defended own piece, a discovered attack, a castling cue, and "sacrifice, fork queen and rook" on 6.Nxf7.
- [x] Data test: `italian` has 57 cues, one per move of yours, none violating; a notes file with a `cues` key but one missing cue fails with a message naming the move.
- [x] `npm run cues-todo -- italian` prints `# italian: 0/57 cues missing`; with no id it lists the other eleven as missing all of theirs; `--all` prints the table.
- [x] Playwright (fresh record, Italian): the cue for 1.e4 is visible before any click, tagged New, and the button reads "Hint piece"; playing it first try is a clean review.
- [x] Playwright (a record where the move is Learning): no cue visible, the button reads "Hint idea"; pressing shows the cue; the review is then a slip; further presses go piece, move.
- [x] Playwright (an opening without cues, e.g. the London until ticket 07): the button reads "Hint piece" on a New move and nothing shows by itself.
- [x] No cue contains its move's SAN or destination square (asserted by the data test).
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/tree/types.ts` (the note table), `src/practice/cueCheck.ts` (+ test), `src/data/opening-cues.test.ts` (new), `src/data/opening-notes.test.ts` (the shape check), `src/data/italian.notes.json`, `scripts/cues-todo.ts`, `package.json`, `src/practice/hint.ts`, `src/components/PracticePanel.tsx`, `src/App.css`, `e2e/app.spec.ts`, `CLAUDE.md` (the command).

## Tests

Vitest for the checker and the data; Playwright for the cue on New, on Learning, and missing.

## As built

- `checkCue(cue, { fenBefore, uci })` returns `{ violations, unchecked }`, `unchecked` being the words outside the vocabulary (the flag is "non-empty"); `checkCues(tree, table)` adds rule 1, the missing cues and the orphans; `cueProblems(report)` is what the data test prints.
- Rule 7 is applied as written, so two phrases from the spec's own examples fail it and were reworded: "take the centre" (no capture on 1.e4) is "claim the centre", and "block the check" (the move gives none) is "block …".
- The cue also counts the leading piece toward its 2–6 words and 40 characters.
- The ladder takes the number of rungs asked for (`press(ladder)`), not a press count, so a wrong attempt after "Hint idea" does not reveal the piece by itself. `HintMove` gained `wrong`.
- The data test's `CUED` list names the openings whose cues are written (`italian`); an opening with a `cues` table that is not listed fails, as does a listed one without the table. Ticket 07 adds ids to it.
- The cue sits in the panel's status block for now (ticket 08 moves it to the foot under the board).
- The panel shows the piece bold without its colon ("**Knight** hit f7 again"), as the approved prototype did; the colon is the data's separator.

## Comments

Merged and reviewed on `feat/practice-fork` (2026-11-20). The building agent was stopped before its last e2e run finished, so the checks and the review were done after the merge with ticket 02.

- Review of the diff against spec §6–7: the checker's seven rules, the ladder (`ladder`, `press`, `cleanReview`), the panel's wiring (`isNew` from the record, cues for lines only, the cue inside the slip without the New tag), `cues-todo` (JSONL fields, trailer, `--all` table) and the data test read as specified; nothing to fix in the code.
- The 57 cues were read once more against the `--all` table: every check "ok", no give-away, no cue repeated.
- One integration fix, in `e2e/app.spec.ts` ("practice wrong move"): the assertion that the panel never shows "e4" after a wrong 1.e3 met ticket 02's dots, whose line names carry the opponent's replies ("Traditional Line · 7…Nxe4"). It now looks at the status, its sub-line and the slip.
- Checks on the merged branch: lint, build, 2735 unit tests, `cues-todo -- italian` at 0/57; e2e 226 of 229 on the full run, the three others passing alone with `--retries=0` (two timing-sensitive, one the fix above).
