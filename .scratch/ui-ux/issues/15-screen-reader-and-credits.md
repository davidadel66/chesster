# 15: Screen readers hear the moves; a Credits page

Status: done (merged into master at 2a03eaa)

Blocked by: 02 (Practice's live region and foot), 03 (Root's title effect: the new route needs its title)

Size: M

E2E port: 5315 (`E2E_PORT=5315 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (stories 23–24; Solution 4).
- Plan item 3.6 with its verifier correction (not a string change: 88 e2e assertions read `drill-status`, 19 of them `toHaveText('Your move')` and 14 more with `OPPONENT_WAIT`, and practice-fork decided the live region keeps its status titles; put the move in its own span inside `practice-live`, before `drill-status`; GamePanel's status is a visible h2 today, so its half goes in a hidden span or waits for ticket 11).
- Plan item 3.7 (holds; it must not replace the licence line on the game screen, gamification story 30) and the plan's "Sound in full" → Source and licence (credit the sound's authors even when CC0; today the sounds are synthesised in the app, decisions #7).
- Evidence: `research.json` critic 2, critic 13.

## What to build

### The opponent's move, read out (3.6)

- In Practice's live region (`PracticePanel.tsx:643-646`: `<p class="visually-hidden" role="status" data-testid="practice-live">` holding `drill-status` and `practice-result`), add a span **before** `drill-status`, e.g. `data-testid="practice-heard"`: "Black played 2…Nc6." whenever it is your move after an opponent's ply (the reply, the fork's new reply, the last ply of a replay once it hands over to you), and in Punish "White played 6.Nxe5?" for the mistake you are to punish. Empty otherwise. `drill-status` keeps its exact titles ("Your move", "Not quite", …): the existing assertions stay untouched.
- The SAN with its move number (`moveLabel` in `src/tree/format.ts`), the side's name in full ("White", "Black").
- The bot game: a hidden span announcing the bot's move ("Black played 12…Nf6.") in the game's live region. If ticket 11 has merged, use the shell's hidden region it added; else add a visually hidden `role="status"` paragraph to `GamePanel` holding only that span (the visible h2 stays as it is). Both tickets touch `GamePanel.tsx`: whichever lands second rebases.

### A Credits page (3.7)

- Route `#/credits`: `parseRoute` (`src/route.ts:23-49`) and the `Route` type gain `{ name: 'credits' }`; `Root` renders `CreditsPage`; Root's title effect (ticket 03) gives it "Credits · chesster".
- `src/components/CreditsPage.tsx` on the `simple-page` layout with `SiteHeader current={null}`: an H1 "Credits" and short rows (name, what it is used for, its licence, a link), no description paragraphs, no boxes:
  - **Pieces**: cburnett, by Colin M.L. Burnett, as shipped in react-chessboard's `defaultPieces` (check the exact licence wording on Wikimedia Commons' page for the set and link it).
  - **Fonts**: Inter and Instrument Serif (SIL Open Font License 1.1), via Fontsource.
  - **Engine**: Stockfish 19 (GPL-3.0), the lite build in the browser for bot games and analysis, with the source link (`ENGINE_SOURCE_URL`, `src/game/engine.ts:13`) and its `Copying.txt` (served from `public/engine/` by `scripts/prepare-engine.ts`).
  - **Sounds**: made in the app with Web Audio (no recordings); if recorded files replace them later, their authors go here.
  - **Opening data**: the Lichess opening explorer and database (CC0), and the masters explorer if ticket 25 has landed.
  - **Libraries**: React (MIT), chess.js (BSD-2-Clause), react-chessboard (MIT), React Flow / @xyflow/react (MIT), three.js (MIT), Supabase JS (MIT). Read each `node_modules/<pkg>/package.json` `license` to confirm.
- Reachable from the landing's footer (`src/landing/StoryBelowFold.tsx:107-118`, `footer-links`): a "Credits" link beside "Openings".
- The game screen's licence line (`game-licence`) stays.

## Acceptance criteria

