import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Side } from '../openings'
import { bandLine, lineMoves, playUci, replayUcis } from './format'
import { mistakesOf } from './types'
import type { BandTree, Evaluation, OpeningTree, ShowableMove, TreeNode } from './types'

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

/** `evalScore` from `side`'s view: White's number as is, negated for Black (higher = better for that side). */
export function povScore(ev: Evaluation, side: Side): number {
  return side === 'white' ? evalScore(ev) : -evalScore(ev)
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

/**
 * The mistakes' lines (gamification "Deviation drills"): for each band and node with mistakes, the node's line
 * plus the mistake and its punish. The Explore row and Punish mode show these positions and moves.
 */
function* mistakeLines(tree: OpeningTree) {
  for (const band of tree.bands) {
    for (const id of Object.keys(band.nodes)) {
      const node = band.nodes[id]
      const mistakes = mistakesOf(node)
      if (mistakes.length === 0) continue
      const line = lineMoves(tree, band, id)
      for (const m of mistakes) {
        const chess = new Chess(node.fen)
        const mistake = playUci(chess, m.uci)
        const afterMistake = chess.fen()
        const punish = playUci(chess, m.punish.uci)
        yield [
          ...line,
          { san: mistake.san, uci: m.uci, fen: afterMistake },
          { san: punish.san, uci: m.punish.uci, fen: chess.fen() },
        ]
      }
    }
  }
}

/** The key of a mistake's punishing move: played from the position after the mistake. */
export function punishKey(node: TreeNode, mistake: { uci: string; punish: { uci: string } }): string {
  const chess = new Chess(node.fen)
  playUci(chess, mistake.uci)
  return moveKey(chess.fen(), mistake.punish.uci)
}

/** The keys of your punishing moves in one level's tree (progress's punish index), deduped, in node order. */
export function punishKeys(band: BandTree): string[] {
  const keys = new Set<string>()
  for (const node of Object.values(band.nodes)) for (const m of mistakesOf(node)) keys.add(punishKey(node, m))
  return [...keys]
}

/** Every FEN the app can display: the initial position, then each line's fens; deduped by positionKey, first kept. */
export function showablePositions(tree: OpeningTree): string[] {
  const byKey = new Map<string, string>([[positionKey(DEFAULT_POSITION), DEFAULT_POSITION]])
  for (const line of [...allLines(tree), ...mistakeLines(tree)]) {
    for (const { fen } of line) {
      const key = positionKey(fen)
      if (!byKey.has(key)) byKey.set(key, fen)
    }
  }
  return [...byKey.values()]
}

/**
 * Every move the app can display (each level's band line included), in `showablePositions` traversal order;
 * deduped by moveKey, first kept.
 */
export function showableMoves(tree: OpeningTree): ShowableMove[] {
  return movesOf(tree, allLines(tree))
}

/**
 * The mistakes' moves (each mistake, then its punish), deduped by key and without the tree's own moves: the
 * notes these can carry are optional (`notes-todo` lists them apart), the evals are not (`showablePositions`).
 */
export function mistakeMoves(tree: OpeningTree): ShowableMove[] {
  const own = new Set(showableMoves(tree).map((m) => m.key))
  return movesOf(tree, mistakeLines(tree)).filter((m) => !own.has(m.key))
}

function movesOf(tree: OpeningTree, lines: Iterable<{ san: string; uci: string; fen: string }[]>): ShowableMove[] {
  const byKey = new Map<string, ShowableMove>()
  for (const line of lines) {
    line.forEach(({ san, uci, fen }, i) => {
      const fenBefore = i === 0 ? DEFAULT_POSITION : line[i - 1].fen
      const key = moveKey(fenBefore, uci)
      if (byKey.has(key)) return
      const mover = i % 2 === 0 ? 'white' : 'black'
      byKey.set(key, {
        key,
        fenBefore,
        fenAfter: fen,
        uci,
        san,
        mover,
        role: mover === tree.learner ? 'learner' : 'opponent',
        plyBefore: i,
        lineSan: line.slice(0, i + 1).map((m) => m.san),
      })
    })
  }
  return [...byKey.values()]
}

/**
 * The keys of your moves in one level's tree (progress's membership index), deduped, first seen first: your
 * band-line moves (the trunk's, plus the root's first move), then each node's `learnerMove` in `Object.keys`
 * order. The same set as `showableMoves` on that level alone, filtered to your moves, without replaying
 * every line from the start.
 */
export function yourMoveKeys(tree: OpeningTree, band: BandTree): string[] {
  const keys = new Set(bandLineKeys(tree, band))
  for (const node of Object.values(band.nodes)) {
    const key = learnerMoveKey(band, node)
    if (key !== null) keys.add(key)
  }
  return [...keys]
}

/** The keys of your moves in a level's band line (the trunk's, plus the root's first move), in order. */
export function bandLineKeys(tree: OpeningTree, band: BandTree): string[] {
  const line = replayUcis(bandLine(tree, band))
  const keys: string[] = []
  for (let i = tree.learner === 'white' ? 0 : 1; i < line.length; i += 2) {
    keys.push(moveKey(i === 0 ? DEFAULT_POSITION : line[i - 1].fen, line[i].uci))
  }
  return keys
}

/** The key of a node's `learnerMove`, played after its opponent move; null for the root or a node without one. */
export function learnerMoveKey(band: BandTree, node: TreeNode): string | null {
  if (node.parentId === null || !node.opponentMove || !node.learnerMove) return null
  const chess = new Chess(band.nodes[node.parentId].fen)
  playUci(chess, node.opponentMove.uci)
  return moveKey(chess.fen(), node.learnerMove.uci)
}

/**
 * Your distinct SANs, first seen first, played right after the opponent move `key` anywhere in the app: the
 * next band-line move for a band-line opponent move (so the trunk's last move gets each level's first move, in
 * level order), else every tree learner reply to an opponent move with this key. Parity follows the tree's
 * side. `[]` for your own moves and unknown keys.
 */
export function learnerRepliesTo(tree: OpeningTree, key: string): string[] {
  const replies = new Set<string>()

  // Opponent moves sit at the band line's odd indices in a White tree, its even ones in a Black tree.
  const firstOpponentPly = tree.learner === 'white' ? 1 : 0
  for (const band of tree.bands) {
    const line = replayUcis(bandLine(tree, band))
    for (let i = firstOpponentPly; i + 1 < line.length; i += 2) {
      const fenBefore = i === 0 ? DEFAULT_POSITION : line[i - 1].fen
      if (moveKey(fenBefore, line[i].uci) === key) replies.add(line[i + 1].san)
    }
  }

  for (const band of tree.bands) {
    for (const node of Object.values(band.nodes)) {
      if (node.parentId === null || !node.opponentMove || !node.learnerMove) continue
      if (moveKey(band.nodes[node.parentId].fen, node.opponentMove.uci) === key) replies.add(node.learnerMove.san)
    }
  }
  return [...replies]
}
