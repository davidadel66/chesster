# Chess Tree

Teaches chess openings as a branching tree of the moves real Lichess players make at your level, with one engine-checked move for you at each turn.

## Language

**Opening**:
A named sequence of moves from the start position (its trunk), independent of which side you play. The Italian Game is one opening whether you study it as White or as Black.
_Avoid_: course. "Defense" (US spelling, as Lichess uses) appears only inside opening names such as the Sicilian Defense.

**Trunk**:
The fixed moves that define an opening, after which the tree starts branching.

**Side**:
The colour you play in an opening. What you study is always "{Opening} as {Side}", e.g. the Sicilian Defense as Black. As Black you choose your opening on move 1 (your answer to 1.e4 or 1.d4); the openings White chooses later, like the Italian Game, are branches inside it.
_Avoid_: colour, learner colour

**You**:
The person studying an opening; you always play one side.
_Avoid_: learner, user, player

**Opponent**:
The other side, played by the app from what Lichess players at your level actually play.

**Your move**:
The one move the tree teaches you at a position: the most-played move (of those played in at least 5% of games) that scores at least 45% for you, unless the engine finds it a clear mistake.
_Avoid_: learner move, learner reply, best move, answer

**Reply**:
One of the opponent's common moves at a position; the tree keeps up to five.
_Avoid_: response, branch

**Line**:
The moves from the start position to the end of one path through the tree.
_Avoid_: variation, game

**Mistake**:
An opponent move the tree keeps because the engine punishes it: common at the level, not a reply, and at least a pawn worse for the opponent after your best answer.
_Avoid_: blunder, error (a blunder is just a big mistake)

**Punish**:
Your move that exploits a mistake, the engine's best answer. One of your moves: it is New, Learning or Known like any other, and Punish mode in Practice drills it.
_Avoid_: refutation

**Level**:
A rating range of Lichess players (under 1400, 1400–1800, 1800+) whose games shape the tree's moves and percentages.
_Avoid_: band (code name only), rating band

## Progress

**Progress**:
What the app remembers about your moves, kept in your browser only.
_Avoid_: profile, account, save

**Review**:
One recall of one of your moves in Practice, either clean or a slip. Only Practice counts; looking at a move in Explore is not a review.

**Slip**:
A review that wasn't clean: a wrong attempt, a hint, or showing the move.
_Avoid_: mistake, error (those describe moves on the board)

**New / Learning / Known**:
The three states of one of your moves. New: never reviewed. Learning: seen, or slipped on recently, so it comes back soon. Known: recalled cleanly on three spaced reviews; a slip sends it back to Learning.

**Due**:
One of your moves whose next review has come.

**Mastery**:
The share of an opening's moves for you, at one level and side, that are Known.
_Avoid_: completion, score

**Daily goal**:
How many reviews you aim to do each day.

**Streak**:
The number of days in a row you met your daily goal.

**Full day**:
A day with the goal met, at least one punish drill and at least one bot game. It doesn't change the streak.

**Out-of-book**:
Your moves after the line ends, in a bot game; the engine scores the first eight.

**Readiness**:
One score from 0 to 100 per opening and level: your Known share of the taught moves (half), of the punishes (a quarter, when the level has some) and your out-of-book accuracy over the last five bot games (a quarter, when there are any), re-weighted over the parts present.
_Avoid_: rating, grade

**Hotspot**:
A position where you left the book in your own games, grouped by how often.
