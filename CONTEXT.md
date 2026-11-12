# e4pawn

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
_Avoid_: blunder, error (those are grades of moves in your own games)

**Punish**:
Your move that exploits a mistake, the engine's best answer. One of your moves: it is New, Learning or Known like any other, and Punish mode in Practice drills it.
_Avoid_: refutation

**Level**:
A rating range of Lichess players (under 1000, 1000–1200, 1200–1400, 1400–1600, 1600–1800, 1800+) whose games shape the tree's moves and percentages. The default level, used without a rating, is 1000–1200.
_Avoid_: band (code name only), rating band

**Your level**:
The level the app teaches you at: the one your rating falls in, unless you set one yourself. Without a rating, the default level.
_Avoid_: chosen level, selected band

**Your rating**:
Your rating in the speed you play most (blitz, rapid or classical), on Lichess's scale: your Lichess rating when you have one, else your Chess.com rating converted to it.
_Avoid_: Elo, strength

**Auto**:
Your level as picked from your rating, as opposed to a level you set yourself, which holds until you go back to Auto.
_Avoid_: default (that is the level used when there is no rating)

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
_Avoid_: rating, grade (a grade is a verdict on one move)

**Hotspot**:
A position where you went wrong after the book in your own games, with the move you played there, ranked by how often times how much eval it lost.

**Costliest habit**:
The top hotspot you fell into in at least two games of an opening: the one thing to fix first.

## Game analysis

**Analysis**:
The engine's verdict on every move of one of your games: the eval of each position, the engine's best move there, and a grade for the move played. Every game is analysed by the same engine at the same strength, so games compare.
_Avoid_: review (that is one recall in Practice)

**Stage**:
One of the four consecutive parts of a game: Book, After book, Middlegame, Endgame. A game always has a Book and an After book stage (either may be empty); Middlegame and Endgame only when the position gets there.
_Avoid_: phase, chapter

**Book**:
The moves of a game, from the start, that stayed inside your tree at your level.
_Avoid_: theory

**After book**:
The moves from the one that left the book until the middlegame starts: your first moves on your own.
_Avoid_: opening (the opening is what you study), out-of-book (that is a bot game's scored moves)

**Middlegame**:
From the first position where few pieces are left, the back ranks have emptied or the armies are mixed, until the endgame.

**Endgame**:
From the first position with six or fewer pieces other than kings and pawns, to the end of the game.

**Eval**:
The engine's estimate of a position, in pawns, from your side: positive is good for you.

**Winning chances**:
The eval turned into the share of games you would be expected to win from the position, 0–100%.
_Avoid_: win probability

**Eval change**:
How much your eval went up or down across one stage of a game, from its first position to its last; averaged over games it is "eval gained" or "eval lost" a game in that stage.

**Accuracy**:
How close your moves came to the engine's, 0–100%, from how much winning chance each move gave away. A game's accuracy, or a stage's, weighs the moves in sharp positions more.
_Avoid_: score (that is your result: wins plus half the draws)

**Best move**:
The engine's choice in a position of one of your games. Not always your move: the tree teaches what scores well at your level, the engine picks what is strongest.

**Grade**:
The verdict on one move played in a game: best, good, inaccuracy (gave away at least 5% of winning chances), error (10%) or blunder (15%), with special rules when a forced mate is created or let go.
_Avoid_: mistake (that is the opponent's punishable move in the tree)

**Turning point**:
In a game you didn't win, your error or blunder that gave away the most winning chances; its stage is the stage that decided the game.

**Score**:
Your result over a set of games: wins plus half the draws, as a share of the games.
