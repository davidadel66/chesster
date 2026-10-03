import { existsSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { formatEval, learnerRepliesTo, moveKey, positionKey, showableMoves } from '../src/tree/annotations'
import { formatLine, formatPercent, moveLabel, playUci } from '../src/tree/format'
import type { EvalTable, NoteTable, OpeningTree, ShowableMove } from '../src/tree/types'

const TREE_FILE = 'src/data/italian.tree.json'
const EVALS_FILE = 'src/data/italian.evals.json'
const NOTES_FILE = 'src/data/italian.notes.json'

// Exit quietly when piped into `head`.
process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code !== 'EPIPE') throw err
  process.exit(0)
})

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
const tree = readJson<OpeningTree>(TREE_FILE)
const { evals } = readJson<EvalTable>(EVALS_FILE)
// Before any notes are authored, every move is missing.
const { notes } = existsSync(NOTES_FILE) ? readJson<NoteTable>(NOTES_FILE) : { notes: {} as NoteTable['notes'] }

/** Per tree move key: the opening name to ground its note in, and (opponent moves) the max Lichess share. */
const treeMoves = new Map<string, { opening: string | null; share?: number }>()
for (const band of tree.bands) {
  for (const node of Object.values(band.nodes)) {
    if (node.parentId === null || !node.opponentMove) continue
    const parent = band.nodes[node.parentId]
    const oppKey = moveKey(parent.fen, node.opponentMove.uci)
    // Opponent move: the parent's name, which can't reveal White's reply (e.g. "…Knight Attack").
    const opp = treeMoves.get(oppKey) ?? { opening: parent.opening?.name ?? null, share: 0 }
    opp.share = Math.max(opp.share ?? 0, node.opponentMove.share)
    treeMoves.set(oppKey, opp)

    if (node.learnerMove) {
      const chess = new Chess(parent.fen)
      playUci(chess, node.opponentMove.uci)
      const learnerKey = moveKey(chess.fen(), node.learnerMove.uci)
      if (!treeMoves.has(learnerKey)) treeMoves.set(learnerKey, { opening: node.opening?.name ?? null })
    }
  }
}

function evalOf(fen: string): string {
  const ev = evals[positionKey(fen)]
  if (!ev) throw new Error(`No eval for ${positionKey(fen)} — run npm run build-evals`)
  return formatEval(ev)
}

const moves: ShowableMove[] = showableMoves(tree)

if (process.argv.includes('--all')) {
  console.log('| Line | Move | Eval before→after | Note |')
  console.log('|---|---|---|---|')
  for (const m of moves) {
    const note = Object.hasOwn(notes, m.key) ? notes[m.key].replaceAll('|', '\\|') : '**MISSING**'
    console.log(
      `| ${formatLine(m.lineSan)} | ${moveLabel(m.plyBefore, m.san)} | ${evalOf(m.fenBefore)}→${evalOf(m.fenAfter)} | ${note} |`,
    )
  }
} else {
  const missing = moves.filter((m) => !Object.hasOwn(notes, m.key))
  for (const m of missing) {
    const info = treeMoves.get(m.key)
    console.log(
      JSON.stringify({
        key: m.key,
        line: formatLine(m.lineSan),
        move: moveLabel(m.plyBefore, m.san),
        mover: m.mover,
        evalBefore: evalOf(m.fenBefore),
        evalAfter: evalOf(m.fenAfter),
        share: info?.share === undefined ? null : formatPercent(info.share),
        opening: info?.opening ?? null,
        mustNotMention: learnerRepliesTo(tree, m.key),
      }),
    )
  }
  console.log(`# ${missing.length}/${moves.length} notes missing`)
}