- [ ] Playwright (`e2e/app.spec.ts`): after 1.e4 played by hand and Black's reply, `practice-live` reads "Black played 1…e5. Your move" (the heard span first), and `drill-status` still reads exactly "Your move".
- [ ] Playwright: on a line that opens with a replay, after the take-over the heard span names the last opponent move; in Punish it names the mistake ("…?").
- [ ] Playwright (`e2e/bots.spec.ts`, scripted engine): after the bot's reply a hidden live region names it.
- [ ] Every existing `drill-status` assertion passes unchanged.
- [ ] Playwright: `#/credits` shows the page with each entry and its link; the landing footer's "Credits" link opens it; `document.title` is "Credits · chesster"; axe passes on it.
- [ ] Vitest: `parseRoute('#/credits')` → `{ name: 'credits' }` (`src/route.test.ts`).
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5315 npm run e2e` green.

## Files likely touched

`src/components/PracticePanel.tsx`, `src/components/GamePanel.tsx`, `src/components/CreditsPage.tsx` (new), `src/route.ts` (+ test), `src/Root.tsx`, `src/landing/StoryBelowFold.tsx`, `src/App.css`, `e2e/app.spec.ts`, `e2e/bots.spec.ts`.

## As built

Branch `feat/ui-ux-15`. Shots (`npm run shots` screens at 1440×900, 1366×650, 1100×800, 390×844): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/15/before/` (`landing-full-*`, `practice-*`, `bot-game-*`, and `footer-1440.png` / `footer-390.png` cut from the landing), AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/15/after/` (`credits-*`, a new screen; `landing-full-*`; the footer cuts; `practice-*` and `bot-game-*` look as before: the new text is visually hidden). The footer cuts come from `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/15/scripts/crop-footer.mjs`.

### The opponent's move, read out (3.6)

- **The sentence** is the pure `heardMove(sans, you, { mistakeAt? })` in `src/practice/heard.ts` (Vitest `heard.test.ts`): "Black played 2…Nc6." with `moveLabel`'s number and the side in full; "White played 4.Nxe5?" (the question mark in place of the full stop) when the last ply is `mistakeAt`; empty before any move or when the last move was yours. Both panels use it.
- **Practice** (`PracticePanel.tsx`): `practice-live` now holds `<span data-testid="practice-heard">`, then a space (only when it has text), then `drill-status`, then `practice-result` as before. The span reads `heardMove` whenever it is your move (`who === 'you'`), so it covers the reply, the fork's new reply and the hand-over after a replay alike; in Punish `mistakeAt` is `drill.trunk.length` (the mistake is the ply after the punish drill's moves). Empty otherwise (the opponent to move, a replay, a complete line, a stop). `drill-status` keeps every title, so no existing assertion changed.
- **The bot game** (`GamePanel.tsx`): ticket 11 had not merged, so the panel gets its own `<p class="visually-hidden" role="status" data-testid="game-live">` at the end of its aside, holding only `<span data-testid="game-heard">`: the bot's last move once it has moved in this game (`moves.length > startMoves.length`), empty after your move. The visible `game-status` h2 is unchanged. Whichever of 11 and 15 lands second moves the span into 11's hidden region if 11 adds one.
- **Tests**: `e2e/app.spec.ts` "screen readers hear the opponent's move" (1.e4 by hand → `practice-live` reads "Black played 1…e5. Your move", the heard span first, `drill-status` exactly "Your move"; nothing while Black replies; "Black played 1…e5. Not quite" after a wrong try; as Black in the Sicilian "White played 1.e4. Your move"), "screen readers hear the take-over" (Line 2 under reduced motion opens on the hand-over; the span names the last move Black played), and two lines in "Punish mode still drills a leaf mistake" ("Black played 8…Nb4? Punish it"). `e2e/bots.spec.ts` "screen readers hear the bot's move" (a scripted engine answers `go movetime` with a legal move; the hidden region names it and is 1px wide).

### The Credits page (3.7)

- **Route**: `{ name: 'credits' }` in `Route`, `parseRoute('#/credits')` (exact segment; `src/route.test.ts`), `pageTitle` → "Credits · chesster" (`src/title.test.ts`), and `Root` renders `CreditsPage`.
- **The page** (`src/components/CreditsPage.tsx`, `simple-page` with `SiteHeader current={null}`): H1 "Credits", then six groups (Pieces, Fonts, Engine, Sounds, Opening data, Libraries), each an eyebrow (`type-eyebrow`) over an ink rule, then one hairline row per credit: the name (a link to its source, new tab) over who made it (muted 13) | what it is for | its licence (muted 13, right-aligned). The three columns are `4fr 4fr 3fr` in every row, so they line up from group to group; a licence list breaks only between licences (`.credits-licence-id` nowrap). At ≤ 760px a row is name and licence on one line, then the use, then who made it. Links are ink with a 1px `--border-strong` underline, accent on hover. No description lines, no boxes. CSS: the Credits block after `.simple-page-body p` in `src/App.css`.
- **The rows**, each licence checked against the package's `license` field and its LICENSE's copyright holder, or the source's own page:
  - cburnett · Colin M.L. Burnett · every board · "BSD, GPL-2.0+, GFDL-1.2+ or CC BY-SA 3.0" (Wikimedia Commons lists the four and says "You may select the license of your choice") · Commons' "SVG chess pieces" category.
  - Inter · The Inter Project Authors · text, via Fontsource · SIL OFL 1.1; Instrument Serif · The Instrument Serif Project Authors · titles, via Fontsource · SIL OFL 1.1 · their Fontsource pages.
  - Stockfish 19 · The Stockfish developers, Nathan Rugg · bot games, analysis and evals · GPL-3.0 linking `/engine/Copying.txt` (served by `scripts/prepare-engine.ts`) · the name links `ENGINE_SOURCE_URL`.
  - Board sounds · made in the app with Web Audio · "No recordings" · no link.
  - Lichess opening explorer · Lichess · the trees and their numbers · CC0 · database.lichess.org ("Database exports are released under the Creative Commons CC0 license"); Opening names · Lichess · opening and line names · CC0 · lichess-org/chess-openings.
  - React (Meta Platforms, Inc., MIT), chess.js (Jeff Hlywa, BSD-2-Clause), react-chessboard (Ryan Gregory, MIT), React Flow (webkid GmbH, MIT), three.js (three.js authors, MIT), Supabase JS (Supabase, MIT).
- **Reached** from the landing footer's `footer-links`: Openings · Credits · © 2026. The game screen's `game-licence` line stays.
- **Tests**: `e2e/credits.spec.ts` (every group and row with its licence and link, the engine's Copying.txt link, the title, no header link marked current; the footer link opens it; no sideways scroll at 390). `e2e/screens.ts` gains a `credits` screen, so axe (`e2e/a11y.spec.ts`) and `npm run shots` cover it.

### Two-way doors decided here

1. **The heard move stays through a wrong try**: it is still the move you answer, so the region reads "Black played 1…e5. Not quite" (a polite region re-reads its whole text when the status changes).
2. **One rule for "after an opponent's ply"**: your move and the last ply the opponent's. It needs no case for the fork or the replay, and a punish adds only the "?".
3. **The bot game hears only the bot's moves in this game**, not the book's last move at the start (Practice already said it), and keeps the last one until you move (also after a mate by the bot).
4. **Names link, licences don't** (except the engine's, which links the licence text the app serves): one link a row is enough, and GPL-3.0 needs its text at hand.
5. **Links in ink with a quiet underline**, not the app's accent: thirteen blue names read as a link farm on a calm page.
6. **Who made it** is on every row (from each LICENSE's copyright line), the point of a credits page; the ticket's row had name, use, licence and link.
7. **Fonts link their Fontsource pages** (what the app ships), which credit the font projects.
8. **An "Opening names" row** (lichess-org/chess-openings, CC0): the names on every node come from the explorer's `opening` field, which that list feeds. The masters explorer is not listed: ticket 25 has not landed (it adds the row).
9. **The Sounds row** describes the synthesised sounds of decisions #7, which ticket 13 builds; at this commit the app plays no sound yet. The pass ships as a whole, so the row is there now; ticket 13 (or 29) checks it still holds, and ticket 26 adds its two piece sets under Pieces.
10. **Not linked from Profile** (the critic's other suggestion): the ticket names the footer only, and Profile is ticket 10's page.
11. **e2e hardcodes the engine's source URL**: `tsconfig.tools.json` has no DOM lib, so `e2e/` can't import `src/game/engine.ts`.

### Checks

After merging `feat/ui-ux` (tickets 09, 10 and 16 in): `npm run lint` clean, `npm test` 86 files / 3050 passed, `npm run build` green. Playwright on port 5315: `e2e/app.spec.ts`, `practice-result`, `bots`, `credits`, `landing`, `header` and `a11y` before the merge, 165 of 166 passed; the one failure, "branch replay: cancel and replay" (Explore, untouched here, a 300 ms `IMMEDIATE` assertion), failed under a load average of 25 to 35 from the other tickets' suites and passed alone three times running (load). After the merge: `credits`, `bots`, `practice-result`, `daily-loop` and `a11y` 47 passed; the Practice, Punish, replay, header, landing and navigation tests of `app.spec.ts` with `header` and `landing` 59 passed. The merge's one conflict was `e2e/screens.ts` (ticket 10's `profile-new` and this ticket's `credits` screen side by side): both kept.

### Merge into feat/ui-ux

Ticket 11 landed first, so the merge (a59968b) moved the heard span into 11's hidden region: `game-live` (role status, visually hidden, at the shell's end) now holds `game-heard`, a space when it has text, then the turn in its own `<span data-testid="game-turn">` (as `drill-status` sits in `practice-live`), and this branch's separate paragraph is gone. Ticket 11's "Your move" assertions (`e2e/bots.spec.ts`, `e2e/screens.ts`) read `game-turn`; its turn test also checks the region reads "Black played … Your move". This ticket's bot test was rewritten on 11's scripted bot (the visible "Your move" status it waited for no longer exists). After the merge: lint, `npm test` (87 files, 3056 passed) and build green; Playwright `bots`, `credits`, `side-mark` (16), axe on the bot-game, credits and Practice screens (6), and `app.spec.ts`'s screen-reader, Play on and Punish tests (8) pass.

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
