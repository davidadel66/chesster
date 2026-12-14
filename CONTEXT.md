# chesster

Teaches chess openings as one branching tree per opening: the replies Lichess players of all ratings make, and one move for you at each turn, the engine's best among the moves players actually choose.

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
The other side, played by the app from what Lichess players actually play, all ratings together.

**Your move**:
The one move the tree teaches you at a position: the engine's best among the moves played in at least 5% of the position's games; when another of them is within 0.2 pawns of it, the more popular one.
_Avoid_: learner move, learner reply, best move, answer, engine move

**Reply**:
One of the opponent's common moves at a position; the tree keeps up to five.
_Avoid_: response, branch

**Line**:
The moves from the start position to the end of one path through the tree.
_Avoid_: variation, game

**Mistake**:
An opponent move the tree keeps because the engine punishes it: common in the games of players under 1400, not a reply, and at least a pawn worse for the opponent after your best answer.
_Avoid_: blunder, error (those are grades of moves in your own games)

**Punish**:
Your move that exploits a mistake, the engine's best answer. One of your moves: it is New, Learning or Known like any other, and Punish mode in Practice drills it.
_Avoid_: refutation

**Your rating**:
Your rating in the speed you play most (blitz, rapid or classical), on Lichess's scale: your Lichess rating when you have one, else your Chess.com rating converted to it. The bot plays at it; without one, at about 1100.
_Avoid_: Elo, strength, level

There are no levels: every opening has one tree, built from the games of all ratings. "Level", "rating band" and "your level" are retired words.

## Progress

**Progress**:
What the app remembers about your moves, kept in your browser only.
_Avoid_: profile, account, save

**Review**:
One recall of one of your moves in Practice, either clean or a slip. Only Practice counts; looking at a move in Explore is not a review. A session reviews each of your moves once; a move you slipped on is reviewed again when it next comes up.

**Slip**:
A review that wasn't clean: a wrong attempt, or any hint you asked for. An idea cue shown by itself on a New move is not a slip, and nor is an equally good move (within 20 cp of the taught one, "also good") tried on a New move; on a Learning or Known move it is one.
_Avoid_: mistake, error (those describe moves on the board)

**New / Learning / Known**:
The three states of one of your moves. New: never reviewed. Learning: seen, or slipped on recently, so it comes back soon. Known: recalled cleanly on three spaced reviews; a slip sends it back to Learning.

**Due**:
One of your moves whose next review has come.

**Review · N due**:
The one step to what is due: Practice on the opening with the most moves due (between equals, the one you practised last); N counts your moves due across your openings, never punishes (it opens Lines, which drills only your moves; Punish picks its due punishes by itself). It takes "Start learning"'s place on the landing, and "N moves due" on Progress leads to the same opening, once anything is due.
_Avoid_: review queue, inbox

**First run**:
What "Start learning" opens while you have practised nothing: your side, then that side's openings as boards, then straight into Practice on the one you pick.
_Avoid_: onboarding, tutorial

**Mastery**:
The share of an opening's moves for you that are Known.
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
One score from 0 to 100 per opening: your Known share of the taught moves (half), of the punishes (a quarter, when the tree has some) and your out-of-book accuracy over the last five bot games (a quarter, when there are any), re-weighted over the parts present.
_Avoid_: rating, grade (a grade is a verdict on one move)

**Hotspot**:
A position where you went wrong after the book in your own games, with the move you played there, ranked by how often times how much eval it lost.

**Costliest habit**:
The top hotspot you fell into in at least two games of an opening: the one thing to fix first.

**Costliest slip**:
The top hotspot of an opening where none happened twice; it takes the costliest habit's place.

## Practice

**Session**:
One run of Practice on one opening, from the moment you start it until you leave: a short list of lines drilled one after another.
_Avoid_: round, run

**Chapter**:
One of the opponent's first replies after the trunk, with every line through it: the Italian's chapters are 3…Nf6 (Two Knights Defense), 3…Bc5, 3…h6 and 3…d6. Practice teaches new lines one chapter at a time, most played first, each starting on its main line (the most played reply at every move); a chapter is learned once none of its moves is New. You can pick another in Practice.
_Avoid_: branch, section, unit

**Session plan**:
The lines a session will drill, in order, chosen from your progress when it starts and revised when you slip, skip a line or ask for more.
_Avoid_: queue, playlist

**New allowance**:
How many New moves one session may introduce: the daily goal as the session starts (10, 20, 30 or 50), and the goal again each time you ask for more ("Learn {goal} more"), so a first session can reach the goal. A goal changed during a session counts from the next session or the next Learn more. Due moves don't count against it.

**Line's result**:
What the end of a line says: how many of the moves you played by hand were clean ("7 of 8 clean"). All clean reads as a success, any slip as neutral, none clean as a miss; a line where every move played itself says only "Line complete". A session's end says "Session done · n of m clean" over its lines. When nothing is left due in this opening and another has moves due, the session's end offers it: "Next: {opening} · N due".
_Avoid_: score (that is your result over games), chip

