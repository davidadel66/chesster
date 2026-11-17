# 05: Data: every opening rebuilt as one pooled tree

Status: ready-for-agent

Blocked by: 02, 03 (the build can start once 02 lands; committing waits for 03)

Size: L in machine time (about 2–2.5 h, budget 4 h), M in agent work

## Spec

`.scratch/one-tree/spec.md` ("Data (ticket 05) and notes (ticket 06)"); decisions.md.

## What to build

Every opening's tree, evals and stats are the one pooled tree. Seed `scripts/.cache/evals-d20.json` with the evals of `e698835`'s twelve evals files (and the committed ones; positionKey → Evaluation), then `npm run build-tree`, `npm run build-evals`, `npm run notes-todo`, `npm run build-stats`. `LICHESS_API_KEY` is read by the scripts from the worktree's `.env.local`; never print or read that file yourself. Delete the accessors' `1400-1800` fallback. Rework the data tests to the one tree; re-pin the drift guard's taught moves, checking each change against the `[pick]` log. If the pooled Italian's root branch count doesn't fit the landing §01 layout, fix the layout. Leave the notes coverage tests red for ticket 06.

## Acceptance criteria

- [ ] Every tree file has one `all` entry with the nine ratings; every opening branches (≥ 2 root replies).
- [ ] `npm test` green except `src/data/opening-notes.test.ts` coverage / no-extra-keys; lint, build, e2e green.
- [ ] Ticket comment records: wall time and explorer call count; per opening the node count, root replies, max depth, mistakes, taught moves changed against the old `1400-1800` tree (and against Under 1400), file sizes (tree raw / gzip, chunk, stats); `notes-todo` counts; anything thin.
- [ ] Mistakes compared with the old `u1400` trees' (owner's call 2): how many of those are still in the pooled tree.
- [ ] CLAUDE.md's data-script lines describe one tree.

## Files likely touched

`src/data/*.tree.json`, `*.evals.json`, `openings.stats.json`, `src/data/*.test.ts`, the tree/stats accessors, `src/landing/treeLayout.ts` (+ test) if needed, `CLAUDE.md`.

## Tests

The data tests are the gate.
