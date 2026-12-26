# chesster

Learn chess openings by playing them. chesster builds each opening as a tree from real Lichess games, checks your moves with Stockfish, and drills you on the replies you will actually meet.

![Explore: the Italian Game's tree, the board with its eval bar, and the moves](e2e/visual.spec.ts-snapshots/explore-1440x900-chromium-darwin.png)

## What it does

- **Explore** an opening as a tree of boards, with how often each reply is played, an eval and a short note on every move.
- **Practice** its lines with hints, spaced repetition and a daily goal. It also works offline.
- **Punish** the mistakes players really make.
- **Guess the move** in master games.
- **Play on** against Stockfish at about your rating when a line ends.
- **My Games** (optional, needs an account) syncs your Lichess and Chess.com games and shows where you leave the book.

There are twelve openings, five for White and seven for Black. Without an account, your progress stays in your browser.

## Run it

You need Node 22.12 or later in the 22 line, 24, or 26 and up.

```sh
npm install     # large: it includes Stockfish, about 195 MB
npm run dev     # http://localhost:5173
```

That is the whole app without accounts, and it needs no keys.

Accounts and game sync use [Supabase](https://supabase.com) and the functions in `api/`. To set up your own, run `bash scripts/setup-account.sh`, then `npm run dev:api` (it needs the [Vercel CLI](https://vercel.com/docs/cli)).

## Check a change

```sh
npm run lint
npm test
npm run build
npx playwright install chromium   # once
npm run e2e
```

The visual baselines in `e2e/visual.spec.ts-snapshots/` were made on macOS with Apple silicon. On another system, Playwright writes its own on the first run.

## Contribute

Issues and pull requests are welcome. For anything bigger than a fix, please open an issue first.

- [`CONTEXT.md`](CONTEXT.md) defines the terms the code uses.
- [`CLAUDE.md`](CLAUDE.md) holds the architecture, the conventions, the data scripts and the gotchas.
- [`docs/adr/`](docs/adr) records the decisions and why they were made.

The opening data in `src/data/` is generated. Rebuilding it needs a Lichess API token in `.env.local` as `LICHESS_API_KEY`.

## Licence

The code is under the [MIT licence](LICENSE). Some parts have their own:

- **Stockfish** is GPL-3.0. It is not in this repository: npm installs it, and the app runs it as a separate program, served with its licence.
- **Pieces:** cburnett by Colin M.L. Burnett (BSD, GPL-2.0+, GFDL-1.2+ or CC BY-SA 3.0), [chessnut](src/assets/pieces/chessnut/LICENSE) by Alexis Luengas (Apache 2.0) and [celtic](src/assets/pieces/celtic/LICENSE) by Maurizio Monge (MIT).
- **Opening data** comes from [Lichess](https://database.lichess.org/) (CC0). The master games are used under Lichess's [terms of service](https://lichess.org/terms-of-service).

The app's Credits page lists everything it uses. chesster is not affiliated with Lichess or Chess.com.
