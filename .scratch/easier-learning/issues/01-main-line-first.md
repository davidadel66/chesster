# 01: The main line first

Status: ready-for-agent

Blocked by: none

Size: S

## Spec

`.scratch/easier-learning/spec.md` (Solution 2, "The main line first" in Implementation Decisions); `decisions.md`; ADR 0012. Evidence and the simulation that found the rule: `/private/tmp/claude-501/s/352680249200/scratchpad/learning-ux/report.md` §2 and `verify/rules2.ts` beside it (read only).

## What to build

`pickLine`'s New tier ranks the lines that fit the allowance by the share of their New, unsettled moves' nodes (`TreeNode.pathShare`), compared in move order: at the first move where two lines differ, the higher share wins. Then most New moves, then one rng call. `Line` in `src/practice/lines.ts` gains a `shares` array aligned with `keys` (trunk keys and the root's first move get 1). The due tier, the 'fewest' fallback, Review anyway and `planLines`' fold don't change. Don't rank by leaf weight: it favours lines that end early (main line first in only 4 of 12 openings).

## Acceptance criteria

- [ ] Vitest (`session.test.ts`): on a small tree, a fresh session's first New line is the one that takes the most played reply at every branch, even when another line has more New moves that fit; after it is settled, the next is the most played unlearned branch.
- [ ] Data test (`src/data/`): for each of the 12 openings, a fresh record's first planned line is its first chapter's main line (the most played child at every node).
- [ ] The pins the new order changes in `session.test.ts` / `plan.test.ts` and the e2e lines it changes (`e2e/app.spec.ts`, the seed-42 line and any test that assumed the first line) are updated, not deleted.
- [ ] ADR 0012 gains an addendum: the main line first, and why not leaf weight. `CLAUDE.md`'s step-rule sentence says so.
- [ ] `npm run lint && npm test && npm run build`, and the Practice e2e specs, green.

## Files likely touched

`src/practice/lines.ts`, `src/practice/session.ts` (+ tests), `src/practice/plan.test.ts`, a data test in `src/data/`, `e2e/app.spec.ts`, `docs/adr/0012-learn-one-chapter-at-a-time.md`, `CLAUDE.md`.
