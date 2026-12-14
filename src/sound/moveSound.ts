import { Chess } from 'chess.js'
import { playUci } from '../tree/format'

/** The six sounds (ADR 0016): synthesised for now; recorded files can replace them under the same names. */
export type SoundName = 'move' | 'capture' | 'check' | 'wrong' | 'done' | 'end'

/** What a move sounds like, before it is played as the six sounds. */
export type MoveSound = 'check' | 'capture' | 'move' | 'castle' | 'promote'

/** A move as chess.js reports it: its SAN and its flags ('c' capture, 'e' en passant, 'k'/'q' castling, 'p' promotion). */
export interface PlayedMove {
  san: string
  flags: string
}

/** One sound of a ply, `atMs` after the ply's first. */
export interface Knock {
  name: SoundName
  atMs: number
}

/** A ply's sound and how it is played. */
export interface PlySound {
  sound: MoveSound
  knocks: Knock[]
}

/** The second knock of a castle: the rook after the king. */
export const CASTLE_GAP_MS = 90

const isCapture = (move: PlayedMove) => move.flags.includes('c') || move.flags.includes('e')

/** check > promote > castle > capture > move: a mate is a check, en passant a capture. */
export function moveSound(move: PlayedMove): MoveSound {
  if (/[+#]/.test(move.san)) return 'check'
  if (move.flags.includes('p')) return 'promote'
  if (move.flags.includes('k') || move.flags.includes('q')) return 'castle'
  if (isCapture(move)) return 'capture'
  return 'move'
}

/** The move's sound as the six play it: a castle knocks twice; a promotion, which has none of its own, as its capture or move. */
export function plySound(move: PlayedMove): PlySound {
  const sound = moveSound(move)
  const knock = (name: SoundName): Knock => ({ name, atMs: 0 })
  switch (sound) {
    case 'castle':
      return { sound, knocks: [knock('move'), { name: 'move', atMs: CASTLE_GAP_MS }] }
    case 'promote':
      return { sound, knocks: [knock(isCapture(move) ? 'capture' : 'move')] }
    default:
      return { sound, knocks: [knock(sound)] }
  }
}

/**
 * The sound of the moves' change (standard UCI from the initial position): the added ply's when `next` is `prev`
 * plus exactly one ply, else none (a mount, a back step, a jump, another line, a ply that can't be played).
 */
export function stepSound(prev: readonly string[], next: readonly string[]): PlySound | null {
  if (next.length !== prev.length + 1 || prev.some((uci, i) => next[i] !== uci)) return null
  const chess = new Chess()
  try {
    for (const uci of prev) playUci(chess, uci)
    return plySound(playUci(chess, next[prev.length]))
  } catch {
    return null
  }
}
