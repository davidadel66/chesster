# 14: The settings gear

Status: ready-for-agent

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

- [ ] Vitest (`src/prefs/prefs.test.ts`): `parsePrefs(null)` → defaults; `'{"sound":"off"}'` → muted, wood; `'{"board":"blue"}'` → on, blue; junk JSON and unknown values → defaults per field.
- [ ] Playwright (`e2e/settings.spec.ts`, with ticket 13's fake AudioContext): in Practice, the gear opens the popover; Sound off → a correct move plays no sound; reload → still off (and the popover shows it); M toggles it back on.
- [ ] Playwright: picking Green turns the Practice board's squares green; it survives a reload; Explore's tree mini boards, the landing hero board and a gallery card (2D fallback or computed tokens) follow it.
- [ ] Playwright: the gear is on `#/learn/italian` (Explore and Practice) and in the bot game; not on the landing, gallery, Progress, My Games or Profile.
- [ ] Playwright: with localStorage throwing (`addInitScript` stubbing `setItem`), the gear still works for the session.
- [ ] Playwright at 390×844 and 820×900: the study header shows the gear with no overlap and no sideways scroll; `e2e/header.spec.ts` green.
- [ ] Playwright: the progress record (`chess-tree:progress`) has no sound or board field after changing both.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5314 npm run e2e` green.

## Files likely touched

`src/prefs/prefs.ts` (+ test), `src/prefs/storage.ts`, `src/components/SettingsGear.tsx` (new), `src/Root.tsx`, `src/App.tsx`, `src/main.tsx` (maybe), `src/App.css`, `e2e/settings.spec.ts` (new), `e2e/header.spec.ts`.

## As built

(to fill in)
