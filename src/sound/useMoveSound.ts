import { useEffect, useEffectEvent, useRef } from 'react'
import { prefersReducedMotion } from '../motion'
import { stepSound } from './moveSound'
import type { SoundName } from './moveSound'
import { armSound, play } from './player'

// The event map's gains and pauses (ADR 0016): first guesses, tuned by ear.
/** A replay's plies, under the moves you play and answer. */
export const QUIET_GAIN = 0.4
/** A wrong try (not also good), with its flash. */
export const WRONG_GAIN = 0.5
/** A line's end ("done"), after its last knock. */
export const DONE_AFTER_MS = 350
/** A bot game's end ("end"), after its final move. */
export const END_AFTER_MS = 400

/** When a sound waits for the piece's slide: its length, or none under reduced motion (there is no slide). */
const landed = (landMs: number) => (prefersReducedMotion() ? 0 : landMs)

/**
 * The board's move sound (ADR 0016), from the panels that play moves (Practice, Explore, the bot game, and Masters,
 * ADR 0019), never from `Board`. A sound only when `moves` (standard UCI from the start) grow by exactly one ply: a mount, a
 * back step or a jump is silent. `landMs`: the slide of that ply, so the knock comes as the piece lands; `quiet`:
 * a replay's ply, at 0.4.
 */
export function useMoveSound(moves: readonly string[], { quiet = false, landMs = 0 }: { quiet?: boolean; landMs?: number } = {}): void {
  const prev = useRef(moves)
  const sound = useEffectEvent(() => {
    const step = stepSound(prev.current, moves)
    prev.current = moves
    if (step === null) return
    for (const knock of step.knocks) play(knock.name, { gain: quiet ? QUIET_GAIN : 1, delayMs: landed(landMs) + knock.atMs })
  })
  const line = moves.join(' ')
  useEffect(() => sound(), [line])
  useEffect(armSound, [])
}

/**
 * Plays `name` when `on` turns true while mounted (never on a mount with it already true): a line's end, a game's.
 * `landMs` is the last move's slide (none under reduced motion), `afterMs` the pause after it.
 */
export function useSoundWhen(on: boolean, name: SoundName, { landMs = 0, afterMs = 0, gain = 1 }: { landMs?: number; afterMs?: number; gain?: number } = {}): void {
  const was = useRef(on)
  const sound = useEffectEvent(() => {
    const rose = on && !was.current
    was.current = on
    if (rose) play(name, { gain, delayMs: landed(landMs) + afterMs })
  })
  useEffect(() => sound(), [on])
  useEffect(armSound, [])
}
