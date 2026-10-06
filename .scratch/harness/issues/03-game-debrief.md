# 03: The game debrief with a drill to add

**What to build:** `POST /debrief` for bot games and imported games; the debrief view with the engine's numbers in a table, the prose from the model, and Add to practice. See the spec: "Debriefs", "Facts pack", "Progress record".

**Blocked by:** 01; gamification 04 (bot games) for the game screen; gamification 02 for imported games

**Status:** ready-for-agent

- [ ] **Server:** the debrief facts pack (in-book plies, the deviation, the two largest losses with before/after evals at depth 18 and the better move, explorer shares at each key position); `server/prompts/debrief.md`; `server/validate/debrief.ts` (mistakes named = facts, drill move = engine's better move, no numbers, three sentences per item); fallback = engine-only debrief; 10 per hour per browser.
- [ ] **Golden set:** `evals/debrief/cases.json` (40 games) and the runner's debrief rubric.
- [ ] **Client:** after a bot game, the debrief view (table of the key moves with evals, prose, thumbs, Add to practice); on `#/progress` Your games, "Debrief" for the last ten unmatched imported games. Add to practice writes the drill key to `coach.drills` and the index; Practice's picker treats it as a taught move.
- [ ] **Events:** `{ task: 'debrief', openingId, bandId, model, traceId }`; the out-of-book accuracy of later games is already in `games`.
- [ ] **E2E:** stubbed debrief renders; Add to practice makes the drill New on `#/progress`; coach down → engine-only debrief.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
