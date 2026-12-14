# 13: Board sound

Status: ready-for-agent

Blocked by: 02 (Practice's result and foot), 05 (Explore), 11 (the bot game on the shell): the three panels this wires sound into

Size: L

E2E port: 5313 (`E2E_PORT=5313 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 20; Solution 3; Out of Scope).
- Plan item 3.2 (holds) and the plan's section **"Sound in full"** (playback, rules and wiring, the event map, tests), read with: decisions #7 (**synthesised with Web Audio for now**: no files, no licence, no download; the six names are the seam; on by default; replay plies at about 0.4 gain), the plan's "Conflicts resolved" (hooks in three panels only, never in `Board`; a sound only when the moves grow by exactly one ply), and the verifier on 3.2 (the first replay sounds on a Practise link come before any user gesture and are dropped until the AudioContext resumes: acceptable).
- The mute **flag** lives here, defaulting to on; ticket 14 wires it to the gear and `chess-tree:prefs`.
- ADR to write: `docs/adr/0016-board-sound.md` (synthesised for now; three panels; one-ply rule; the event map; no slider; the iPhone silent switch still mutes; files can replace the synthesis under the same six names).
- Evidence: `research.json` sound 0–11 and competitors 0; `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sound/lila-sound.ts` (the playback model), `.../sound/lila-COPYING.md` (why nothing is taken from Lichess).

## What to build

All under `src/sound/` (new):

- **`moveSound.ts`** (pure, Vitest): `moveSound({ san, flags })` → `'check' | 'capture' | 'move' | 'castle' | 'promote'` by priority check > promote (falls back to capture or move) > castle (played as move twice, 90 ms apart) > capture (en passant included) > move. `stepSound(prev, next)` → the sound of the one ply when `next` is `prev` plus exactly one ply (same line), else null (mount, a back step, +2 plies, another line).
- **`synth.ts`**: the six named sounds built with Web Audio, no files: **move** (a light knock: a 3–5 ms band-passed noise burst plus a short ~150 Hz sine, under 200 ms), **capture** (a heavier knock), **check** (a knock plus a faint high tick), **wrong** (a soft low thud, never a buzzer), **done** (two soft rising sine notes), **end** (one low bell). Render each once into an `AudioBuffer` (an `OfflineAudioContext`, or built per play from nodes: choose; buffers cached by name are the cleaner seam). Same loudness across all six.
- **`player.ts`** (plain Web Audio, about 60 lines, modelled on `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sound/lila-sound.ts`): one `AudioContext({ latencyHint: 'interactive' })`, created lazily; a capture-phase primer on `window` (pointerdown, pointerup, touchend, mousedown, keydown) that calls `resume()` with a 400 ms timeout, builds the six buffers, then removes itself; the context rebuilt when its state is neither `running` nor `suspended` (iOS reports `interrupted`); `play(name, { gain, delayMs })` starts a fresh source into a `GainNode` at a master gain of about 0.6; a play is dropped (never queued) when the context isn't running, when the same name played within 60 ms, when the tab is hidden, or when muted. `navigator.audioSession` stays unset. Every play that starts dispatches `window` event `chesster:sound` with the name in `detail` (the test seam; harmless in production).
- **`mute.ts`**: a tiny module store, `soundOn()` / `setSoundOn(on)`, default on. The player reads it. (Ticket 14 sets it from prefs and the gear.)
- **`useMoveSound(moves, { quiet, landMs })`**: keeps the previous moves in a ref; on change, `stepSound(prev, next)`; plays at gain 1.0, or about 0.4 when `quiet`; after `landMs` (the slide), 0 under reduced motion. Reduced motion never mutes.

**Wiring (three panels only; never in `Board`, which also renders GameDialog, StageViews, BookBody's boards and EngineShowcase):**

| Event | Where | Sound | Gain | Timing |
|---|---|---|---|---|
| Your move (drop or click) | `PracticePanel` (`drill.moves`) | moveSound | 1.0 | at once |
| The opponent's reply (550 ms timer); the move rung's own play on a Learning/Known move | `PracticePanel` | moveSound | 1.0 | after the 300 ms slide |
| A replay ply (260 ms a ply) | `PracticePanel`, `quiet` while replaying | moveSound | ~0.4 | after the 180 ms slide (`REPLAY_ANIMATION_MS`) |
| The fork's new reply | `PracticePanel` | moveSound | 1.0 | as it lands after the 1000 ms hold |
| Explore → (key, step icon, autoplay, a one-ply branch step) | `ExplorePanel` (the moves up to the cursor) | moveSound | 1.0 | after the slide (`BOARD_ANIMATION_MS`) |
| Line mount, Skip / take-over, Home/End, ←, any jump of more than one ply | | none | | `stepSound` null |
| A wrong try that flashes (not also-good), where `setFlash` runs (`PracticePanel.tsx:353`) | `PracticePanel` | wrong | ~0.5 | with the flash |
| An also-good try | | none | | |
| Line complete; Session done | `PracticePanel` | done | 1.0 | ~350 ms after the last knock, once per line |
| Bot move, your move | `GamePanel` | moveSound | 1.0 | after the slide |
| Bot game over (win, draw, loss, resign) | `GamePanel` | end | 1.0 | ~400 ms after the final move |
| Hint, Skip, toasts, the goal ring; landing, gallery, dialog and profile boards; a hidden tab | | none | | |

Gains and delays are first guesses, tuned by ear. If the replay sounds busy on the first listen, fall back to sounding only the stop ply (record which).

## Acceptance criteria

- [ ] Vitest (`src/sound/moveSound.test.ts`): e4 → move; exd5 → capture; en passant → capture; O-O and O-O-O → castle; Bxf7+ → check; Qxf7# → check; e8=Q → promote (and e8=Q+ → check); `stepSound` null on mount, on a back step, on +2 plies and on another line, and the ply's sound on +1.
- [ ] Vitest: `mute.ts` default on; the player's drop rules as pure functions where they can be (`shouldPlay({ state, hidden, muted, lastAt, now })`).
- [ ] Playwright (`e2e/sound.spec.ts`): `addInitScript` installs a fake `AudioContext` / `OfflineAudioContext` (always `running`; nodes are no-ops) and records each `chesster:sound` name in `window.__sounds`. Check: a correct drop in Practice → `move`; the reply → `move`; a wrong (not also-good) drop → `wrong`; an also-good try → nothing; a line's end → `done` once; Skip during a replay → no burst; Explore → then ← → exactly one sound; `setSoundOn(false)` (or the test's mute hook) → silence; the landing, both gallery routes and the game dialog → nothing; a bot game (scripted engine) → `move` per ply and `end` at the end.
- [ ] By ear (record in the As built): Chrome on a direct load of Practice is silent until the first touch, with no console error; macOS Safari; an iPhone with the silent switch both ways if available.
- [ ] `docs/adr/0016-board-sound.md` written.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5313 npm run e2e` green.

## Files likely touched

`src/sound/moveSound.ts` (+ test), `src/sound/synth.ts`, `src/sound/player.ts` (+ test for its pure parts), `src/sound/mute.ts`, `src/sound/useMoveSound.ts`, `src/components/PracticePanel.tsx`, `src/components/ExplorePanel.tsx`, `src/components/GamePanel.tsx`, `e2e/sound.spec.ts` (new), `docs/adr/0016-board-sound.md` (new).

## As built

(to fill in)
