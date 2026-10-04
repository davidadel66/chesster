import { DEFAULT_POSITION } from 'chess.js'
import { lineMoves, replayUcis } from './format'
import type { Evaluation, OpeningTree, ShowableMove } from './types'

/** The first 4 FEN fields (placement, side, castling, en passant): the position without its clocks. */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

/** Identifies a move by the position it's played from (clocks ignored) and its standard UCI. */
export function moveKey(fenBefore: string, uci: string): string {
  return `${positionKey(fenBefore)}|${uci}`
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** lichess `ui/lib/src/ceval/winningChances.ts`. */
const rawWinningChances = (cp: number) => 2 / (1 + Math.exp(-0.00368208 * cp)) - 1

const RESULT_CHANCES = { '1-0': 1, '0-1': -1, '1/2-1/2': 0 } as const
const RESULT_LABELS = { '1-0': '1-0', '0-1': '0-1', '1/2-1/2': '½-½' } as const

/**
 * White's winning chances: cp clamped to ±1000; mate scored as a cp beyond that, shorter = bigger
 * (both strictly inside (−1, 1)); a game result is exactly 1, −1 or 0.
 */
export function winningChances(ev: Evaluation): number {
  if ('result' in ev) return RESULT_CHANCES[ev.result]
  if ('mate' in ev) return rawWinningChances(Math.sign(ev.mate) * (21 - Math.min(10, Math.abs(ev.mate))) * 100)
  return rawWinningChances(clamp(ev.cp, -1000, 1000))
}

/** A sortable number in White's view: cp as is; mates beyond any cp (faster = more extreme); results beyond mates. */
export function evalScore(ev: Evaluation): number {
  if ('result' in ev) return ev.result === '1-0' ? 1e6 : ev.result === '0-1' ? -1e6 : 0
  if ('mate' in ev) return ev.mate > 0 ? 100000 - ev.mate : -100000 - ev.mate
  return ev.cp
}

/** White's share of the eval bar: in (0, 1), or exactly 1 / 0 / 0.5 for a game result. */
export function whiteShare(ev: Evaluation): number {
  return (winningChances(ev) + 1) / 2
}

/** `+0.3`, `-0.7`, `0.0` (pawns, one decimal, clamped to ±99), `#3` / `#-2`, or `1-0` / `0-1` / `½-½`. */
export function formatEval(ev: Evaluation): string {
  if ('result' in ev) return RESULT_LABELS[ev.result]
  if ('mate' in ev) return `#${ev.mate}`
  const v = Math.round(clamp(ev.cp, -9900, 9900) / 10) / 10
  if (v > 0) return `+${v.toFixed(1)}`
  if (v < 0) return v.toFixed(1)
  return '0.0'
}

/** Every line the app can show: for each band in order, each node in `Object.keys` order, its `lineMoves`. */
function* allLines(tree: OpeningTree) {
  for (const band of tree.bands) {
    for (const id of Object.keys(band.nodes)) yield lineMoves(tree, band, id)
  }
}

/** Every FEN the app can display: the initial position, then each line's fens; deduped by positionKey, first kept. */
export function showablePositions(tree: OpeningTree): string[] {
  const byKey = new Map<string, string>([[positionKey(DEFAULT_POSITION), DEFAULT_POSITION]])
  for (const line of allLines(tree)) {
    for (const { fen } of line) {
      const key = positionKey(fen)
      if (!byKey.has(key)) byKey.set(key, fen)
    }
  }
  return [...byKey.values()]
}

/** Every move the app can display, in `showablePositions` traversal order; deduped by moveKey, first kept. */
export function showableMoves(tree: OpeningTree): ShowableMove[] {
  const byKey = new Map<string, ShowableMove>()
  for (const line of allLines(tree)) {
    line.forEach(({ san, uci, fen }, i) => {
      const fenBefore = i === 0 ? DEFAULT_POSITION : line[i - 1].fen
      const key = moveKey(fenBefore, uci)
      if (byKey.has(key)) return
      byKey.set(key, {
        key,
        fenBefore,
        fenAfter: fen,
        uci,
        san,
        mover: i % 2 === 0 ? 'white' : 'black',
        plyBefore: i,
        lineSan: line.slice(0, i + 1).map((m) => m.san),
      })
    })
  }
  return [...byKey.values()]
}

/**
 * The distinct White SANs, first seen first, played right after the Black move `key` anywhere in the app:
 * the next trunk move for a trunk Black move, else every tree learner reply to an opponent move with this key.
 * `[]` for White moves and unknown keys.
 */
export function learnerRepliesTo(tree: OpeningTree, key: string): string[] {
  const replies = new Set<string>()

  const trunk = replayUcis(tree.trunk)
  for (let i = 1; i + 1 < trunk.length; i += 2) {
    if (moveKey(trunk[i - 1].fen, trunk[i].uci) === key) replies.add(trunk[i + 1].san)
  }

  for (const band of tree.bands) {
    for (const node of Object.values(band.nodes)) {
      if (node.parentId === null || !node.opponentMove || !node.learnerMove) continue
      if (moveKey(band.nodes[node.parentId].fen, node.opponentMove.uci) === key) replies.add(node.learnerMove.san)
    }
  }
  return [...replies]
}
