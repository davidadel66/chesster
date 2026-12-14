# 24: Board extras: type a move, Analyse, right-click marks

Status: done (merged into master at 2a03eaa)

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

Branch `feat/ui-ux-24`. Shots: BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/24/before/`, AFTER `.../built/24/after/` (script `.../built/24/extras.shots.ts`, `SHOTS=before|after npx playwright test -c .../built/24/playwright.config.ts extras`, reduced motion): Practice at your first move, after a line, and (after only) the field open with "Nf3", a wrong typed move, an illegal entry, rings and arrows, and the "?" sheet, at 1440×900, 1366×650, 820×900, 390×844 and 360×740; Explore at the same sizes, with (after only) a ring and two arrows; the bot game at 1440×900 and 390×844 while it's on, with the field open (after only), and once you resign; a dark Practice at 1440×900 with marks and the field. `.../built/24/measure.shots.ts` measured the foot at 1366×650 and the phone bar at 360–430px.

### Type a move with "/" (8.2)

- **`src/practice/typedMove.ts`** (pure, `typedMove.test.ts`): `parseTypedMove(fen, text)` → `{ uci }` | `{ error: 'illegal' | 'ambiguous' | 'empty' }`. Trailing `+ # ! ?` are dropped; nothing left is `empty`. Then, read structurally against chess.js's legal moves: castling (`O-O`, `0-0`, `o-o`; a third part for long), UCI (`e2e4`, `e7e8q`), or SAN by its parts (the piece, the from-file and/or rank, an optional `x`, the target, a promotion's piece as `=Q` or the letter alone in either case). The text is read as typed, then (if it starts with a lower-case n/b/r/q/k) with that letter as the piece: the first reading that names any legal move decides, so "bxc3" is the b-pawn's capture when the pawn can make it and the bishop's when only it can, while "Bxc3" is never a pawn's. More than one move named (two knights for "Nd2", a promotion with no piece) is `ambiguous`.
- **`src/components/TypedMove.tsx`**: an `<input>` (`aria-label="Type a move"`, placeholder "e.g. Nf3", `autoFocus`, no autocomplete/capitalise/correct/spellcheck, `enterKeyHint="go"`). Enter: a move it names goes to `onMove`; otherwise the field stays, `aria-invalid` until the text changes, and shakes (two keyframe names alternate, so every refusal shakes again; none under reduced motion). Escape closes it and gives focus back to what had it; a blur closes it too.
- **Practice** (`PracticePanel`): `typingAt`, the ply "/" opened the field at; it shows while that is the ply, it's your move and a line is in play (so a move played any way, the replay, the reply or a stop hides it). "/" goes through `isShortcut` (the ticket-17 filter: never inside a field, a dialog or a menu, nor with a piece in keyboard focus) and is `preventDefault`ed, so it isn't typed into the field it opens. The drop's path is now `tryMove(uci)` (the old `submit(from, to)` computes the auto-queen and calls it): a typed move is a try like a drop or a click: it flashes the target, climbs the ladder, records once, counts toward the line's result. The field closes on any legal move, so a wrong one's slip line shows. The foot's left slot became a `footLeft` const; with the field open it is `<TypedMove/>` then `footLeft`.
- **The bot game** (`GamePanel`): the same field, "/" on your move (its own window listener through `isShortcut`), `tryMove(uci)` shared with drops and clicks, the slot's content beside it.
- **CSS** (`App.css`): `.typed-move`, a 10ch field, 16px/600 like the cue, no box: a 1px `--border-strong` rule, 2px `--accent` while focused (the padding gives the pixel back), `--danger` while refused; `.practice-foot-left:has(> .typed-move)` lays the field and the slot's line out as a wrapping row (baseline-aligned), so on a phone the line drops under the field.

### Analyse on Lichess (8.3)

- `lichessAnalysisUrl(fen, side)` in `src/game/score.ts` (beside `lichessUrl`): `https://lichess.org/analysis/<FEN, spaces as _>?color=<side>`, nothing else.
- **Explore**: a seventh step icon, `step-analyse`, a link (`target="_blank" rel="noopener noreferrer"`, `aria-label` and `title` "Analyse on Lichess") with a magnifying glass (`StepIcon kind="analyse"`), for the board's position at the cursor, from the side at the board's bottom (so a flipped board opens flipped). `.step-buttons` has seven columns and styles its link as its buttons.
- **Practice**: after a line, in Lines, between Play on and Next, a quiet text link "Analyse" (`practice-analyse`) on the line's last position, from your side. Not there while a move is asked (the acceptance's check runs before every move of a line).
- **The bot game**: once it is over (mate, draw or Resign), "Analyse" (`game-analyse`) beside "Play this on Lichess", on the game's last position.

