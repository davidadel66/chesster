# A miss on a New move shows the move, and you play it

Status: accepted (David, 2026-12-12: "yes do all of them", on the learning-UX review's four changes). Amends practice-fork's hint ladder (`.scratch/practice-fork/spec.md` §6) and its decision that the move rung plays the move. Spec: `.scratch/easier-learning/spec.md`; decisions: `.scratch/easier-learning/decisions.md`.

Practice asked for a New move before it had ever shown it. The only help was the idea cue; a miss said "not quite"; seeing the move took two more Hint presses (piece, then move), and then the app played it by itself after 700 ms. The landing promised "Miss a move and you'll see the right one", which wasn't true. An error teaches when the right answer follows at once, and playing a move yourself sticks better than watching it played.

Decided:

- **A New move's ladder is the idea, then the move.** The idea cue shows by itself, free, as before; the first wrong try or the first Hint press rings the move's from- and to-squares. Without a cue the move is the only rung.
- **Nothing plays a New move by itself.** You play the ringed move by hand. It is still a slip, so the move stays Learning and due, and the line comes back after two others in the session: the recall from memory.
- **A Learning or Known move keeps idea, piece, move**, but each wrong try climbs one rung by itself (the first shows the idea, the second the piece, the third the move; presses and tries count by the larger), so nobody guesses forever. Its move rung still plays the move after 700 ms.
- **The Hint button is gone when no rung is left.** The rule stays pure in `ladder()` (`src/practice/hint.ts`); `cleanReview` is unchanged.

## Considered Options

- **Keep idea, piece, move on New moves** (practice-fork's ladder): two presses to see a move you have never been shown.
- **Show the move before the first try** (show-first, variant E, set aside on 2026-11-19): waits until David has played this build.
- **Make you play the shown move on every move**: one behaviour everywhere, but the approval covered New moves; a later call.

## Consequences

- A New move missed once is a slip, as before, so the first lines of an opening still end "n of m clean" when you miss; what changes is that you see and play the answer at once.
- Punish follows the same rule: a New punish shows its move on the first miss or press.
- An illegal try is a miss as before (a slip, and the first rung a wrong try reaches); only legal wrong tries climb past it.
