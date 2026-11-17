import { existsSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { formatEval, learnerRepliesTo, mistakeMoves, moveKey, positionKey, showableMoves } from '../src/tree/annotations'
import { formatLine, formatPercent, moveLabel, playUci, replayUcis } from '../src/tree/format'
import type { OpeningConfig } from '../src/openings'
import type { EvalTable, NoteTable, OpeningTree, ShowableMove } from '../src/tree/types'
import { dataPath, selectOpeningsWithTree } from './openings-cli'

// Exit quietly when piped into `head`.
process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code !== 'EPIPE') throw err
  process.exit(0)
})

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
const all = process.argv.includes('--all')

/**
 * Per tree move key: the opening name to ground its note in, and (opponent moves, and your first move after the
 * trunk) the max Lichess share over the tree's entries (one per opening since ADR 0008; the three-level data has three).
 */
function treeMoveInfo(tree: OpeningTree): Map<string, { opening: string | null; share?: number }> {
  const treeMoves = new Map<string, { opening: string | null; share?: number }>()
  const trunk = replayUcis(tree.trunk)
  const trunkFen = trunk.length > 0 ? trunk[trunk.length - 1].fen : new Chess().fen()
  for (const band of tree.bands) {
    // Your first move after the trunk (an entry's root learnerMove): the root's name, which is the one after it.
    const first = band.nodes[band.rootId].learnerMove
    if (first) {
      const key = moveKey(trunkFen, first.uci)
      const info = treeMoves.get(key) ?? { opening: band.nodes[band.rootId].opening?.name ?? null }
      if (first.share !== undefined) info.share = Math.max(info.share ?? 0, first.share)
      treeMoves.set(key, info)
    }

    for (const node of Object.values(band.nodes)) {
      if (node.parentId === null || !node.opponentMove) continue
      const parent = band.nodes[node.parentId]
      const oppKey = moveKey(parent.fen, node.opponentMove.uci)
      // Opponent move: the parent's name, which can't reveal your reply (e.g. "…Knight Attack").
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
  return treeMoves
}

/** Prints one opening's review table (`--all`) or missing-note JSONL; returns its trailer line. */
function report(opening: OpeningConfig): string {
  const tree = readJson<OpeningTree>(dataPath(opening.id, 'tree'))
  const { evals } = readJson<EvalTable>(dataPath(opening.id, 'evals'))
  // Before any notes are authored, every move is missing.
  const notesFile = dataPath(opening.id, 'notes')
  const { notes } = existsSync(notesFile) ? readJson<NoteTable>(notesFile) : { notes: {} as NoteTable['notes'] }
  const treeMoves = treeMoveInfo(tree)

  function evalOf(fen: string): string {
    const ev = evals[positionKey(fen)]
    if (!ev) throw new Error(`No eval for ${positionKey(fen)} in ${opening.id} — run npm run build-evals -- ${opening.id}`)
    return formatEval(ev)
  }

  const moves: ShowableMove[] = showableMoves(tree)
  const missing = moves.filter((m) => !Object.hasOwn(notes, m.key))
  // The mistakes' moves (gamification "Deviation drills"): optional notes, listed apart with kind "punish".
  const punishes = mistakeMoves(tree)
  const punishMissing = punishes.filter((m) => !Object.hasOwn(notes, m.key))

  if (all) {
    console.log(`## ${opening.name}\n`)
    console.log('| Line | Move | Eval before→after | Note |')
    console.log('|---|---|---|---|')
    for (const m of moves) {
      const note = Object.hasOwn(notes, m.key) ? notes[m.key].replaceAll('|', '\\|') : '**MISSING**'
      console.log(
        `| ${formatLine(m.lineSan)} | ${moveLabel(m.plyBefore, m.san)} | ${evalOf(m.fenBefore)}→${evalOf(m.fenAfter)} | ${note} |`,
      )
    }
    console.log('')
  } else {
    for (const m of [...missing, ...punishMissing]) {
      const info = treeMoves.get(m.key)
      console.log(
        JSON.stringify({
          openingId: opening.id,
          kind: punishMissing.includes(m) ? 'punish' : 'tree',
          key: m.key,
          line: formatLine(m.lineSan),
          move: moveLabel(m.plyBefore, m.san),
          mover: m.mover,
          role: m.role,
          evalBefore: evalOf(m.fenBefore),
          evalAfter: evalOf(m.fenAfter),
          share: info?.share === undefined ? null : formatPercent(info.share),
          opening: info?.opening ?? null,
          mustNotMention: learnerRepliesTo(tree, m.key),
        }),
      )
    }
  }
  return `# ${opening.id}: ${missing.length}/${moves.length} notes missing, ${punishMissing.length}/${punishes.length} punish notes missing`
}

const trailers = selectOpeningsWithTree().map(report)
if (!all) for (const line of trailers) console.log(line)