### Right-click rings and mark colours (8.7)

- **`src/components/boardMarks.ts`** (`boardMarks.test.ts`): `markColour(keys)`: none green, Shift or Ctrl red, Alt or Meta blue, read Alt, Shift, Ctrl, Meta in react-chessboard's order so a ring and an arrow drawn with the same keys match; `toggleRing(rings, square, colour)`: rings it, takes a ring of that colour off, recolours another; `ringLayers(rings)`: a ring image per square (`radial-gradient(circle closest-side, …)` at 86–97%, outside the capture ring's 80–95%), so it sits over the tints and dots and beside the hint's ring (a shadow) without wiping either; `markArrowColours(read?)`: react-chessboard's `colors` (`default`, `shift`, `ctrl`, `alt`, `meta`) from the `--mark-*` tokens as the page computes them, with the light values as fallbacks. `cssToken` moved here from `replyOptions.ts`, which imports it.
- **`Board`** (`StudyBoard.tsx`), so every board you can point at has them (Practice, Explore, the bot game, Masters) and the inert display boards don't: `useRings` keeps `{ fen, rings }`; a ring shows only while the board shows that FEN (the next position has none, no effect), a right button down and up on one square toggles one in the keys' colour, a left mouse-down clears them (as react-chessboard clears its arrows). Its `squareStyles` are the caller's with the rings painted over (`paintSquares`). It also sets every board's `arrowOptions`: opaque paths whose colour carries the alpha, 1/6 of a square wide (Explore's old `ARROW_OPTIONS`, moved here; Explore passes none now), and the mark colours, read when the board renders (SVG attributes can't read a token). A caller's `arrowOptions` may be partial and wins.
- **Tokens** (`:root`): `--mark-green` `rgba(21, 120, 27, 0.75)`, `--mark-red` `rgba(136, 32, 32, 0.75)`, `--mark-blue` `rgba(0, 48, 136, 0.75)` (Lichess's brushes at 75%). No dark override: the board squares barely change in the dark theme (shot `dark-practice-1440x900.png`).

### The "?" sheet

`src/keys.ts`: Practice gains `/` · Type a move (after Next line); the bot game `/` · Type a move before M; Explore, Practice, the bot game and Masters end with Right-click · Mark square, Right-drag · Draw arrow (Explore had it), Shift Alt · Red, blue.

### Other screens

- **Practice's foot at a line's end on short windows**: the result and five actions (Why, Review, Play on, Analyse, Next) need about 445px; at 1366×650 the foot is 406px, so it wraps the way ticket 02 made it wrap when a row is too narrow: the result on its row, the actions flush right on the next, both in view. Not even an icon would have kept one row there (measured: 276px for the actions beside "8 of 8 clean"; with an icon they'd take 278). `practice-result.spec.ts`'s one-row test now runs at 1366×768 (where they fit) and a new one checks the wrap at 1366×650.
- **The phone bar** (ticket 19): on a touch screen the five keep one row from 360px up (the ↵ is hidden there). In a window 381–400px wide with a mouse, Next's ↵ pushed "Play on" and "Next" to two lines, so ticket 19's closer-buttons rule (≤ 380px) also applies at ≤ 400px with a fine pointer.
- `e2e/screens.ts`: `practice-typed` (the field refused "Nf9", a ring on e4), so axe and `npm run shots` cover it.

### Tests

- `src/practice/typedMove.test.ts` (12): e4; Nf3 and nf3; exd5; bxc3 vs Bxc3 with both, bxc3 for the bishop alone, Bxc3 never a pawn's; O-O, 0-0, O-O-O illegal and legal, 0-0-0; e8=Q, e8N, e8=r, e8 ambiguous; e2e4, g1f3, e7e8q, e2e5 illegal; Qh5+, qh5+!?, Qh5#; illegal e5, Nf6, "hello"; Nd2 ambiguous, Nbd2, nfd2; empty and blank.
- `src/game/score.test.ts` (+1): the analysis link for White (the Italian after 3.Bc4) and Black (the Sicilian after 1…c5).
- `src/components/boardMarks.test.ts` (+4): the colours by keys (and both keys); toggling (on, off, recolour, immutable); ring layers over the last move's tint, beside the hint's shadow, over a dot; the arrow colours from tokens and the fallbacks.
- `e2e/board-extras.spec.ts` (new, 7): Explore's marks (e4 ringed green and unringed; Alt rings c4 blue over the last move's tint; Shift + right-drag d2–d4 in `--mark-red`'s colour; a plain right-drag green and no ring where it started; the next step clears ring and arrows); Explore's Analyse (the root's FEN with `_`, `color=white`, `_blank`, `noopener noreferrer`, among the step icons; it follows a step back); Practice's Analyse (none before each move of the line; after it, the final FEN; the foot reads Why, Review, Play on, Analyse, Next); the bot game's Analyse (none while on; after Resign, the last FEN; Play this on Lichess, Analyse, Back); type a move in Practice on 1.e4 (New: "/" focuses the field, the "/" not typed; "/" inside it is a character; "Nf9" refused, still focused, `aria-invalid`, nothing played; typing clears the mark; Escape closes it and nothing moved; "h4" is a wrong try: struck, "not quite", status "Not quite", e4 ringed by the move rung; "e4" plays, slipped in This line, the reply comes); "/" does nothing during the reply, then "nf3" plays 2.Nf3; the bot game ("/" then "a3" plays 9.a3).
- `e2e/keys.spec.ts`: the four sheets' rows (Explore, Practice, the bot game, Masters) with the new rows.
- `e2e/practice-result.spec.ts`: the one-row test at 1366×768, the wrap at 1366×650 (above).

### Two-way doors decided here

- **Rings live in `Board`**, not in each panel's state (the ticket's sketch): one implementation for Practice, Explore, the bot game and Masters, and the display boards are inert anyway. They belong to a FEN rather than being cleared by an effect.
- **A right-click is the right button down and up on one square**, not react-chessboard's `onSquareRightClick`: on a Mac the context-menu event fires as the button goes down, so every right-drag would also have ringed its first square.
- **A left click clears the rings**, as react-chessboard clears its arrows and Lichess clears both. A wrong try doesn't change the position, so the marks stay through it.
- **Three colours**, no yellow for two keys (Lichess has one): Shift+Alt is blue, as react-chessboard draws its arrow.
- **Every board's arrows are opaque with the alpha in the colour, 1/6 square wide**: Explore's old overrides moved into `Board`, so your arrows look the same on every board and the replies' arrows are unchanged.
- **The field sits beside the slot's line, not over it**: the cue (a New move's, or the one a wrong try brings) and the slip stay readable while you type. It closes after any legal move so the slip of a wrong one shows; "/" opens it again.
- **A typed move takes the drop's path exactly** (`tryMove`), including a click's knock as the move is made (the piece still slides: it wasn't dragged).
- **The parser**: a promotion with no piece named is ambiguous (no auto-queen for a typed move, unlike a drop); `x` is optional; "Kg1" also castles (structural reading); no move numbers ("1.e4" is illegal).
- **Analyse sides**: Explore uses the board's bottom side (a flipped board opens flipped on Lichess); Practice and the game use yours.
- **Practice's Analyse is Lines only**, with Review and Play on (the ticket's "after a line"); a finished punish has none.
- **The foot wraps at 1366×650** (above) rather than Analyse being an icon or living elsewhere.
- **The sheet's words**: "Mark square", "Draw arrow", "Red, blue" for Shift and Alt (as "Back, forward" for ← →), "Type a move" (the ticket's three words).
- **No "/" in Masters**: the ticket names Practice and the bot game; Masters (built later) has the marks through `Board` and lists them.

### Checks

- Before the merge: `npm run lint` clean; `npm test` 102 files, 3310 passed (3 skipped); `npm run build` green. `E2E_PORT=5324 CI=1 npx playwright test` on `board-extras`, `keys`, `board`, `a11y`, `dark`, `practice-result`, `bots`, `masters`, `sound`, `settings`, `explore-sizes`: 147 passed, 1 failed (the one-row test at 1366×650, see above; fixed and passing since); `app`, `header`, `daily-loop`, `next-opening`, `chapters`, `side-mark`, `tally`: 151 passed.
- After merging `feat/ui-ux` (ticket 19, phone Practice: the foot's actions became a bottom bar on phones, hence the closer buttons at ≤ 400px with a mouse): `npm run lint` clean; `npm test` 102 files, 3310 passed (3 skipped); `npm run build` green; `E2E_PORT=5324 CI=1 npx playwright test` on `board-extras`, `phone-practice`, `keys`, `practice-result`, `a11y`, `dark`, `bots`, `masters`, `board`, `sound`, `settings`, `loading`, `explore-sizes`: 174 passed. The full suite was not run (the workflow runs the touched specs only).

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
