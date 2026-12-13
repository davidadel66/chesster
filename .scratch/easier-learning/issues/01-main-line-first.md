# 01: The main line first

Status: done (merged into master at 13d9cc2)

Blocked by: none

Size: S

## Spec

`.scratch/easier-learning/spec.md` (Solution 2, "The main line first" in Implementation Decisions); `decisions.md`; ADR 0012. Evidence and the simulation that found the rule: `/private/tmp/claude-501/s/352680249200/scratchpad/learning-ux/report.md` §2 and `verify/rules2.ts` beside it (read only).

## What to build

`pickLine`'s New tier ranks the lines that fit the allowance by the share of their New, unsettled moves' nodes (`TreeNode.pathShare`), compared in move order: at the first move where two lines differ, the higher share wins. Then most New moves, then one rng call. `Line` in `src/practice/lines.ts` gains a `shares` array aligned with `keys` (trunk keys and the root's first move get 1). The due tier, the 'fewest' fallback, Review anyway and `planLines`' fold don't change. Don't rank by leaf weight: it favours lines that end early (main line first in only 4 of 12 openings).

## Acceptance criteria

- [x] Vitest (`session.test.ts`): on a small tree, a fresh session's first New line is the one that takes the most played reply at every branch, even when another line has more New moves that fit; after it is settled, the next is the most played unlearned branch.
- [x] Data test (`src/data/`): for each of the 12 openings, a fresh record's first planned line is its first chapter's main line (the most played child at every node).
- [x] The pins the new order changes in `session.test.ts` / `plan.test.ts` and the e2e lines it changes (`e2e/app.spec.ts`, the seed-42 line and any test that assumed the first line) are updated, not deleted.
- [x] ADR 0012 gains an addendum: the main line first, and why not leaf weight. `CLAUDE.md`'s step-rule sentence says so.
- [x] `npm run lint && npm test && npm run build`, and the Practice e2e specs, green.

## Files likely touched

`src/practice/lines.ts`, `src/practice/session.ts` (+ tests), `src/practice/plan.test.ts`, a data test in `src/data/`, `e2e/app.spec.ts`, `docs/adr/0012-learn-one-chapter-at-a-time.md`, `CLAUDE.md`.

## As built

- `Line` (`src/practice/lines.ts`) carries `shares`, aligned with `keys`: each key's node `pathShare`, 1 for the band line's (trunk and the root's first move).
- `pickLine`'s New tier (`src/practice/session.ts`) ranks the lines that fit the room left by `mainLine`: the shares of their New, unsettled moves compared in move order (the more played wins at the first difference; a line whose moves run out first comes after), then the most New moves, then one rng call. `choose` now takes an order (`most` for the due tier, `fewest` for the fallback, both unchanged, heavier line on a tie). Review anyway and `planLines` are unchanged.
- Tests: `session.test.ts` "the main line first" (a fixture chapter where the main line has fewer New moves than a sideline; after it is settled, or learned in the record, the most played branch left); the `linesOf` pins gain `shares`; the real-Italian smoke test's first line is now the main line. `src/data/first-line.test.ts`: every opening's fresh plan opens on its first chapter's main line (12 of 12; 4 fail under the old order). `plan.test.ts` needed no change (its expectations step `pickLine` by hand).
- e2e: the seed-42 happy path now plays the Two Knights main line, "Fried Liver Attack · 7…Ke6", whose family equals the chapter's name and so is not shown; the other seed-42 tests derive their line from `pickLine` and needed no change.
- Docs: ADR 0012 addendum (and why not leaf weight), CLAUDE.md's step-rule sentence, CONTEXT.md's Chapter. Two build decisions in `decisions.md`.
- Checks: lint, `npm test`, build green; `e2e/app.spec.ts` + `e2e/chapters.spec.ts` 98 of 98. The whole suite ran once under heavy machine load (another worktree's Stockfish pool, load average 20 to 120): 236 of 245; the 9 failures were lazy-chunk load timeouts (gallery, landing, entering Practice). On rerun 4 passed; the 5 left (gallery G11, B1, B3; app "progress streak", "progress in the gallery") fail the same way on the base code under the same load, and none of them reaches the changed modules. Worth one rerun on a quiet machine.
- No deviation from the ticket.

## Comments

- 2026-12-13: merged into master at 13d9cc2 (merge of `feat/easier-learning`, at David's request); closed.
