# 05: Notes for every new position

Status: ready-for-agent

Blocked by: 04

Size: M (writing; count from ticket 04's `notes-todo` output)

## Spec

`.scratch/auto-level/spec.md` ("Phase 2: six levels", Notes); `docs/done/study-board.spec.md` (the note style).

## What to build

Every showable move in the six-level trees has its one-sentence note in `src/data/<id>.notes.json`, in the existing house style and give-away rules, written from `npm run notes-todo`'s JSONL; notes for moves no longer in any tree are removed. Notes are keyed by position and move, so existing notes stay. Mistake and punish notes stay optional. Demoable: step through a 1000–1200 line in Explore and every move has its note.

## Acceptance criteria

- [ ] `npm run notes-todo` prints `0/n notes missing` for every opening.
- [ ] The notes coverage test passes (no missing keys, no extra keys); full check green on `feat/six-levels` except anything ticket 06 owns.
- [ ] `npm run notes-todo -- --all` tables skimmed for give-aways; any fixed note listed in Comments.

## Files likely touched

`src/data/*.notes.json`.

## Tests

The existing notes data test.
