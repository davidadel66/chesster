# 03: The header fits, and every tab has a title

Status: ready-for-agent

Blocked by: 01 (tokens)

Size: S

E2E port: 5303 (`E2E_PORT=5303 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 9).
- Plan items 1.2 and 1.10 with the verifier's corrections (1.2: set `--header-h` in the new media query; drop the claim that this makes room for the gear. 1.10: the study title from an effect in App keyed on the opening and mode, the other pages' from an effect in Root, never during render).
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/header-740-practice.png`, `header-820-practice.png`, `header-900-practice.png`, `header-740-gallery.png`, `header-820-gallery.png` (all in `.../sweep/shots/`); `research.json` sweep 4, cardless 12. Measured on master: on the study page Progress overlaps the opening's name at 740 and My Games overlaps it at 740, 820 and 900; on the gallery My Games overlaps White/Black at 740 and 820; "My Games" wraps to two lines (34px) from 740 to 1000.

## What to build

### The header between 721 and 1000px (1.2)

- `SiteHeader` (`src/components/SiteHeader.tsx`) is a three-column grid, `1fr auto 1fr`, 64px high (`App.css:374-389`); at ≤720px it wraps as flex (`App.css:2336-2369`); at ≤420px its gaps tighten (`:2372-2381`). Nothing handles 721–1000.
- `.nav-link` (`App.css:2316-2320`): `white-space: nowrap`, at every width.
- A new `@media (min-width: 721px) and (max-width: 1000px)`: the brand and links and the end slot on the first row, the centre slot (the opening's name and side chip, the gallery's White/Black) on a second row, centred; the opening's name (`.app-header h1`, `App.css:410-414`) ends in an ellipsis rather than overlapping.
- The two-row header is taller than `--header-h` (64px), and `--board-size`, `--drill-board-size` and `--practice-board-size` (`App.css:89-108`) and the gallery all subtract it. Set `--header-h` to the two-row height inside the same media query, for the pages whose centre slot has content (the study app and the gallery). Pages with an empty centre slot (`.header-centre:empty`) keep one row and don't read `--header-h` for layout; check that holds (landing, Progress, My Games, Profile, not-found).
- Keep "one geometry on every page" (`e2e/header.spec.ts` compares the brand's and links' boxes across pages at 1440 and 390): the first row's geometry is the same on every page at each width.

### Tab titles (1.10)

- No title is set today (`index.html:7` is the only one: "chesster").
- `Root` (`src/Root.tsx`), in an effect keyed on the route: "chesster" on the landing; "Openings · chesster" (both gallery routes); "Progress · chesster"; "My Games · chesster"; "Profile · chesster"; "Not found · chesster".
- `App` (`src/App.tsx`), in an effect keyed on `config.name`, `mode` and whether a bot game is on: "Italian Game · Explore · chesster", "Italian Game · Practice · chesster", "Italian Game · Bot game · chesster". Explore/Practice is App state (`ModeToggle` calls `setMode`), not a route, so Root can't produce it. Root must not overwrite it while the study route is shown (skip the learn route in Root's effect).
- Never set the title during render.

## Acceptance criteria

- [ ] Playwright (`e2e/header.spec.ts`) at 740, 820 and 900px wide, on the study page (Explore and Practice, `#/learn/italian` and `?mode=practice`), both gallery routes, Progress, My Games and Profile: no two of the header's items overlap (brand, each link, the h1, the side chip, the account chip, the end slot's controls); every item lies inside the viewport; each nav link is one line high.
- [ ] Playwright at 820px: the Explore and Practice boards fit under the header without the page scrolling (`--header-h` follows the two rows).
- [ ] The existing 1440 and 390 geometry tests and the 390 fit test still pass.
- [ ] Playwright: `document.title` on each route as listed; switching Explore → Practice → Explore in the study app changes it; starting and leaving a bot game changes it.
- [ ] `npm run shots` BEFORE/AFTER at 1100×800 (and 820 by hand); `npm run lint && npm test && npm run build && E2E_PORT=5303 npm run e2e` green.

## Files likely touched

`src/App.css`, `src/Root.tsx`, `src/App.tsx`, `src/components/SiteHeader.tsx` (only if a class is needed), `e2e/header.spec.ts`.

## As built

(to fill in)
