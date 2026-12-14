# 24: Board extras: type a move, Analyse, right-click marks

Status: ready-for-agent

Blocked by: 12 (board marks on the square styles), 17 (the shared key filter and the "?" sheet)

Size: M

E2E port: 5324 (`E2E_PORT=5324 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 34; Solution 6).
- Plan item 8 (owner calls, approved: `decisions.md` Owner's answers): "type a move with '/' (medium, M) · Analyse on Lichess link (low, S) · right-click circles and arrow colours (low, S)".
- `research.json` competitors 8 (Analyse: Lichess opens any FEN at `lichess.org/analysis/<FEN>`; keep it off the board during a try so it can't look up the answer), competitors 10 (right-click: Lichess's circles and modifier colours; chessground is GPL-3.0, so don't switch; react-chessboard 5.12.1 has `arrowOptions.colors` per modifier and `onSquareRightClick`, but no circles), and the typed-move finding in the competitors report (Lichess's keyboard input).
- Out of Scope: premoves; "snap arrows to valid moves" as a setting.
- Privacy: the Analyse link carries only the position (FEN) and the side; nothing about the user.

## What to build

### Type a move with "/" (8.2)

- A pure parser, e.g. `src/practice/typedMove.ts` (Vitest): `parseTypedMove(fen, text)` → `{ uci }` | `{ error: 'illegal' | 'ambiguous' | 'empty' }`. Accepts SAN with or without `+`/`#`/`!`/`?`, lower-case piece letters where unambiguous ("nf3" → Nf3; but "b" stays a pawn file: `bxc3` vs `Bxc3` resolved by legality), `0-0` / `O-O` / `0-0-0`, and UCI (`e2e4`, `e7e8q`); promotion by `=Q` or a trailing letter.
- **Where**: Practice and the bot game, on your move only (Explore's board isn't draggable, `allowDragging: false`). "/" (through `ignoreKey` from ticket 17) opens a small text field over the foot's left slot (or under the board below 1100px), focused, with `aria-label="Type a move"`; Enter submits through the same path as a drop (`submit` in `PracticePanel.tsx:332-358`, so a typed try counts as a try, flashes, climbs the ladder and records exactly like a dropped one; in the bot game, the same as a drop); Escape closes it; an illegal or ambiguous entry shakes the field and keeps it open (no text beyond the field's placeholder "e.g. Nf3").
- Listed in the "?" sheet (ticket 17) as "/ · Type a move".

### "Analyse" on Lichess (8.3)

- A pure helper beside `lichessUrl` (`src/game/score.ts:102-104`, which opens play against the computer): `lichessAnalysisUrl(fen, side)` → `` `https://lichess.org/analysis/${fen.replaceAll(' ', '_')}?color=${side}` `` (Vitest: spaces to `_`, the side).
- **Explore**: an "Analyse" icon link among the step icons (`ExplorePanel.tsx:179-232`), `target="_blank" rel="noopener noreferrer"`, `aria-label="Analyse on Lichess"`, for the board's position.
- **Practice**: after a line (beside Review / Play on / Next) as a quiet text link "Analyse", for the line's final position; never while a try is pending (so it can't look up the answer). The bot game: after the game, beside "Play this on Lichess".

### Right-click circles and arrow colours (8.7)

- **Circles**: `onSquareRightClick` toggles a ring on a square (kept in the panel's state as a set, cleared on the next move or position change), drawn as a `boxShadow: inset` ring or a `backgroundImage` ring on `squareStyles` (layering per ticket 12: it must not wipe the last move, the dots or the hint ring; if `boxShadow` collides with the hint `RING`, use `backgroundImage`). Practice, Explore and the bot game; not on display boards (they are `inert`).
- **Arrow colours**: `arrowOptions.colors` (react-chessboard 5.12.1 picks `alt`, then `shift`, then `ctrl`, then `meta`, else `default`; `node_modules/react-chessboard/dist/index.esm.js:5027-5040`) set from tokens: `--mark-green` (default), `--mark-red` (Shift or Ctrl), `--mark-blue` (Alt or Meta). SVG attributes can't read CSS variables (the reason `replyOptions.ts:45-51` mirrors tokens), so read the computed values when the board's options are built. Explore keeps its `ARROW_OPTIONS` overrides (`ExplorePanel.tsx:22`) on top. Circles take the same colours by the same modifiers.
- Listed in the "?" sheet: "Right-click · Circle", "Right-drag · Arrow", "Shift / Alt · Colour".

## Acceptance criteria

- [ ] Vitest (`typedMove.test.ts`): `e4`, `Nf3`, `nf3`, `exd5`, `bxc3` vs `Bxc3` in a position with both, `O-O` and `0-0`, `e8=Q` and `e7e8q`, `Qh5+`, an illegal move, an ambiguous `Nd2` with two knights, empty.
- [ ] Vitest: `lichessAnalysisUrl` for White and Black.
- [ ] Playwright (Practice, a New move): "/" opens the field focused; typing the taught move and Enter plays it as a correct try; a wrong legal move counts as a wrong try (struck, "not quite"); an illegal entry keeps the field open; Escape closes it; "/" typed inside the field doesn't reopen anything.
- [ ] Playwright (Explore): the Analyse link's `href` is `https://lichess.org/analysis/<fen with _>?color=white` for the Italian's root position and opens in a new tab (`target=_blank`).
- [ ] Playwright (Practice): no Analyse link while a move is asked; after a line, it is there with the final position.
- [ ] Playwright: right-clicking e4 in Explore rings it; again removes it; Shift + right-drag draws an arrow in the red token's colour; the next step clears the rings.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5324 npm run e2e` green.

## Files likely touched

`src/practice/typedMove.ts` (+ test), `src/components/TypedMove.tsx` (new), `src/game/score.ts` (+ test), `src/components/PracticePanel.tsx`, `src/components/PracticeFoot.tsx`, `src/components/ExplorePanel.tsx`, `src/components/GamePanel.tsx`, `src/components/StudyBoard.tsx`, `src/components/KeysSheet.tsx`, `src/App.css`, `e2e/board-extras.spec.ts` (new).

## As built

(to fill in)