**Replay**:
The moves at the start of a line that play by themselves because you already played them in this session.
_Avoid_: intro, recap

**Fork**:
Where a line leaves the most similar line you already played this session: the opponent's reply that differs, shown on the board beside the reply the earlier line had. Inside an idea cue, "fork" keeps its chess meaning (one piece attacking two).
_Avoid_: branch point, divergence, split

**Line name**:
What a line is called in Practice: the deepest real opening name along its path, shortened, plus the opponent's replies that set it apart from other lines with the same name. Never an invented name.
_Avoid_: title, label

**Idea cue**:
A prompt of two to six words saying what your move is for: the aim and, where natural, the piece, never the move or its square. One per position of yours.
_Avoid_: hint (that is the ladder), note (that is the full explanation), tip

**Hint**:
Help with the move you are on, as a ladder of rungs. On a New move: the idea cue (shown by itself), then the move shown, which you play yourself. On a Learning or Known move: the idea cue, then the piece highlighted, then the move shown. A wrong attempt climbs it too: straight to the move on a New move, one rung each otherwise. Any rung you ask for makes the review a slip.
_Avoid_: show move (it is the last rung, not a separate thing)

**Master game**:
A game between strong players that follows an opening's trunk, from the Lichess masters database: up to three per opening, won (else drawn) by your side, at least 25 moves long. Practice's Masters replays one past the book.
_Avoid_: model game, example game

**Also good (Masters)**:
At a position still in the opening's tree, the move Lines teaches when the master played another. It is a good guess, shown in the neutral tone, and the master's move then plays.
_Avoid_: right, correct

**Guess**:
In Masters, your try at the master's next move on your side: guessed (the master's move), missed (another legal move; the master's move then plays) or skipped. A guess records nothing: it is not a review, and it doesn't count toward the daily goal.
_Avoid_: review (that is a recall of your own move)

## The board and settings

**Settings**:
What you choose for this device alone: sound on or off, the board preset and the piece set. Never part of your progress or your account.
_Avoid_: preferences (in the UI), profile

**Board preset**:
One of four board colours, wood (the default), green, blue or grey; every board in the app uses the one chosen.
_Avoid_: theme (the app's light or dark theme follows your system), skin

**Piece set**:
The pictures every board draws its pieces with: cburnett (the default), chessnut or celtic; every board in the app uses the one chosen.
_Avoid_: theme, skin, style

**Mark**:
A ring or an arrow you draw on a board with the right mouse button (green; red with Shift or Ctrl; blue with Alt or Meta). Marks belong to the position: the next move clears them.
_Avoid_: annotation, highlight (the last move's and the picked piece's squares are highlights the app draws)

## Your games

**Connected site**:
Lichess or Chess.com, linked to your account so the app can read the games you play there.
_Avoid_: platform, integration, linked account

**Sync**:
Bringing your new games in from a connected site: the rated blitz, rapid and classical games in your openings, each matched against its opening's tree.
_Avoid_: import (that is the one-off read of a public username, without an account), refresh, fetch

**First sync**:
The sync that follows connecting a site: it reaches back a year or 500 games, newest first, a month (Chess.com) or 100 games (Lichess) at a time. Until its last part is read the site counts as not synced yet.
_Avoid_: initial import

**Re-match**:
Working out a stored game's opening and book again from its moves, after the trees or the matching rules change. It asks the site for nothing.
_Avoid_: re-import, re-sync (those read the games from the site again)

## Game analysis

**Analysis**:
The engine's verdict on every move of one of your games: the eval of each position, the engine's best move there, and a grade for the move played. Every game is analysed by the same engine at the same strength, so games compare.
_Avoid_: review (that is one recall in Practice)

**Stage**:
One of the four consecutive parts of a game: Book, After book, Middlegame, Endgame. A game always has a Book and an After book stage (either may be empty); Middlegame and Endgame only when the position gets there.
_Avoid_: phase, chapter (that is a part of an opening in Practice)

**Book**:
The moves of a game, from the start, that stayed inside the opening's tree.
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
The engine's choice in a position of one of your games. Usually your move, but not always: your move is the best among the moves players commonly choose (the more popular when two are close), while the engine's choice in a game may be a move few play.

**Grade**:
The verdict on one move played in a game: best, good, inaccuracy (gave away at least 5% of winning chances), error (10%) or blunder (15%), with special rules when a forced mate is created or let go.
_Avoid_: mistake (that is the opponent's punishable move in the tree)

**Turning point**:
In a game you didn't win, your error or blunder that gave away the most winning chances; its stage is the stage that decided the game.

**Score**:
Your result over a set of games: wins plus half the draws, as a share of the games.
