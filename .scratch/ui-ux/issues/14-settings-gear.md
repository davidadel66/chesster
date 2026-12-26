# 14: The settings gear

Status: done (merged into master at 9773af5)

Blocked by: 03 (the header fits at every width), 12 (the board presets), 13 (the mute flag)

Size: M

E2E port: 5314 (`E2E_PORT=5314 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 21; Solution 3).
- Plan item 3.3 with its verifier correction (at 390 a gear doesn't fit every page's one-row header), resolved by **decisions #6**: the gear lives in the study pages' end slot (Explore, Practice, the bot game), where sound and board matter; the board colour applies to every board in the app; settings are one guarded localStorage key, `chess-tree:prefs` = `{ sound: 'on' | 'off', board: 'wood' | 'green' | 'blue' | 'grey' }`, never in the progress record; M toggles sound on study pages.
- The plan's "Conflicts resolved" (why prefs are not in the progress record: it merges into the account, so muting a phone would mute the laptop, and the record must stay version 1) and "Sound in full" → Mute (absent means on and wood; no slider).
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/competitors/shots/lichess-dasher.png`, `lichess-dasher-board.png`, `lichess-dasher-sound.png`; `research.json` competitors 4, sound 8, critic 6.

## What to build

- **Prefs storage**: `src/prefs/prefs.ts` (pure): `type Prefs = { sound: 'on' | 'off'; board: 'wood' | 'green' | 'blue' | 'grey' }`, `DEFAULT_PREFS` (on, wood), `parsePrefs(raw: string | null): Prefs` (absent, unreadable JSON, unknown values → the defaults per field; `'off'` → muted). `src/prefs/storage.ts`: `loadPrefs()` / `savePrefs()` under `chess-tree:prefs`, guarded like `src/progress/storage.ts` (storage unavailable → in memory; never throws).
- **Read once in Root** (`src/Root.tsx`): prefs state beside progress; on change, save, call `setSoundOn` (ticket 13's `src/sound/mute.ts`) and set `document.documentElement.dataset.board` (absent for wood, or always set: choose; ticket 12's presets read it). Apply both on startup before the first board paints (in Root's state initialiser, or in `main.tsx` before render for the attribute).
- **The gear**: an icon-only button (`aria-label="Settings"`, `aria-haspopup`, `aria-expanded`) in the study pages' end slot, `src/App.tsx:289-294` (beside `StreakChip` and `ModeToggle`; the bot game shows the same header). It opens a small popover (the one overlay style from ticket 01) with two rows and no other text:
  - **Sound**: an on/off switch (`role="switch"`, `aria-checked`), labelled "Sound".
  - **Board**: four swatches (each a small two-square sample of its preset, `aria-label` "Wood" / "Green" / "Blue" / "Grey", `aria-pressed` on the current one), labelled "Board".
  - Keyboard: Escape closes and returns focus to the gear; a click outside closes; focus moves into the popover when it opens (as `ChapterPicker.tsx:24-42` does).
- **Every board** follows the board preset (Practice, Explore, the bot game, mini boards, the landing's and gallery's boards, the game dialog), since it is one attribute on `<html>`.
- **M** toggles sound on the study pages (a window keydown listener in App or the panels, ignored when focus is in an input, select, textarea, button or link, as `PracticePanel.tsx:268` filters; ticket 17 moves it onto the shared key filter).
- The gear must fit the study header at 1440, 1100, 820 (ticket 03's two rows) and 390 (Practice and Explore at 390: in the end slot's row; ticket 19 later reshapes the phone Practice header). No gear on other pages (decisions #6).

## Acceptance criteria

- [x] Vitest (`src/prefs/prefs.test.ts`): `parsePrefs(null)` → defaults; `'{"sound":"off"}'` → muted, wood; `'{"board":"blue"}'` → on, blue; junk JSON and unknown values → defaults per field.
- [x] Playwright (`e2e/settings.spec.ts`, with ticket 13's fake AudioContext): in Practice, the gear opens the popover; Sound off → a correct move plays no sound; reload → still off (and the popover shows it); M toggles it back on.
- [x] Playwright: picking Green turns the Practice board's squares green; it survives a reload; Explore's tree mini boards, the landing hero board and a gallery card (2D fallback or computed tokens) follow it.
- [x] Playwright: the gear is on `#/learn/italian` (Explore and Practice) and in the bot game; not on the landing, gallery, Progress, My Games or Profile.
- [x] Playwright: with localStorage throwing (`addInitScript` stubbing `setItem`), the gear still works for the session.
- [x] Playwright at 390×844 and 820×900: the study header shows the gear with no overlap and no sideways scroll; `e2e/header.spec.ts` green.
- [x] Playwright: the progress record (`chess-tree:progress`) has no sound or board field after changing both.
- [x] `npm run lint && npm test && npm run build && E2E_PORT=5314 npm run e2e` green. (lint, unit and build green; Playwright run on the specs touched and the screens changed, not the full suite: other tickets run theirs at the same time)

## Files likely touched

`src/prefs/prefs.ts` (+ test), `src/prefs/storage.ts`, `src/components/SettingsGear.tsx` (new), `src/Root.tsx`, `src/App.tsx`, `src/main.tsx` (maybe), `src/App.css`, `e2e/settings.spec.ts` (new), `e2e/header.spec.ts`.

## As built

Branch `feat/ui-ux-14`. Shots: BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/14/before/`, AFTER `.../built/14/after/` (script `.../built/14/settings.shots.ts`, `SHOTS=before|after npx playwright test -c .../built/14/playwright.config.ts`, reduced motion): Practice and Explore at 1440×900, 1100×800, 820×900 and 390×844, closed and (after) with the popover open; the bot game at 1440 and 390; (after only) Practice with green, blue and grey and the popover open, Explore green, the landing green, the gallery green, the Scandinavian with a streak at 1100 and 390. Zoomed keyboard shots of the popover: `.../built/14/probe3/zoom-*.png`.

### What exists

- **`src/prefs/prefs.ts`** (pure, `prefs.test.ts`): `BOARDS` (wood, green, blue, grey: the swatches' order), `BoardPreset`, `Prefs` (`{ sound: 'on' | 'off', board }`), `DEFAULT_PREFS` (on, wood), `parsePrefs(raw)`: each field on its own (missing, unknown or the wrong type → that field's default; `'off'` is the only way to mute); anything not a JSON object → the defaults; other fields ignored.
- **`src/prefs/storage.ts`**: `loadPrefs()` / `savePrefs(prefs)` under `chess-tree:prefs`, each in a try (storage that can't be read → the defaults; a refused write → false, and the settings last for the session in Root's state). Unlike the progress store there is no "persisted" flag or notice: nothing on screen would use it.
- **`src/prefs/apply.ts`**: `applyPrefs(prefs)` calls `setSoundOn` (ticket 13's `src/sound/mute.ts`) and sets `<html data-board>` (deleted for wood).
- **Startup**: `main.tsx` reads the settings and applies them before `createRoot(...).render`, so no board paints in the wrong colours; it passes them to `Root` as `initialPrefs`.
- **Root**: `prefs` state beside progress; `changePrefs(next)` sets the state, saves and applies in the one event handler (no effect). Only the study route gets them (`LearnRoute` → `App` → the gear): `prefs`, `onPrefs`. Never in the progress record.
- **`src/components/SettingsGear.tsx`**: last in App's end slot (after `StreakChip` and `ModeToggle`), so Explore, Practice and the bot game all have it; no other page renders it. An `icon-button` (32px) with the app's own cog drawing (eight teeth on a 20-unit box, stroke 1.5, 18px), `aria-label="Settings"`, `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls` while open. The popover is a non-modal `role="dialog"` named Settings, on the one overlay style (`.settings-pop` joins ticket 01's overlay list), under the gear's right edge, with two rows and no other text:
  - **Sound**: the whole row is one `<button role="switch" aria-checked>` named by its text "Sound"; the track (`.switch`, 32×18) is the accent when on, `--border-strong` when off (3:1 on the surface).
  - **Board**: a `role="group"` labelled "Board" with four buttons (`aria-label` Wood / Green / Blue / Grey, `aria-pressed`, `data-preset`), each a 40×20 two-square sample (light | dark) of its preset; the one in use has `--shadow-chosen` (a surface gap and a 2px accent ring).
  - Opening focuses the switch; Escape closes and focuses the gear; a mousedown outside closes (ChapterPicker's pattern). A pick keeps the popover open (to compare presets).
  - **M** (a window keydown listener in the gear, so only where the gear is) toggles the sound and fills a visually hidden `role="status"` ("Sound on" / "Sound off", empty until M is pressed). Ignored with Ctrl, Cmd or Alt, on a key repeat, and in an input, select, textarea or contenteditable.
- **CSS** (`App.css`): the presets' squares are named tokens on `:root` (`--board-{wood,green,blue,grey}-{light,dark}`); `--square-light/dark` read `--board-wood-*` and each `html[data-board]` block reads its own pair (the coordinates and green's last-move tint stay as ticket 12 wrote them), so each swatch shows its own preset whatever the board is (`.board-swatch[data-preset]` sets `--swatch-light/dark`). Keyboard rings: round the switch (not the whole row), and 6px outside a swatch so a focused swatch never looks chosen. The switch's slide is under `prefers-reduced-motion: no-preference`.
- **The header with the gear** (measured with the longest name, the Scandinavian Defense, and a streak):
  - 1100–1112px, one row: the content was 13px wider than the row. `.header-centre` now has `min-width: 0` and `max-width: calc(100% + 2 * var(--space-2))`: the centre may take up to 8px of each 24px gap beside it (the name stays whole at 1100, the gaps there are about 17px), and past that the h1 ellipsizes (its `overflow: hidden; text-overflow: ellipsis` moved from the 721–1099 block to the base rule) rather than push the controls past the gutter.
  - 721–1099 (ticket 03's two rows): the gear is the last of the second row's controls; nothing else changed.
  - ≤ 420px: `.app-header:has(.settings-gear) .header-end { column-gap: 8px }`, so the account chip, a three-digit streak, the mode toggle and the gear share one row (2px to spare with "120-day streak" signed out, 5px signed in; 9–16px with a shorter streak). Other pages' headers are untouched.
- **Every board** follows, since it is one attribute on `<html>`: Practice, Explore and its mini boards, the bot game, the landing's boards, the gallery (its 3D stage reads the computed tokens when it starts: custom properties resolve their `var()`s, so it gets the hex) and its 2D fallback, the game dialog. The landing hero's wood frame stays wood (a frame, `--frame-wood`).

### Tests

- `src/prefs/prefs.test.ts` (6): nothing stored; `'{"sound":"off"}'`; a board alone; junk (empty, not JSON, arrays, strings, numbers, null, booleans); unknown values per field (also the wrong case and the wrong type); unknown fields ignored.
- `e2e/settings.spec.ts` (9): the popover (its two rows and no other text, focus in, aria states), Sound off silences a move (ticket 13's fake AudioContext, now `e2e/fakes/audio.ts`), Escape returns focus, the stored JSON, a reload keeps it off, M back on (with the gear focused) and off again, the status text; Green on the Practice board, a click outside closes, a reload keeps it, Explore's board and mini boards, the landing hero's cells, the gallery's computed tokens and its 2D fallback's cells; the gear on Explore, the bot game (whose board takes Blue) and Practice, and not on the landing, both gallery routes, Progress, My Games or Profile; `Storage.prototype.setItem` throwing (sound off, Grey, M, nothing stored); the progress record holds no sound, board or prefs field; at 1440×900, 1100×800, 820×900 and 390×844 with a 120-day streak, on the Italian and the Scandinavian in both modes: the gear in view on the mode toggle's row, no header item overlapping another or leaving the gutters, no sideways scroll, the open popover inside the viewport.
- `e2e/board.spec.ts`: its preset helper now stores `chess-tree:prefs` (the app sets the attribute from it; setting the attribute directly would be undone at startup). The unknown-preset test now goes through the parser (an unknown board reads as wood).
- `e2e/screens.ts`: a `practice-settings` screen (the popover open, green, sound off) for `npm run shots` and the axe check.
- `e2e/sound.spec.ts`: imports the fake from `e2e/fakes/audio.ts` (unchanged otherwise).

### Two-way doors decided here

- **`data-board` is absent for wood** (the ticket's choice): `:root` is wood, and an unknown value is wood too.
- **The settings are applied in `main.tsx`** before the first render and passed to Root as `initialPrefs`, rather than in a state initialiser with side effects.
- **M ignores buttons and links**, against the ticket's filter (input, select, textarea, button, link): Escape gives focus back to the gear, so with that filter M would be dead right after closing the settings, and after any press of Hint, Skip or the mode toggle. M means nothing to a button (Space and Enter do, which is why Practice's filter has buttons). Ignored instead: fields, contenteditable, Ctrl/Cmd/Alt (Cmd+M minimises the window), key repeat. Ticket 17 moves it onto the shared key filter and can decide per key.
- **M has a spoken answer** (a visually hidden status, "Sound off"), since the switch is hidden in the closed popover.
- **The popover is a non-modal dialog** (`aria-haspopup="dialog"`) rather than a menu; a pick doesn't close it.
- **The whole Sound row is the switch**, so the label is part of the hit area.
- **Chosen swatch = accent ring with a surface gap**; the keyboard ring sits outside it.
- **No sync between tabs** (`storage` event): a change shows in another open tab on its next load.
- **The fit at 1100–1112** (above): the centre borrows up to 8px of each gap, then ellipsizes; the alternatives were raising ticket 03's two-row breakpoint (a two-row header and a smaller board at 1100–1119, iPad Pro 10.5's 1112 among them) or narrowing the gap everywhere.

### Checks

After merging `feat/ui-ux` (ticket 25 in; a clean merge): `npm run lint` clean; `npm test` 96 files, 3257 passed (3 skipped); `npm run build` green. `E2E_PORT=5314 CI=1 npx playwright test` on `settings`, `header`, `board`, `sound`, `a11y` (74 passed) and `bots`, `explore-sizes`, `gallery-layout`, `practice-result` (39 passed). Before the merge the same first five ran 70 of 70.

### Owner questions

- M also works with focus on a button (see above). If you want the one filter for every shortcut key, ticket 17 can add buttons back.

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
