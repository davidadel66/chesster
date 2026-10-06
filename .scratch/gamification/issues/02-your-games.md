# 02: Your games: Lichess import and the report

**What to build:** A Lichess username on the progress page imports your recent games, matches them against the trees, and reports where you leave book, which replies you haven't practised and how you score, with Practise links. See the spec: "Your games".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] **Progress record (v1, defaults):** `lichess: { username, importedAt } | null` and `games: Record<string, GameSummary>`; `parseProgress` defaults both. Pure helpers: `addGames` (merge without duplicates), `forgetGames`, `gamesFor(openingId, side)`.
- [ ] **Matcher** (`src/games/match.ts`, pure): a game's moves (SAN list) + your side + the available trees → the opening it belongs to (longest trunk match; Black openings by your move-1 reply), the level (from your rating in the game: under 1400, 1400–1800, 1800+), in-book plies, who left first (you / opponent / line ended), the key and move where that happened. Uses position keys, so transpositions count. Unit tests with fixture games for every outcome.
- [ ] **Fetch** (`src/games/lichess.ts`): NDJSON from the games endpoint with `max=100`, `rated=true`, `perfType=blitz,rapid,classical`, `moves=true`, and `since` on re-import; parses lines; maps 404 and network/429 to the two error messages. Trees are loaded through `loadOpening` for the openings matched.
- [ ] **Progress page "Your games":** the username field, Import games, Forget my games; per opening and side: games, score, book-adherence, average depth; hotspots (count ≥ 2 first) linking to `#/learn/<id>` with that line selected; unpractised replies (in the tree, New for you); off-tree share.
- [ ] **E2E** with `page.route` stubs: an import fills the section; 404 shows the message; a second import adds no duplicates; Forget clears it.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
