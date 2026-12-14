# 08: Progress: the card-less template

Status: ready-for-agent

Blocked by: 01 (tokens, the number roles, the side marker)

Size: M

E2E port: 5308 (`E2E_PORT=5308 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 15; Solution 2).
- Plan item 6.1 (the template; approved by the owner, decisions "Owner's answers"), the plan's per-screen row "Progress (template)", the card-less rules 1–10.
- **Match the prototype the owner saw**: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/progress-after.png` (its CSS: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/cardless.css`, the first two blocks: a prototype injected with `!important` over the real app; build it properly, never copy it). Before: `.../cardless/shots/progress.png`, `.../cards/shots/progress.png`, `.../cards/shots/progress-empty.png`; phone: `.../cardless/shots/progress-mobile.png`.
- chrome-walk R1 (left-aligned 760 column, the right 40% empty), R2 (three bordered cards; dense stat line), R4 (Reset is a prominent bordered button). `research.json` cards 9–10, cardless 0–1, sweep 14, competitors 17.

## What to build

`ProgressPage` (`src/components/ProgressPage.tsx`) and its CSS (`App.css:2423-2452`, `:3455-3730`).

- **Remove the shared card rule for Progress**: `.progress-card, .games-card` (`App.css:3467-3474`). Progress's elements drop `progress-card` (`ProgressPage.tsx:165`, `:227`, `:252`); the rule keeps only `.games-card` until ticket 09 removes it.
- **A centred column**: the h1 and the dashboard centred at `--text-col` (760px) in the page (`.progress-body` is 1180 wide, `App.css:2425-2427`; `.progress-dashboard--one`, `:2448-2451`).
- **The summary band** (`.progress-summary`, `ProgressPage.tsx:74-77`): Today on the left (about two thirds), the moves due on the right (one third), a vertical 1px `--border` hairline between them, a 1px `--border` rule under the band, as in the prototype:
  - Today: "12 of 20" in the headline number role (serif, decisions #8; the prototype shows it at about 48px) with "reviews today" small beside it; "8-day streak" at the right in the success colour; the goal bar under it (accent fill on a light track); the extras as one line of small marks ("○ A punish drill  ○ A bot game"; `ProgressPage.tsx:185-200`); the full-day item shows only once the day is full ("Full day"): its "Goal, a punish and a game make a full day" line goes (minimal text); "Daily goal" with the one segmented control (10 · 20 · 30 · 50).
  - Due: "16" in the headline number role in the accent with "moves due" beside it; "across your openings" under it only when some are due; "You’re all caught up" when none (`DueTotal`, `ProgressPage.tsx:225-233`). No box (the prototype's band; ticket 16 later makes the due count open Review).
- **The openings under AS WHITE / AS BLACK**: the group title (`ProgressPage.tsx:86-89`) in the eyebrow style with the side marker (the king from ticket 01), then a 1px `--text` ink rule; each opening a row (`OpeningProgress`, `:243-301`) with 1px `--border` hairlines between rows, no card: the name in the serif face (about 26px in the prototype; use `--fs-28` or `--fs-24`), the due count beside it in the accent ("10 due"; muted "0 due" or hidden at 0, choose and record), Practise as a text link at the right (`progress-practice`, today `btn-secondary`); under them the 6px bar (Known dark, Learning light, the track lighter) with the stats at the right: "Ready 18", "Known 10 of 57" strong, "Learning 20" muted, Punish and Games as today. Keep every `data-testid`.
- **Reset** (`ProgressPage.tsx:97-106`): a quiet text button under a hairline at the end, not a bordered button (chrome-walk R4; the prototype still showed the bordered one: the plan's per-screen row wins). The confirm dialog keeps its surface (the one overlay style).
- **The empty state** (`ProgressPage.tsx:65-72`): on the page, no dashed box: a heading ("Practise any opening to start your streak.") and one button ("Browse openings"); the paragraph goes (card-less rule 9; competitors 17). Ticket 16 later changes where the button goes.
- **The storage notice** (`:56-61`): one muted line, no box.
- **Phones (≤ 640px)**: the band stacks (Today, then Due, the hairline horizontal); rows keep the name and due on one line, Practise under or beside them; no sideways scroll at 390.
- Delete the CSS the page no longer uses (the `progress-card` declarations, the dashed empty box, the two-column grid if ticket 01 left it).

## Acceptance criteria

- [ ] Playwright (`e2e/tally.spec.ts` / `e2e/progress-eras.spec.ts` / `e2e/app.spec.ts` Progress tests green; add layout checks in one of them): at 1440×900 with a seeded record with openings on both sides, the h1 and the summary band are centred (left and right margins equal within 2px) and at most 760px wide; no element in the page body has a border other than the rules and hairlines named above or a box-shadow (the confirm dialog excepted).
- [ ] Playwright: the group titles carry the king marker; each opening row has its name, due count, Practise link (an `<a>` not styled as a button), bar and stats; Reset is a text button and still opens the confirm dialog.
- [ ] Playwright: the empty state shows a heading and one button, no paragraph; the storage notice (storage blocked) is one line.
- [ ] Playwright at 390×844: no sideways scroll; the band stacks.
- [ ] `App.css` has no `.progress-card` selector.
- [ ] Side by side with `progress-after.png`: `npm run shots` AFTER at 1440×900 matches its layout (column, band, ink rules, rows); list any difference in the As built.
- [ ] `npm run shots` BEFORE/AFTER for `#/progress` (empty and seeded) at all four sizes; `npm run lint && npm test && npm run build && E2E_PORT=5308 npm run e2e` green.

## Files likely touched

`src/components/ProgressPage.tsx`, `src/App.css`, `e2e/tally.spec.ts`, `e2e/app.spec.ts` (Progress tests), `e2e/progress-eras.spec.ts`.

## As built

(to fill in)
