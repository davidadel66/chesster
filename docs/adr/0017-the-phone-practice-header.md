# Practice on a phone has its own short header

Status: accepted (David, 2026-12-13: "yes go. do all of them", on the UI/UX plan's item 7.1, an owner call: "the phone Practice header"). Amends the one-header rule (CLAUDE.md: "Every page has the one header, `SiteHeader`") for Practice and the bot game on a phone only. Spec: `.scratch/ui-ux/spec.md` (story 30); ticket: `.scratch/ui-ux/issues/19-phone-practice.md`.

At 390 px the study header wrapped to three rows (the brand and the links; the opening's name and side; the streak, the account chip, Explore/Practice and the gear), and Practice's own header added the chapter, the plan's dots and Lines/Punish: the board started about 250 px down, Hint and Skip sat under it with 200 px of nothing below, and the board was sized from `100vh`, which on a phone counts the part the browser's bars cover. The leading apps put the board high under a slim bar and keep the actions at the bottom, within thumb reach.

Decided:

- **Up to 760 px wide** (the app's phone width: the same media query in `usePhone`, `src/components/useWide.ts`, and in `App.css`), **Practice, Masters and the bot game have a short header**: `SiteHeader` with `compact`, chosen by `App`. One 56 px row: the brand (home), a hairline, the opening's name (the opening switcher of ticket 17, its menu under the header; it ends in an ellipsis when long), an icon-only Explore/Practice toggle (`ModeToggle` with `icons`: each a 44 px target named by `aria-label`, `aria-pressed` as before) and the gear. No links, streak or account chip: the brand and Explore lead out, and the streak and the account are a tap away on the other pages. The loading shell of Practice draws the same header, so the page lands without a jump.
- **The line's name opens the session's sheet.** It becomes a button (`SheetName`, `aria-haspopup="dialog"`) that opens `SessionSheet`, a modal `<dialog>` on the one overlay style, from the bottom: Lines / Punish (/ Masters), then the chapters as a plain list (`ChapterList`, the current one marked by the accent rule). In Masters the players' names open it, with the games. Escape or a tap on the backdrop closes it; picking a kind, a chapter or a game closes it and starts that. While it is open the reply and the next line wait, as for an open note. With no line to name (a stop), the head shows the chapter's name (or "Lines", or "Punish") as the button, so the sheet is always one tap away. The plan's dots stay under the name.
- **The foot's actions sit in a bar pinned to the bottom** (`.practice-foot-actions`, `position: fixed`), padded by `env(safe-area-inset-bottom)` (`viewport-fit=cover` in `index.html`); each a 44 px target. The foot's left slot (the cue, the slip, the note, the result; the bot game's moves, licence and score) stays under the board, above the bar.
- **The board is sized from `100svh`** under 760 px: the small viewport, so the browser's bars never cover the bar; the shell is `100svh` tall. The board is as wide as the screen unless the height can't hold the header, the name and dots, a three-line foot and the bar; then it shrinks.
- **Everywhere else the one header holds**: every other page, Explore on a phone, and Practice from 761 px up (the two-row header to 1099 px, one row above).

## Considered Options

- **Keep the one header and let it wrap** (today): three rows before the board on every phone.
- **Hide the header's extra items with CSS only**: the toggle needs icons in place of words, and hidden items are still in the page's structure for assistive tech; a variant that renders only what it shows is clearer.
- **A bottom tab bar for the whole app**: a new navigation model for every page, beyond this ticket; Practice is where the board needs the height.
- **The chapter picker as it is (a toggle and its popover) inside the sheet**: three taps to a chapter and a popover inside a modal; the list in the sheet takes two.

## Consequences

- e2e: `e2e/phone-practice.spec.ts` checks the short header, the sheet, the bar, the sizes (390×844, 390×664, 360×740, 740×800, 768×1024), the bot game and axe. Tests of Practice at 390 open the sheet for Lines / Punish and the chapters (`chapters.spec`, `app.spec`, `masters.spec`); `header.spec`'s middle widths skip Practice at 740 (its short header is checked in the phone spec).
- `body` is padded by the horizontal safe areas, since `viewport-fit=cover` would otherwise put a page under a notch when the phone is held sideways.
- The phone's sizing reads `--compact-header-h`, `--phone-head-h` and `--phone-bar-h`; `--header-h` stays the one header's.
