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

## Addendum (easier-learning 01, 2026-12-12): each chapter starts on its main line

Within the current chapter the step rule took the line with the most New moves that fit the session's allowance; how often a line is played only broke ties. A fresh Italian opened on "Polerio Defense · Bogoljubow Variation · 8…Bb7" (2.2% of games), and the Italian, London, Caro-Kann and Dutch all started off their main line. Now the lines that fit are ranked by how often their New moves are played, compared in move order (each move's share is its node's `pathShare`, `Line.shares` in `src/practice/lines.ts`, 1 for the band line's): at the first move where two lines differ, the more played one wins; then the most New moves; then one rng call. A chapter starts on its main line (the most played reply at every move: the Italian's is the Fried Liver, 7…Ke6), and each later line is the most played branch not yet learned, one changed reply off a line you know, which is what the fork shows. The due tier, the fewest fallback, Review anyway and the planner's fold don't change. `src/data/first-line.test.ts` holds every opening's first plan to its first chapter's main line. Approved with the learning-UX review's four changes (`.scratch/easier-learning/`); a two-way door.

Rejected: ranking by the leaf's weight (its `pathShare`), which favours lines that end early: it starts on the main line in 4 of 12 openings and would open the French on 3.Nd2 (9%) over 3.e5 (37%); the move-order share starts on it in 12 of 12.

## Addendum (ui-ux 30, 2026-12-14): the New allowance follows the daily goal

The session's New allowance equals the daily goal (10/20/30/50), and Learn more adds the goal, so a first session can reach the goal (owner, 2026-12-13). Before, the allowance was a fixed 10 (`NEW_PER_SESSION`) against a default goal of 20, so a first session stopped at "10 of 20 today". Now `newSession(goal)` starts a session with the record's goal as its allowance and `learnMore(s, goal)` adds the goal as it is then; the button reads "Learn {goal} more". A goal changed mid-session (on Progress, in another tab) counts from the next session or the next Learn more; the running session's allowance never shrinks. Punish reads the same allowance. At the default goal a fresh Italian now plans 8 lines (the first plan, then Keep going) and stops at the cap after about 10, where at 10 it stopped after 2; the chapter rule, the main line first and the fewest fallback don't change. A two-way door.
