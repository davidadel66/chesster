# 17: Opening switcher and shortcuts

Status: done (merged into master at 2a03eaa)

Blocked by: 14 (the study header's end slot with the gear, and M)

Size: M

E2E port: 5317 (`E2E_PORT=5317 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 28; Solution 4).
- Plan item 4.3 (holds: the h1 is plain text; due counts per opening come from the index without trees; a popover with keyboard handling, focus return and outside-click close).
- Plan item 4.4 with its note (holds: Explore's window handler has no target filter, unlike Practice's at `PracticePanel.tsx:268`; the shared filter must also skip a focused piece: dnd-kit draggables are `role="button"` divs, which `closest('button, a, …')` misses, and keyboard moves use Space and the arrows).
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/competitors/shots/lichess-analysis-help.png`; `research.json` critic 11, critic 17, competitors 5.

## What to build

### The opening switcher (4.3)

- The study header's `<h1>{config.name}</h1>` (`src/App.tsx:296`) becomes a menu button (the h1 keeps the name as its text: `e2e/app.spec.ts:3465-3476` checks the side chip sits beside it and outside it). It opens a popover (the one overlay style) listing every available opening in two groups, "White" and "Black" (`OPENINGS` / `AVAILABLE` from `src/openings.ts`), each with its due count (`dueCount(progress, id, now)`, from the index, no trees; omitted when 0), the current one marked.
- A pick goes to that opening in the same mode: `learnHash(id)` from Explore, `learnHash(id, undefined, 'practice')` from Practice (and from a bot game, Practice).
- Keyboard: Enter/Space opens; ↑/↓ move; Enter picks; Escape closes and returns focus; a click outside closes. Under 760px it still fits (ticket 19 later moves things in the phone Practice header).
- `App` needs the record's due counts: it already receives `progress`.

### The "?" sheet and H/S/F/M (4.4)

- **One shared key filter**, e.g. `src/keys.ts` (pure, Vitest with plain objects): `ignoreKey(e)` true when a modifier (Ctrl, Meta, Alt) is held, or the target is (or is inside) an input, select, textarea, `[contenteditable]`, a button, a link, or a board piece (`[aria-roledescription="draggable"]`, react-chessboard's dnd-kit pieces, and their square). Every window key handler uses it: Explore's (`ExplorePanel.tsx:86-99`, unfiltered today), Practice's three (`PracticePanel.tsx:264-274`, `:302-311`, `:314-321`; Escape keeps working everywhere it does today), M from ticket 14, and the new keys.
- **Keys**: H = Hint (the next rung; Practice, while the button is shown); S = Skip (Practice, while Skip is shown); F = flip the board (Explore: a local orientation toggle, with a flip icon among the step icons, `ExplorePanel.tsx:179-232`); M = sound on/off (study pages; from ticket 14). Never fire while a piece is focused or being moved with the keyboard.
- **"?"** opens a small sheet (a `<dialog>` in the one overlay style) listing only the current screen's keys in two columns, key and a two-word action: Explore (← → Home End, F, M, "Right-drag: arrow"), Practice (Space/Enter/→ skip the replay, Enter next, Esc close the note, H, S, M), the bot game (M). Escape or "?" closes it and returns focus. No description text.

## Acceptance criteria

- [ ] Vitest (`src/keys.test.ts`): `ignoreKey` for an input, a textarea, a button, a link, a contenteditable, a piece (`aria-roledescription="draggable"`), a modifier key, and the body (not ignored).
- [ ] Playwright: the study h1 opens the switcher; it lists White and Black openings with due counts from a seeded record; picking the Ruy Lopez from Practice opens `#/learn/ruy-lopez?mode=practice` in Practice; from Explore it opens Explore; Escape returns focus to the h1.
- [ ] Playwright (Practice, a New move): H shows the move (the hint rung); S skips the line; with focus on a piece, H and S do nothing.
- [ ] Playwright (Explore): → steps forward with focus on the body, and does nothing while a reply button is focused (it activates the button instead); F flips the board (the a1 square moves to the top) and back.
- [ ] Playwright: "?" opens the sheet with the current screen's keys; Escape closes it.
- [ ] Existing key tests (skip the replay with Space/Enter/→, Enter next, Escape closes the note) green.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5317 npm run e2e` green.

## Files likely touched

`src/keys.ts` (+ test), `src/components/OpeningSwitcher.tsx` (new), `src/components/KeysSheet.tsx` (new), `src/App.tsx`, `src/components/ExplorePanel.tsx`, `src/components/PracticePanel.tsx`, `src/components/StepIcon.tsx`, `src/App.css`, `e2e/app.spec.ts` or a new `e2e/keys.spec.ts`.

## As built

Branch `feat/ui-ux-17`. Shots: BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/17/before/`, AFTER `.../built/17/after/` (script `.../built/17/keys.shots.ts`, `SHOTS=before|after npx playwright test -c .../built/17/playwright.config.ts keys`, reduced motion, a seeded record with moves due in the Ruy Lopez and the Sicilian): Practice, Explore and the Scandinavian (Practice, the longest name) at 1440×900, 1100×800, 820×900 and 390×844; the bot game at 1440 and 390; (after only) the switcher open on Practice and Explore, Explore flipped, and the "?" sheet on Explore, Practice and the bot game at each size. The header's fit was measured by `.../built/17/measure.shots.ts` (1100–1180px, 1- and 120-day streaks).

### What exists

- **`src/keys.ts`** (`keys.test.ts`): the one key filter and the sheets' rows.
  - `ignoreKey(e, clicked?)`: a key is the page's unless what has focus uses it. Ignored: with Ctrl, Cmd or Alt (not Shift: "?" is Shift+/); in an input, select, textarea or contenteditable (every key); inside a `<dialog>` or a `role="menu"` (they have keys of their own: the sheet, the switcher); on a focused button or link, Space and Enter always (they press it) and the arrows, Home and End when it was focused from the keyboard; on a piece (`[aria-roledescription="draggable"]`) or inside a square (`[data-square]`), Space and Enter always, and every key but Escape when it was focused from the keyboard (it may be mid-move). Letters are never a button's. Walks the ancestors, so it reads plain objects (`tagName`, `parentElement`, `isContentEditable`, `getAttribute`) in the test.
  - `isShortcut(e, key)`: a one-key shortcut (h, s, f, m, ?): either case, not a key repeat, passed by the filter.
  - `SCREEN_KEYS`: the rows per screen (`explore`, `practice`, `game`, `masters`), keys and a two-word action; `Right-drag` is marked a mouse gesture.
- **`src/focusOrigin.ts`**: `trackFocusOrigin(document)` (called once in `main.tsx`) and `focusedByClick()`, the element a click focused, while it keeps focus and until Space or Enter on it (the keyboard taking it over). Read at `focusin` (a click's focus doesn't match `:focus-visible`, a Tab's or a script's after a key does); at a keydown itself `:focus-visible` can't tell, since Chrome turns it on for the focused element before any handler runs. `ignoreKey` takes it as its default `clicked`.
- **Every study window key handler goes through the filter**: Explore's ← → Home End (unfiltered before) and F; Practice's three (skip the replay with Space/Enter/→, Enter next or a stop's action, Escape closes the note: Escape now waits only inside a dialog or menu, a field, or with Ctrl/Cmd/Alt); H and S (new, `PracticePanel`); M (`SettingsGear`, its own `typing` filter removed); Masters' Enter (Next game) and S (new, `GuessPanel`); the sheet's "?". Not the gallery's ←/→ (not a study page) nor the popovers' document-level Escape.
- **Keys**: H = Hint's next rung, while Hint is shown and enabled (Practice, Lines and Punish); S = Skip while Skip is shown (Practice), and Skip in Masters while it can be pressed; F = flip (Explore only); M = sound (unchanged, ticket 14).
- **Flip (Explore)**: App holds `flipped` (not saved; kept while you move through the tree and across Explore ↔ Practice, reset per opening since App remounts per route); `ExplorePanel` gets `flipped` / `onFlip`. The board, its coordinates and the eval bar turn round (the bar fills the bottom side's colour, `data-orientation`), and the material rows swap so the top row is the side at the board's top. A sixth step icon, `step-flip` (`StepIcon kind="flip"`: an arrow up beside an arrow down), `aria-pressed`, in the accent while flipped. Practice and the bot game always face you.
- **`src/components/KeysSheet.tsx`**: a native modal `<dialog>` (the one overlay: `.keys-sheet` joins the overlay list), mounted once by App with the screen (`game` / `explore` / `masters` / `practice`). "?" opens it (`showModal()`, then focus on the dialog itself, so the × shows no ring); "?", Escape, the × or a click on the backdrop closes it; focus goes back to what had it. Its keydown stops propagation (and the filter ignores the inside of a dialog), so nothing under it moves. Content: the title "Shortcuts" (serif 24) and a `<dl>` in two columns, the keys right-aligned as small caps (`kbd`: `--surface-2`, a hairline ring of `--border`, `--radius-mini`) against the action; `Right-drag` in muted text. Rows: Explore `← →` Back, forward · `Home End` First, last · `F` Flip board · `M` Sound on/off · Right-drag Draw arrow; Practice `Space Enter →` Skip replay · `Enter` Next line · `H` Show hint · `S` Skip line · `Esc` Close note · `M` Sound on/off; the bot game `M` Sound on/off; Masters `S` Skip move · `Enter` Next game · `M` Sound on/off.
- **`src/components/OpeningSwitcher.tsx`**: the study header's `<h1>` holds a menu button (`aria-haspopup="menu"`, `aria-expanded`, `aria-controls`) whose text is the opening's name, so the h1's text is unchanged, with a 10px chevron (the chapter picker's). Hovered or open, a `--hover` pill drawn by `::before` outside its box (the header's measures don't move). The name ellipsizes inside the button, never the chevron. The menu (`role="menu"`, "Openings", the one overlay, under the h1 at its left, 264px, scrolls past the window's height) has two groups, "White" and "Black" (`role="group"` with that label; the visible eyebrow label is `aria-hidden`), of `sideOpenings(side)` in catalogue order: each a link (`role="menuitem"`, roving `tabIndex=-1`) with the name and, when above 0, "N due" at the right (muted, tabular) from `dueCount(progress, id, openedAt)` (the index, no trees; `openedAt` is the press that opened it); its accessible name "Ruy Lopez, 3 due". The current opening is `aria-current="page"`, in the chapter list's way (`--surface-2`, 600) and only closes the menu. A pick is a plain link: `learnHash(id)` from Explore, `learnHash(id, undefined, 'practice')` from Practice, Masters and a bot game. Keys: Enter/Space on the button open it on the current opening (↓/↑ too); ↓/↑ move round the ends; Home/End; Enter picks (the link); Space picks; Escape closes and focuses the button; Tab closes. A press outside closes it (a capture-phase `pointerdown`: the tree's canvas stops a mousedown from reaching the document).
- **The header at 1100–1199px**: the chevron made the Scandinavian Defense ellipsize at 1100–1112 (it fitted before). `.header-start`'s gap is 24px (`--space-5`) instead of 32px there, on every page's header alike at that width; the name now stays whole from 1100 with a 1-day streak, and with a 120-day streak from 1104 (3px cut at 1100–1103, the ellipsis ticket 14 made the fallback).
- **CSS** (`App.css`): `.opening-switcher`, `.opening-switch` (+ `::before`, name, chevron), `.opening-menu` (+ label, items, due); `.keys-sheet` (+ body, head, list, rows, kbd, mouse); `.step-buttons` has six columns and a pressed button takes the accent.
- **e2e screens** (`e2e/screens.ts`): `practice-switcher` (the menu open) and `explore-keys` (flipped, the sheet open), so the axe check and `npm run shots` cover them.

### Tests

- `src/keys.test.ts` (12): every key on the body passes; a target that is no element; Ctrl/Cmd/Alt ignore, Shift doesn't; input, select, textarea (every key, focused either way); contenteditable and inside one; a button or link keeps Space/Enter however focused; the arrows, Home, End on a button or link focused from the keyboard but not by a click; letters and Escape pass a focused button; a piece focused from the keyboard keeps every key but Escape, also inside its square; a piece focused by a click keeps only Space/Enter; inside a dialog or menu every key is ignored; `isShortcut` (case, repeat, modifier, field, "?").
- `e2e/keys.spec.ts` (14): Explore → steps with focus on the page and not while a reply has keyboard focus, then again on the page; a step button clicked with the mouse leaves → to the page; F flips (a1 to the top right, the eval bar `black`) and back, the flip button too, and the flip survives picking a reply. Practice (a New 1.e4): with the e2 pawn focused from the keyboard, H and S do nothing; on the page H rings e2 and e4 and Hint is gone, S goes to Line 2; a piece picked with the mouse leaves H to the page. The sheet: Explore's rows exactly, → and F wait under it, Escape closes and gives focus back to the flip button, "?" opens and closes it; Practice's rows, H waits under it; the bot game (Play on from Explore's leaf, scripted bot) lists M only; Masters (a served fixture) lists S, Enter, M and S plays the master's 4.c3. The switcher: the h1's text stays "Italian Game" and holds the menu button; the groups' names exactly (with "Ruy Lopez, 3 due" and "Sicilian Defense, 2 due" from a seeded record); the current marked and only closing; a pick from Practice lands on `#/learn/ruy-lopez?mode=practice` in Practice, from Explore on `#/learn/dutch` in Explore; keyboard (Enter opens on the current, ↓, ↑ round the end, Home is the menu's and Explore doesn't move, Escape back to the h1, Space opens, a click outside closes, Enter picks the Scotch); at 390×844 on the Scandinavian the menu is inside the window and there is no sideways scroll.

### Two-way doors decided here

- **Per key, not one rule for every key** (ticket 14 left it to this ticket): the ticket's filter ignores a button for every key; built, a focused button keeps only the keys it uses: Space and Enter, and with keyboard focus the arrows, Home and End (the acceptance's "→ does nothing while a reply button is focused"). Letters (H, S, F, M, ?) pass a focused button: no button uses a letter, and ticket 14's "M with the gear in focus" keeps working (its test unchanged).
- **A click's focus is not the keyboard's**: Chrome focuses a clicked button and the piece under a click on the board (measured: a click-selected or dragged piece keeps focus). With the ticket's filter, H would be dead right after picking up a piece with the mouse, and → after clicking a step button. So a control focused by a click keeps only Space and Enter (which would press it); everything else counts only when the focus came from the keyboard (`focusOrigin.ts`). "With focus on a piece, H and S do nothing" holds for a piece focused from the keyboard, which is the keyboard move's case the verifier named.
- **Escape**: passes buttons and pieces (closing a note mid-keyboard-move also cancels the move, harmless), so it keeps working where it did; it waits inside the sheet or the menu, which close first.
- **Inside a dialog or a menu every key waits** (added to the filter), so the page doesn't move under the sheet or while ↑/↓/Home/End travel the switcher.
- **Flip state in App**, not in ExplorePanel (which remounts on every node), not saved; the material rows swap with the board (the top row is the board's top side).
- **The sheet**: titled "Shortcuts", one fixed width (340px, less on phones), a × as well as "?"/Escape/backdrop (a mouse needs a way out), keys right-aligned against their actions as in Lichess's sheet; focus on the dialog itself when it opens. Actions in two words: "Back, forward", "First, last", "Flip board", "Sound on/off", "Draw arrow", "Skip replay", "Next line", "Show hint", "Skip line", "Close note", "Skip move", "Next game".
- **Masters** (built after this ticket was written) gets its own sheet (S, Enter, M) and S, since it has a Skip; the bot game lists M only, as the ticket says.
- **The switcher's items are links** (a middle-click opens a tab), named "{opening}, N due" by `aria-label` (the flex row would read "Ruy Lopez , 3 due"); the current one is `aria-current="page"` and closes; "?" and the letters don't open it (no type-ahead).
- **The nav gap at 1100–1199px** (above): the alternative was letting the centre borrow more of the gaps or ellipsizing the longest name at 1100–1112.

### Checks

`npm run lint` clean; `npm test` 98 files, 3272 passed (3 skipped); `npm run build` green. `E2E_PORT=5317 CI=1 npx playwright test` on `keys`, `settings`, `header`, `board`, `sound`, `a11y`, `explore-sizes`, `practice-result`, `bots`, `masters`, `chapters`, `side-mark`, `daily-loop`, `next-opening`: 150 of 151, the one a `bots` timing test (signed in, the bot's rating label) that failed under load and passes alone (`bots` 9 of 9). `app` 101 of 101 (the existing key tests: skip the replay with Space/Enter/→, Enter next, Escape closes the note; the h1 and side-chip tests). `keys` (14) and `a11y` (26, with the two new screens) 40 of 40.

After merging `feat/ui-ux` (tickets 21 PWA and 22 dark theme; no conflicts; `npm install` for `vite-plugin-pwa`): `npm run lint` clean; `npm test` 101 files, 3293 passed (3 skipped); `npm run build` green (PWA precache 16 entries); `keys`, `a11y`, `dark`, `settings`, `header` 104 of 104 (the dark axe pass covers the two new screens). Dark shots: `after/dark-switcher-1440x900.png`, `after/dark-keys-1440x900.png` (everything here reads tokens, so the dark palette carries over).

### Owner questions

- Shortcuts with focus on a button: letters (H, S, F, M, ?) work, the arrows don't while the button has keyboard focus, Space and Enter press the button. If you want every shortcut off on any focused button, it is one line in `ignoreKey`.

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
