# 17: Opening switcher and shortcuts

Status: ready-for-agent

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

(to fill in)
