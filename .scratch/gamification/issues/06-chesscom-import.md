# 06: Your games from Chess.com

**What to build:** The Your games import works from Chess.com too: a Lichess / Chess.com switch beside the username, the public monthly archives read from the browser (no login), the same matcher and report. See the spec: "Your games" (Chess.com was out of scope until David asked on 2026-10-06).

**Blocked by:** 02

**Status:** ready-for-agent

- [x] **Client** (`src/games/chesscom.ts`): the archives list, then the newest months until 100 new games or none left (at most 12 months); rated blitz, rapid and classical games of standard chess; PGN → standard UCI with chess.js; your side and rating from the players; the result from the result codes (win / draw codes / everything else a loss); ids `chesscom-<game id>`; 404 → "No Chess.com player called X", anything else → "Chess.com didn’t answer, try again in a minute". A re-import skips the ids already stored.
- [x] **Record (v1, defaults):** `chesscom: { username, importedAt } | null`; game `source` may be `'chesscom'`; Forget works per account.
- [x] **Progress page:** a Lichess / Chess.com switch above the username field (the placeholder follows), one Import button, a Forget button per remembered account; the reports mix both sources.
- [x] **Tests:** unit (parsing, filtering, results, archive walking, errors), e2e with `page.route` stubs for the archives and month URLs.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
