# 08: Your games as a report: filters, visuals, the top opening, the game list

**What to build:** Replace the per-opening cards under Your games with one report over the games you choose: filters (openings as a multi-select showing each one's share of your games; White / Black), a KPI row, two visuals that help you read your games (where the book ended per game, coloured by who left; your score when you stayed in book against when you left first), the top opening highlighted, hotspots and unpractised moves over the selection, and a scrollable list of the games with Show game on each. Asked by David on 2026-10-07.

**Blocked by:** 07

**Status:** ready-for-agent

- [x] **Pure module** (`src/games/dashboard.ts`): the opening mix with shares, filtering by openings and sides, the KPIs, the per-game depth series (plies in book, who left, result), the score split (stayed in book vs left first), the top opening, hotspots and unpractised moves over a selection.
- [x] **GamesDashboard** (`src/components/GamesDashboard.tsx`): the filter row (chips with share and a small meter; White / Black), KPI tiles, the two charts as inline SVG with a legend and hover tooltips (colours: you left = danger, the opponent left = accent, stayed in book = success; validated), the top opening card with Practise, the hotspots and unpractised blocks, and the game list (date, opening, colour, result, book depth, who left; Show game) scrolling inside its card.
- [x] **GameReview for any game:** opened from the list for a game where the opponent left or the line ended, the right side shows the line through the last book position.
- [x] **Tests:** unit for the module; e2e for the filters, KPIs, the charts' marks, the top opening, the list and its Show game.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
