# 13: Board sound

Status: done (merged into master at 9773af5)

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

### What exists

- **`src/sound/moveSound.ts`** (pure, `moveSound.test.ts`): `SoundName` (the six), `moveSound({ san, flags })` (check > promote > castle > capture > move), `plySound(move)` (how a move plays as the six: a castle `move` twice, 90 ms apart, `CASTLE_GAP_MS`; a promotion as its `capture` or `move`), and `stepSound(prev, next)` → the added ply's `PlySound` only when `next` is `prev` plus one ply on the same line (replayed with chess.js through `playUci`), else `null` (also for a ply that can't be played).
- **`src/sound/synth.ts`** (pure, `synth.test.ts`): `renderSound(name, rate)` → `Float32Array` of plain samples; `loudness(samples, rate)`; `SOUND_NAMES`. move 110 ms (a 4 ms noise burst band-passed at 2.6 kHz, a 150 Hz body, 720 Hz and 1240 Hz wooden modes), capture 170 ms (the same lower and longer, a burst at 1.7 kHz, a 125 Hz body, and a half-level move knock 45 ms later), check 190 ms (the move knock and a 2093 Hz tick at 35 ms, 0.16), wrong 260 ms (a 150→95 Hz falling sine with its octave and a 320 Hz noise puff, 6 ms attack), done 660 ms (E5 then A5 120 ms later, soft sines with a touch of octave), end 800 ms (a bell on 392 Hz: partials 0.5, 1, 1.2, 1.5, 2, 2.67). Each is scaled to loudness 0.11 and faded over its last 10 ms; peaks 0.23 (done) to 0.91 (move).
- **`src/sound/player.ts`**: pure `shouldPlay({ state, hidden, muted, lastAt, now })` and `needsRebuild(state)` (tested in `player.test.ts`), then the runtime: `armSound()` (the capture-phase primer), `play(name, { gain, delayMs })`, `MASTER_GAIN` 0.6, `REPEAT_MS` 60, and the `chesster:sound` event (`SoundEventDetail`).
- **`src/sound/mute.ts`**: `soundOn()` / `setSoundOn(on)`, on by default (tested). Ticket 14 wires it to the gear and `chess-tree:prefs`.
- **`src/sound/useMoveSound.ts`**: `useMoveSound(moves, { quiet, landMs })` and `useSoundWhen(on, name, { landMs, afterMs, gain })`, both arming the primer on mount; the event map's numbers: `QUIET_GAIN` 0.4, `WRONG_GAIN` 0.5, `DONE_AFTER_MS` 350, `END_AFTER_MS` 400. `landMs` is zeroed under reduced motion.
- **Wiring**: `PracticePanel` (`useMoveSound(drill.moves)`, quiet for a ply inside the replay (`replayed = replayTo > 0 && ply <= replayTo`, now also what picks the board's 180 ms slide); `landMs` 0 for your move dropped or clicked (`dropped`, the ply `submit` played), 180 for a replay ply, else 300; `play('wrong', 0.5)` where the flash is set; `useSoundWhen(complete, 'done', …)`), `ExplorePanel` (`useMoveSound` over the moves up to the cursor, `landMs` `BOARD_ANIMATION_MS`), `GamePanel` (`useMoveSound(moves)`, `landMs` 0 after your move, 300 after the bot's; `useSoundWhen(over, 'end', …)`). `BOARD_SLIDE_MS` (300, react-chessboard's default slide) is in `src/motion.ts`. `Board` is untouched.
- **`e2e/sound.spec.ts`** (10 tests): a fake `AudioContext` / `OfflineAudioContext` by `addInitScript` that counts contexts made, every `chesster:sound` kept in `window.__sounds`. Your move → `move` at 0 and the reply → `move` at 300, nothing and no context before the first touch; a wrong try → `wrong` at 0.5, an also-good one → nothing; a line's end → `done` once, its last knock's delay + 350; the next line's replay → knocks at 0.4 after 180 ms, and Space mid-replay jumps more than one ply with no sound after it; muted → silence, back on → the next move knocks; Explore → one knock at 300, Home, ← and End silent; a reply chip's branch → a knock per ply; the bot game → the bot's knock at 300, yours at 0, the bot's answer at 300, Resign → `end` once at 400; the landing (clicked, scrolled), both gallery routes (stepped), the signed-out profile and a game's dialog (stepped) → no sound and no context; reduced motion → the reply at 0.
- **`docs/adr/0016-board-sound.md`**.

### Two-way doors decided

- **The synthesis renders plain samples in TypeScript** rather than an `OfflineAudioContext` or a node graph per play (the ticket left it open): the same sounds with no audio API, so Vitest checks each one's length, start, end, peak and the six's equal loudness; the player copies the samples into one `AudioBuffer` each, at the context's own sample rate (built on the first touch, so nothing is resampled). A recorded file can replace one by filling the same buffer.
- **"Same loudness" is measured** as the RMS of the loudest 50 ms through a 200 Hz high-pass (`loudness`), so a low thud is not counted loud for sound a laptop or phone speaker barely plays. The test checks the measure on known sines first (a 1 kHz sine of 0.5 reads 0.354; a 50 Hz sine under a tenth), then the six within 1 dB.
- **Delays are scheduled on the audio clock** (`source.start(currentTime + delay)`), not timers: exact, never cancelled by a re-render or a remount. The 60 ms repeat rule compares scheduled start times, either side: a castle's two knocks (90 ms apart) both play, a duplicate doesn't, and a move made during the opponent's 300 ms slide lands within 60 ms of the reply's knock and the two are heard as one (the e2e plays at a human pace for this reason).
- **The primer is armed when a sounding panel mounts**, not when the module loads: the landing, gallery and profile never make a context. The click that opened Practice came before the panel, so its first replay plies are dropped until the next touch (the verifier's "acceptable").
- **Your own move knocks at once in the bot game too** (the ticket's table said "after the slide" for both there): one rule with Practice's "drop or click, at once"; a dropped piece has no slide.
- **The event's detail is `{ name, gain, delayMs }`**, not the bare name: the e2e checks the replay's 0.4 and each delay with it.
- **`useSoundWhen` plays on the rise of a flag within one mount**: Practice mounted again on a completed line (back from a bot game) does not sound "done" again, and a stop that arrives with the last move keeps the panel (App's key), so "Session done" sounds once. After Resign, `end` comes 400 ms after the press.
- **The replay stays at 0.4 on every ply** (not only the stop ply): if it sounds busy by ear, the fallback is a small change to PracticePanel's call (no knock for a replay ply but the last, `ply === replayTo`).
- **The six buffers are built inside the first touch** (as the ticket says), about 20 ms once per page on this machine under load (`time-render.ts`); building each on its first play instead would spread that, if it is ever felt.
- **The e2e mutes through the app's own module** (`import('/src/sound/mute.ts')` from the page, which the dev server serves as the instance the app uses): no test-only global in the app.

### By ear

Not listened to here (no audio output in this environment). What was checked instead, with real Web Audio in Chromium under Chrome's own autoplay policy (`--autoplay-policy=user-gesture-required`; scripts `real-audio.mjs` and `real-audio-explore.mjs` in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/13/`): a direct load of Practice makes no context, plays nothing and logs nothing; the first click makes a running 48 kHz context and both knocks (yours at 0, the reply at 300) play; in Explore a first gesture that is itself → plays its own knock. macOS Safari and an iPhone (silent switch both ways) were not available (no WebKit build here; the suite is Chromium only): for the owner. The six sounds are rendered at the master gain as WAV files in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/13/wav/` (`afplay move.wav`), by `render-wavs.ts` beside them.

### Look

Sound draws nothing: the shots of Explore, Practice (start, end, as Black) and the bot game (playing, over) at 1440×900, 1366×650, 1100×800 and 390×844, through the repo's shots set (`shots.sh` in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/13/`), are byte-identical before and after (`before/`, `after/` there).

### Checks

After merging `feat/ui-ux` (tickets 12, 15 and 18 in; one conflict, PracticePanel's imports, both kept): `npm run lint` clean, `npm test` 92 files / 3136 passed, `npm run build` green. Playwright on port 5313: `e2e/sound.spec.ts` 10 of 10. Before the merge, `sound`, `practice-result`, `bots`, `chapters`, `daily-loop`, `explore-sizes` and `app` ran 156 of 157 (the tree's zoom-control test failed once and passed alone). After the merge, the same plus `board` ran 153 of 155: `app.spec.ts:211` (the moves panel at load) passed alone; `app.spec.ts:779` (branch replay: cancel and replay, whose `IMMEDIATE` cursor checks are timing-bound) fails under load either way, 4 of 4 with `--repeat-each=4` with the Explore sound hook and 2 of 4 with it taken out, at a load average of about 39 from other tickets' suites, and passed alone: load, not sound.

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
