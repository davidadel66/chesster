# 01: Line names in Practice

Status: ready-for-human (built on `pf/01-names`; left for a human: the merge into `feat/practice-fork`. As built the rule gives 82 / 475 / 242 / 2 and a longest name of 42 characters, not the measured 477 / 240 and 40; see decisions.md)

Blocked by: none

Size: S–M

## Spec

`.scratch/practice-fork/spec.md` ("1. Line names (pure)"); decisions.md (the name rule and its measurements).

## What to build

Practice says which line you are on, by its real name, from the first move. In today's panel the name row stops reading "Hidden until complete": it shows the line name ("Fried Liver Attack · 7…Ke6") with its context small beside it ("Two Knights Defense"), and the "Line complete!" sub-line uses the same name. Punish mode shows the punish's name ("{title} · {mistake}?").

- A pure names module: for every leaf of a tree, `{ full, context, title, replies }` and a display string; memoised per tree. The rule is the spec's: the deepest name on the path; segments; drop what the root's name and the opening's configured name already say; title = last segment (the configured name when none is left); context = the one before; replies picked deepest divergence first among lines with the same title until unique.
- Nothing else about Practice changes in this ticket.

## Acceptance criteria

- [x] Vitest (names): the Italian's Fried Liver line ending 7…Ke6 → title "Fried Liver Attack", replies ["7…Ke6"], context "Two Knights Defense"; the Traxler line → "Traxler Counterattack", no reply; a fixture where one reply is not enough yields two, in move order; a line named exactly as the root → the opening's configured name; a name from another family (King's Pawn Game: "Scotch Game: Classical Variation") → context "Scotch Game", title "Classical Variation".
- [x] Data test over every available opening: every line has a non-empty title; title plus replies is unique within its opening; no display name is longer than 42 characters; no line needs more than three replies. (As built: 801 lines; 82 / 475 / 242 / 2 need 0 / 1 / 2 / 3 replies.)
- [x] Playwright: in a seeded Italian session the name row shows the line's display name before your first move and the same name when the line completes; on the Sicilian as Black likewise, with a White reply in the name where one is needed ("… · 5.Bd3" style).
- [x] Punish mode's name row reads "{title} · {mistake label}?".
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/practice/names.ts` (+ test), `src/data/line-names.test.ts` (new), `src/components/PracticePanel.tsx`, `src/App.css` (the small context), `e2e/app.spec.ts` (the tests asserting "Hidden until complete" or the leaf's full name).

## Tests

Vitest for the rule and the data; Playwright for the name on screen (White and Black).
