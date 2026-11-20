/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { AVAILABLE } from '../openings'
import { checkCues, cueProblems, yourMoves } from '../practice/cueCheck'
import { showableMoves } from '../tree/annotations'
import type { NoteTable, OpeningTree } from '../tree/types'

// Invariants on the REAL committed idea cues (practice-fork spec §7 "Cues are data"): the `cues` table inside
// each opening's notes file. An opening that has the table must have a valid cue for every one of your moves;
// every problem is collected into one assertion, so a cue author sees all of them in a single run. Each reads
//   `MISSING <move label> in <line> [key=<moveKey>]`, `<move> in <line> [key=…]: <rule broken> — "<cue>"`
// or `ORPHAN [key=…]`.

/**
 * The openings whose cues are written: each must have the table. Ticket 07 adds an opening here as its cues
 * land; when the list is every AVAILABLE opening, replace it with AVAILABLE.
 */
const CUED: readonly string[] = ['italian', 'ruy-lopez', 'scotch', 'london', 'queens-gambit', 'kings-pawn', 'sicilian', 'french', 'caro-kann', 'scandinavian', 'queens-pawn', 'dutch']

const read = <T>(id: string, kind: 'tree' | 'notes'): T =>
  JSON.parse(readFileSync(new URL(`./${id}.${kind}.json`, import.meta.url), 'utf8')) as T

describe('cued openings', () => {
  it('are all available, and the Italian is one of them', () => {
    expect(CUED.filter((id) => !(AVAILABLE as readonly string[]).includes(id))).toEqual([])
    expect(CUED).toContain('italian')
  })

  it('a table with one cue missing fails, naming the move', () => {
    const tree = read<OpeningTree>('italian', 'tree')
    const table = read<NoteTable>('italian', 'notes')
    const ng5 = yourMoves(tree).find((m) => m.san === 'Ng5')
    if (!ng5 || !table.cues) throw new Error('fixture: the Italian has 4.Ng5 and a cues table')
    const { [ng5.key]: _dropped, ...rest } = table.cues
    const problems = cueProblems(checkCues(tree, { ...table, cues: rest }))
    expect(problems).toEqual([`MISSING 4.Ng5 in 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 [key=${ng5.key}]`])
  })

  it('the Italian has 57 cues, one per move of yours', () => {
    const tree = read<OpeningTree>('italian', 'tree')
    const cues = read<NoteTable>('italian', 'notes').cues ?? {}
    expect(yourMoves(tree)).toHaveLength(57)
    expect(Object.keys(cues)).toHaveLength(57)
  })
})

describe.each([...AVAILABLE])('%s.notes.json cues', (id) => {
  const TREE = read<OpeningTree>(id, 'tree')
  const TABLE = read<NoteTable>(id, 'notes')
  const required = CUED.includes(id)

  it(required ? 'has a cues table' : 'has a cues table only once it is listed in CUED', () => {
    // An unlisted opening with a table would be checked below but not required: list it.
    expect(TABLE.cues !== undefined).toBe(required)
  })

  // Openings without the table are skipped until their cues are written (ticket 07).
  describe.skipIf(TABLE.cues === undefined)('the table', () => {
    const CUES = TABLE.cues ?? {}
    const MOVES = yourMoves(TREE)

    it('has a valid cue for every move of yours, and none for anything else', () => {
      expect(cueProblems(checkCues(TREE, TABLE))).toEqual([])
    })

    it('covers exactly your moves (derived here from showableMoves by colour, not by role)', () => {
      const you = TREE.learner === 'white' ? 'w' : 'b'
      const mine = showableMoves(TREE).filter((m) => m.fenBefore.split(' ')[1] === you)
      expect(mine.map((m) => m.key)).toEqual(MOVES.map((m) => m.key))
      expect(Object.keys(CUES)).toEqual(mine.map((m) => m.key)) // and in that order
    })

    // Re-derived with chess.js alone, so the give-away check does not rest on the checker.
    it("no cue contains its move's SAN or destination square, and no castling cue says castl…", () => {
      const offenders: string[] = []
      for (const m of MOVES) {
        const cue = CUES[m.key]
        if (typeof cue !== 'string') continue
        const played = new Chess(m.fenBefore).move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })
        const lower = cue.toLowerCase()
        const san = played.san.replace(/[+#]/g, '')
        if (lower.includes(san.toLowerCase())) offenders.push(`${played.san}: names the move — "${cue}"`)
        if (lower.includes(played.to)) offenders.push(`${played.san}: names ${played.to} — "${cue}"`)
        if (san.startsWith('O-O') && lower.includes('castl')) offenders.push(`${played.san}: says castl… — "${cue}"`)
      }
      expect(offenders).toEqual([])
    })

    it('no cue is used more than three times (cues should not read as a few phrases repeated)', () => {
      const count = new Map<string, number>()
      for (const cue of Object.values(CUES)) count.set(cue, (count.get(cue) ?? 0) + 1)
      expect([...count].filter(([, n]) => n > 3).map(([cue, n]) => `${n}× "${cue}"`)).toEqual([])
    })
  })
})
