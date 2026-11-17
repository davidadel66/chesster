# 06: Notes for the one tree

Status: ready-for-agent

Blocked by: 05

Size: M (parallel: one agent per opening or group of openings, one commit each)

## Spec

`.scratch/one-tree/spec.md` ("Data (ticket 05) and notes (ticket 06)"); decisions.md.

## What to build

Every move the trees show has its note and no note is left over. Per opening: run `npm run notes-todo -- <id>`; first fill missing keys from `e698835`'s notes files (`git show e698835:src/data/<id>.notes.json`, the same opening's first, then another opening's only after reading the note fits); write the rest from the JSONL in the house style (one sentence, the existing give-away rules; read 20 existing notes first); prune keys no longer showable. Review with `npm run notes-todo -- --all`. Mistake and punish notes stay optional.

## Acceptance criteria

- [ ] `npm run notes-todo` reports `0/n notes missing` for every opening.
- [ ] `src/data/opening-notes.test.ts` passes (coverage, order, no extra keys); full check green.
- [ ] Ticket comment: per opening, notes harvested / written / pruned.

## Files likely touched

`src/data/<id>.notes.json` (twelve).

## Tests

The notes data test.
