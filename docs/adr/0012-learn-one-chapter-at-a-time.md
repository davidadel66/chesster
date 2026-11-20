# Practice learns one chapter at a time

Status: accepted for the build (agent, 2026-11-20, under David's approval of chapters that day; David may overturn it). Amends the step rule of ADR 0003 (new lines from anywhere in the tree) and ADR 0011 (the planner folds that rule). Decisions: `.scratch/practice-chapters/decisions.md`.

A session used to plan its new lines from the whole tree, by most New moves, so one session mixed the Anti-Fried Liver, the Classical, the Paris and the Two Knights: new material from unrelated positions, one line each. David: "wouldn't it be better to learn one tree path at a time?"

Decided:

- **A chapter is one of the opponent's first replies after the band line** (the root's children: the Italian's 3…Nf6, 3…Bc5, 3…h6 and 3…d6), learned most played first.
- **New lines come only from the current chapter**: the one you picked, else the first not learned. A chapter is learned when none of its lines has a New move (Learning is enough).
- **Due lines come from any chapter, grouped**: while the chapter of the line started last has due lines, the next due line is one of them. Due still comes before New.
- **The step rule stays one function** (`pickLine`), and the planner still folds it; the current chapter is read from the record, so a plan that uses up its chapter's New moves ends there and the next plan starts the next chapter.
- **A new stop, "All caught up in {chapter}"**, with Next chapter and Review anyway, when the picked chapter has nothing New left but others have. Review anyway picks by weight within the current chapter.
- **The pick is stored per opening** in the progress record, an optional field (still version 1), the later pick winning a merge.

## Considered Options

- **Keep picking new lines from the whole tree** (as before): the mixing David asked to stop.
- **Chapters deeper in the tree** (the second reply): 3…Nf6 4.Ng5 splits again, but the first reply is where Explore shows the branches David named, and a deeper cut gives chapters of one or two lines.
- **Due lines only from the current chapter**: reviews in other chapters would go overdue for as long as a chapter takes.
- **Learned = every move Known**: weeks behind one chapter before the next could start.

## Consequences

- A fresh session's lines all share the first reply, so the fork and the replay do more work: more of each line plays by itself.
- A plan can end with fewer than 8 lines at a chapter's end; Keep going starts the next chapter.
- Punish mode is unchanged.
