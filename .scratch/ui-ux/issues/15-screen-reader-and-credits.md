# 15: Screen readers hear the moves; a Credits page

Status: ready-for-agent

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

(to fill in)
