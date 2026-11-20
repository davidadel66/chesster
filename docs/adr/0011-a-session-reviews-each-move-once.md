# A session reviews each of your moves once and replays the rest

Status: accepted for the build (coordinator, 2026-11-19, under David's approval of the Practice redesign that day; David may overturn it). Amends ADR 0003 (lines were picked one at a time; every line was played from move 1). Spec: `.scratch/practice-fork/spec.md`.

Practice used to make you play every line from the first move, so the three trunk moves of the Italian were reviewed in every line of a session, and nothing told you which line you were on. David's problem: "when I practise a line and finish it, it goes to the next line, but I'm not sure which line it's talking about."

Decided:

- **One review per move per session.** A session keeps the set of your moves you reviewed cleanly in it (the *settled* moves). You play a move by hand the first time its position comes up in the session; after that it plays by itself, wherever it comes up, and no second review is recorded. A move you slipped on is not settled: you play it again the next time it comes up, and that is a review.
- **The start of a line is a replay.** The leading moves of a line that are the opponent's or settled play by themselves, fast, up to the fork: the opponent's reply where this line leaves the most similar line already completed in the session.
- **The session is planned up front.** The lines are chosen when the session starts by folding the same step rule as before (`pickLine`: most due, then most New within the allowance) over a simulated session in which each planned line is assumed played clean. The order of preference still lives in one place.
- **Counting follows.** A line's due and New counts ignore settled moves. The daily tally counts one review per move you actually played, so a day's goal now takes more distinct moves than before.

## Considered Options

- **Play shared moves by hand in every line** (as before): the repetition David disliked, and the tally was mostly trunk moves.
- **Replay shared moves and credit a review for each**: a review you did not perform; Known would be reached on moves you only watched.
- **After the fork, hand-play a move already settled (a transposition) without recording it**: two rules instead of one, and a slip there would have to be either ignored or allowed to undo a clean review made minutes earlier.
- **Keep picking one line at a time**: the dots, the session list and "the most similar line" all need the lines known in advance.

## Consequences

- The daily goals (10/20/30/50) are unchanged in number but harder: by estimate from the line lengths, a five-line Italian session was about 30 reviews and is now about 15. David may want to revisit the goal sizes after using it.
- The progress record does not change (still version 1): fewer reviews are written, in the same shape.
- A slipped line still returns after two others, unless the moves you slipped on were replayed cleanly in a line between; then it has nothing left for you to play and is dropped.
- "Review anyway" clears the settled set: it is an explicit request to play moves again.
- Punish mode is untouched: a punish drill is one move from a set position, with nothing shared to replay.
