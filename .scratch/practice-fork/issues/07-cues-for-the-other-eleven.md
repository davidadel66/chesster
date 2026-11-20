# 07: Cues for the other eleven openings

Status: ready-for-agent

Blocked by: 06 (the format, the checker, `cues-todo`)

Size: L (eleven independent parts; run them in parallel, one agent per opening)

## Spec

`.scratch/practice-fork/spec.md` ("7. Cues are data": the pipeline); decisions.md.

## What to build

Every position of yours in every opening has a checked idea cue: 892 more, making 949. Per opening (your moves today: Ruy Lopez 58, Scotch 50, London 40, Queen's Gambit 48, King's Pawn Game 112, Sicilian 114, French 92, Caro-Kann 96, Scandinavian 104, Queen's Pawn Game 96, Dutch 82):

1. `npm run cues-todo -- <id>` lists the moves and their notes.
2. Write each cue from the move's note and position: the aim, the piece where natural, 2–6 words, never the move or its square. For Black openings the cue is Black's aim.
3. Run the cue data test until the opening has no violation.
4. A second read of `npm run cues-todo -- <id> -- --all` against the positions, for sense, with special care for the rows flagged "unchecked".
5. Commit that opening's notes file alone (one commit per opening), so the eleven parts never touch the same file.

When all eleven are in, the data test stops skipping openings without a `cues` table: every available opening must have one.

## Acceptance criteria

- [ ] `npm run cues-todo` prints `# <id>: 0/<m> cues missing` for all 12 openings; the totals add up to 949.
- [ ] The cue data test passes with no opening skipped, and fails if any available opening lacks the table.
- [ ] The same cue text is used at most three times within one opening unless the positions share the aim (the `--all` table lists repeats; the second reader signs each off in `## Comments`).
- [ ] `## Comments` records, per opening: cues written, violations fixed, "unchecked" rows read, and who read the table.
- [ ] Playwright: on the Sicilian as Black with a fresh record, the cue for your first move shows before any click.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/data/<id>.notes.json` for the eleven openings, `src/data/opening-cues.test.ts` (the last step), `e2e/app.spec.ts` (the London "no cues" test from ticket 06 moves to a fixture or goes).

## Tests

The data test is the gate; one Playwright check on a Black opening.
