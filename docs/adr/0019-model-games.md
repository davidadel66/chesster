# Master games are committed data, guessed on Practice's shell, recording nothing

Status: accepted (David, 2026-12-13: "yes go. do all of them", on the UI/UX plan's batch 6, an owner call). Spec: `.scratch/ui-ux/spec.md`; ticket: `.scratch/ui-ux/issues/25-model-games.md`.

Practice teaches the opening's moves, then stops at move 7 or so. A learner never sees a strong player play the opening on into a middlegame. "Guess the move" over a master game shows that: the game goes on past the book, and you guess the winner's moves on your side.

Decided:

- **The games are committed data, picked by a script.** `npm run build-masters` asks the Lichess masters explorer (`explorer.lichess.org/masters`, with the `LICHESS_API_KEY` bearer token, serial, cached under `scripts/.cache/masters/`) for the top games at the position after the trunk, then deeper along the main line until it has three wins. It fetches each game's PGN and writes up to three to `src/data/<id>.masters.json`. The pure `pickModelGames` (`scripts/masters.ts`) chooses which three: games that follow the trunk and run at least 25 moves; your side won, else drew, never lost; a different chapter (the opponent's first reply after the trunk) for each where it can; the later year first; a pairing already picked ("Caruana – Carlsen · 2020") last. Castling is standard UCI, from replaying the PGN with chess.js. The app makes no network call for them.
- **Masters is a third option of the Lines / Punish toggle**, shown only when the opening's file has games. The app loads the file (`loadMasters(id)` in `src/data/registry.ts`, a lazy chunk like the tree's) when the study app opens, and a file that fails to load leaves the option out.
- **A game runs on Practice's shell** (`GuessPanel`): the same three columns, header and foot, but no plan, replay, fork, cues, hints or Why. The trunk is shown played; the opponent's moves play themselves at `OPPONENT_MS`; you guess yours. A correct guess plays (a "✓" beside it in the moves rail); a wrong legal guess is struck through with "not quite" and no cost (a master's move has no cost table), the master's move then shown by an arrow and played after `SHOW_MOVE_MS`; Skip plays it. One guess per move. The game stops at move 30 or its end: "{n} of {m} guessed" in the foot's left slot, in ADR 0015's tones, with Next game (Enter) and Review (Explore at the last tree position the game reached). The rules are the pure `src/practice/guess.ts`.
- **Masters agrees with Lines** (ui-ux decisions #17): at a position still in the opening's tree, the move Lines teaches (`taughtKeys`, your moves of the one tree by move key) is a good guess when the master played another: "{san} is also good · the game plays another" in the neutral tone (not struck, no flash, no "wrong" sound, status "Also good"), the master's move then shown and played as after a wrong guess, and the move marked ✓ and counted in "{n} of {m} guessed" (`goodGuess`). Past the tree it is a wrong guess like any other.
- **It sounds as Practice does** (ADR 0016's event map, which names three panels; `GuessPanel` is a fourth): your correct guess knocks at once; the opponent's move, and the master's after a wrong guess or Skip, as they land; a wrong guess sounds "wrong" at half gain with its flash; the game's end sounds "done" 350 ms after its last knock. Skip plays one ply on the board, so it knocks, unlike Practice's Skip, which jumps.
- **It records nothing.** The progress record (version 1) is unchanged: no review, no tally, no streak. A guess is not a review of a move you were taught; a master's move is often not the tree's.

## Considered Options

- **Fetch the games at run time from the explorer**: the API needs the server's token, and the client should not wait on Lichess for something that changes once a rebuild.
- **Count a correct guess toward the daily goal**: the goal counts moves of the tree reviewed; a master's 23rd move is not one, and counting it would let the goal be met without practising the opening.
- **A page of its own (`#/masters`)**: the shell, the board facing you and the side chip are Practice's already; a third toggle option costs one button.
- **Decide the option from a static list of the files**: every opening has games today, so the option could never be seen missing; reading the loaded file keeps "no games, no option" true when a rebuild finds none.

## Consequences

- The masters database states no licence. Lichess's terms of service let its API and game databases be used "in your own applications, projects, research, or products"; the Credits page lists the database under "Opening data" with those terms as its licence.
- The picks follow what the explorer ranks first, which is often online rapid or blitz between top players (Carlsen–So 2017 is a 1+1 bullet game from chess.com's Speed Chess). A filter on the event or the time control is a later call.
- e2e serves its own fixture file at `**/src/data/italian.masters.json*` (`e2e/masters.spec.ts`); the data test (`src/data/opening-masters.test.ts`) replays every committed game.
