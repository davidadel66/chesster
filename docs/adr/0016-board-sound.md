# Board sound: synthesised, from three panels, one ply at a time

Status: accepted (David, 2026-12-13: "yes go. do all of them", on the UI/UX plan's item 3.2 and the call recorded as decisions #7). Spec: `.scratch/ui-ux/spec.md` (story 20); plan: `.scratch/ui-ux/plan.md` "Sound in full"; decisions: `.scratch/ui-ux/decisions.md` #6 and #7; ticket: `.scratch/ui-ux/issues/13-board-sound.md`.

The board was silent. Every leading app knocks when a piece lands, and the knock carries information a learner uses without looking: a capture sounds heavier, a check has an edge. Recorded sounds need a source and a licence (Lichess's default set is non-free, its others AGPL or non-commercial; Chess.com's are its own), and no candidate had been listened to.

Decided:

- **Synthesised with Web Audio for now** (decisions #7): no files, no licence, no download. Six sounds, and the six names are the seam: **move** (a light knock: a 4 ms band-passed noise burst, a ~150 Hz body, two short wooden modes), **capture** (a heavier, lower knock and a softer second one), **check** (the knock and a faint high tick), **wrong** (a soft low thud, its pitch falling; never a buzzer), **done** (two soft sine notes rising a fourth), **end** (one low bell). `src/sound/synth.ts` renders each as plain samples (pure; a seeded noise), at the audio context's own rate, all brought to one loudness (the RMS of the loudest 50 ms through a 200 Hz high-pass: what a laptop or phone speaker plays), faded out at the end. Recorded CC0 files or the owner's own can replace any of them later under the same name.
- **Which sound a move makes** (`moveSound` in `src/sound/moveSound.ts`): check > promote > castle > capture > move. A mate is a check, en passant a capture. A castle knocks twice, 90 ms apart (king, then rook). A promotion has no sound of its own: it knocks as the capture or the move it is.
- **One ply at a time** (`stepSound`): a sound only when the moves grow by exactly one ply on the same line. A mount, a back step, Home or End, Skip and any jump of more than one ply are silent, so no burst ever plays.
- **Three panels only**: Practice (`PracticePanel`), Explore (`ExplorePanel`, the moves up to the cursor) and the bot game (`GamePanel`), through `useMoveSound` and `useSoundWhen` (`src/sound/useMoveSound.ts`). Never in `Board`, which also draws the game dialog, the Middlegame and book boards and the landing's engine board, several of them looping on timers. The landing, the gallery, the profile and every dialog are silent.
- **The event map** (gains of the master, delays from the move):

  | Event | Sound | Gain | When |
  |---|---|---|---|
  | Your move, dropped or clicked (Practice, the bot game) | its move sound | 1.0 | at once |
  | The opponent's reply; the move rung's own play; the bot's move | its move sound | 1.0 | as it lands (after the 300 ms slide) |
  | A replay's ply | its move sound | 0.4 | after its 180 ms slide |
  | The fork's new reply | its move sound | 1.0 | as it lands, after the 1000 ms hold |
  | Explore: one ply forward (→, a step icon, the branch replay) | its move sound | 1.0 | after the 300 ms slide |
  | A wrong try that flashes (not also good) | wrong | 0.5 | with the flash |
  | A line's end (and "Session done") | done | 1.0 | 350 ms after its last knock, once per line |
  | A bot game's end (mate, draw, Resign) | end | 1.0 | 400 ms after its final move, or after the Resign press (no slide to wait for) |
  | Hint, Skip, an also-good try, toasts, the goal ring | none | | |

  Under reduced motion there is no slide, so there is no delay. Reduced motion never mutes.
- **Playback** (`src/sound/player.ts`, plain Web Audio, no library): one `AudioContext({ latencyHint: 'interactive' })`, made on the first touch or key after a sounding panel mounts (a capture-phase primer on the window for pointerdown, pointerup, touchend, mousedown and keydown that makes the context, builds the six buffers, resumes it with a 400 ms timeout and then removes itself), so nothing is made before a touch and the browser logs no autoplay warning. A context neither running nor suspended (closed, or iOS's `interrupted`) is made again on the next touch. Each play starts a fresh source through its own gain node at a master gain of 0.6, scheduled on the context's clock. **A play is dropped, never queued**, when there is no running context (the first replay plies on a Practise link come before any touch and are lost: accepted), the tab is hidden, sound is off, or the same sound is scheduled within 60 ms of the last.
- **Mute**: `src/sound/mute.ts` holds one flag, on by default, read at every play. The settings gear and `chess-tree:prefs` set it (ticket 14), never the progress record (it merges into the account: muting a phone would mute the laptop).
- **No volume slider and no "reduced sound" query**: the device has a volume; CSSWG #5607 has been open since 2020.
- **The iPhone's silent switch still mutes**: `navigator.audioSession` stays unset (setting its type to `playback` would override the switch and pause the learner's music).

## Considered Options

- **Recorded files now** (Freesound CC0 chess takes, Kenney's interface sounds, or the owner's own pieces): nothing had been listened to, and files add a fetch and a licence line. The names are the seam; swapping is a later change to the player's buffer source only.
- **An `OfflineAudioContext` per sound, or a graph of oscillators per play**: rendering plain samples in TypeScript is the same sound with no audio API at all, so Vitest checks each one's length, start, end, peak and loudness; the player only copies the samples into buffers.
- **Sound in `Board`**: one hook would sound every board, including the dialog's and the landing's looping ones.
- **Howler, use-sound or Tone.js**: about sixty lines of Web Audio do what is needed.
- **Separate sounds for your move and the opponent's, or for Hint, Skip and the ring**: more to learn, nothing more to hear.
- **Sounding only the replay's stop ply**: kept as the fallback if 0.4 sounds busy by ear.

## Consequences

- `window` gets a `chesster:sound` event (`{ name, gain, delayMs }`) for every play that starts: the e2e seam (`e2e/sound.spec.ts` installs a fake `AudioContext` and records them), harmless in production.
- A move made during the opponent's slide knocks within 60 ms of the reply's scheduled knock, and the two are heard as one.
- The gains and delays are first guesses, to be tuned by ear; a WAV render of the six is the quickest way to listen to them outside the app.

## Addendum (ui-ux 29, 2026-12-14): a fourth panel

Masters (ADR 0019) came after this record: `GuessPanel` sounds as Practice does, through the same hooks, so the panels that sound are four (Practice, Explore, Masters, the bot game). Its Skip knocks, since it plays one ply on the board. `Board` still plays nothing.
