# 07: The game review popup, and a wider progress page

**What to build:** A hotspot's "Show game" opens a popup with the game as it went beside the line as it should have gone, both steppable on mini boards, with the taught move's note and a link to the game; the progress page becomes a two-column dashboard (openings left, your games right) so there is less empty space and scrolling. Asked by David on 2026-10-07.

**Blocked by:** 02, 06

**Status:** ready-for-agent

- [x] **Imported games keep their moves** (summary `moves`, as bot games do), so a game can be replayed; games imported before this show "Forget and import again to see this game's moves".
- [x] **Hotspots list their games** (`gameIds`, newest first) so the popup can step through "Game 1 of n".
- [x] **GameReview dialog** (`src/components/GameReview.tsx`): a native `<dialog>`; left "What happened": a mini board and the game's moves with the move you played marked; right "How it should go": a mini board, the taught line to its main-line leaf with the taught move marked, and the taught move's note; clicking a move steps either board; ‹ › through the games at that hotspot; Practise this line and Open the game (Lichess / Chess.com) links; Close and Escape.
- [x] **Layout:** `#/progress` at 1180px wide: Today and Due, then openings and Reset on the left, Your games on the right; stacked under 960px.
- [x] **Tests:** unit (hotspot game ids, imported moves kept); e2e (the popup from the stubbed Lichess hotspot: both lists, the marks, the picker, close).
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
