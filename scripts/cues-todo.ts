import { existsSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import type { PieceSymbol } from 'chess.js'
import type { OpeningConfig } from '../src/openings'
import { CUE_PIECES } from '../src/practice/cue'
import { checkCues } from '../src/practice/cueCheck'
import { formatLine, moveLabel, playUci } from '../src/tree/format'
import type { NoteTable, OpeningTree } from '../src/tree/types'
import { dataPath, selectOpeningsWithTree } from './openings-cli'

// Idea cues still to write (practice-fork spec §7): JSONL of your moves missing a cue, each with its note,
// then `# <id>: n/m cues missing` per opening. `-- --all` prints the Markdown review table instead.

// Exit quietly when piped into `head`.
process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code !== 'EPIPE') throw err
  process.exit(0)
})

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
const all = process.argv.includes('--all')
const cell = (text: string): string => text.replaceAll('|', '\\|')

/** The piece a move moves, as a cue's "Piece:" names it (the king for castling). */
function pieceOf(fenBefore: string, uci: string): string {
  const type: PieceSymbol = playUci(new Chess(fenBefore), uci).piece
  return CUE_PIECES['pnbrqk'.indexOf(type)]
}

/** Prints one opening's review table (`--all`) or missing-cue JSONL; returns its trailer line. */
function report(opening: OpeningConfig): string {
  const tree = readJson<OpeningTree>(dataPath(opening.id, 'tree'))
  const notesFile = dataPath(opening.id, 'notes')
  const table: NoteTable = existsSync(notesFile) ? readJson<NoteTable>(notesFile) : { notes: {} }
  const { rows, orphans } = checkCues(tree, table)
  const missing = rows.filter((r) => r.cue === undefined)

  if (all) {
    console.log(`## ${opening.name}\n`)
    console.log('| Move | Line | Cue | Note | Check | Unchecked |')
    console.log('|---|---|---|---|---|---|')
    for (const r of rows) {
      const check = r.cue === undefined ? '' : r.violations.length === 0 ? 'ok' : `**${r.violations.join('; ')}**`
      console.log(
        `| ${moveLabel(r.move.plyBefore, r.move.san)} | ${formatLine(r.move.lineSan)} | ${r.cue === undefined ? '**MISSING**' : cell(r.cue)} | ${cell(r.note ?? '**NO NOTE**')} | ${cell(check)} | ${r.unchecked.join(', ')} |`,
      )
    }
    for (const key of orphans) console.log(`| | | ${cell(String(table.cues?.[key]))} | | **ORPHAN key=${cell(key)}** | |`)
    console.log('')
  } else {
    for (const r of missing) {
      console.log(
        JSON.stringify({
          openingId: opening.id,
          key: r.move.key,
          move: moveLabel(r.move.plyBefore, r.move.san),
          san: r.move.san,
          piece: pieceOf(r.move.fenBefore, r.move.uci),
          line: formatLine(r.move.lineSan),
          note: r.note ?? null,
        }),
      )
    }
  }
  const invalid = rows.filter((r) => r.violations.length > 0).length + orphans.length
  return `# ${opening.id}: ${missing.length}/${rows.length} cues missing${invalid > 0 ? `, ${invalid} failing the check` : ''}`
}

const trailers = selectOpeningsWithTree().map(report)
for (const line of trailers) console.log(line)
