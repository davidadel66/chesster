import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { moveKey } from '../tree/annotations'
import type { NoteTable, OpeningTree, TreeNode } from '../tree/types'
import { parseCue } from './cue'
import { checkCue, checkCues, cueProblems } from './cueCheck'

/** The move `uci` after the SAN line `before`, as the checker takes it. */
function at(before: string, uci: string): { fenBefore: string; uci: string } {
  const chess = new Chess()
  for (const san of before.split(' ').filter(Boolean)) chess.move(san)
  return { fenBefore: chess.fen(), uci }
}

const E4 = at('', 'e2e4')
const NG5 = at('e4 e5 Nf3 Nc6 Bc4 Nf6', 'f3g5')
const D3 = at('e4 e5 Nf3 Nc6 Bc4 Nf6', 'd2d3')
const EXD5 = at('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5', 'e4d5')
const NXF7 = at('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5', 'g5f7')
const QF3 = at('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7', 'd1f3')
const CASTLE = at('e4 e5 Nf3 Nc6 Bc4 Bc5', 'e1g1')

describe('parseCue', () => {
  it('splits an optional leading piece from the text', () => {
    expect(parseCue('Knight: hit f7 again')).toEqual({ piece: 'Knight', text: 'hit f7 again' })
    expect(parseCue('claim the centre')).toEqual({ piece: null, text: 'claim the centre' })
  })
})

describe('checkCue: cues that pass', () => {
  it('a square the moved piece attacks, with nothing left unchecked', () => {
    expect(checkCue('Knight: hit f7 again', NG5)).toEqual({ violations: [], unchecked: [] })
  })

  it('lists the words it cannot verify as unchecked', () => {
    expect(checkCue('Pawn: claim the centre', E4)).toEqual({ violations: [], unchecked: ['claim', 'centre'] })
  })

  it('a defended own piece counts as attacked', () => {
    expect(checkCue('Pawn: guard e4', D3).violations).toEqual([])
  })

  it('a discovered attack: a piece of yours that did not attack the square before the move', () => {
    expect(checkCue('Pawn: free the bishop, eye b5', E4).violations).toEqual([])
  })

  it('a castling cue with the king as its piece', () => {
    expect(checkCue('King: tuck the king away', CASTLE).violations).toEqual([])
  })

  it('"sacrifice, fork queen and rook" on 6.Nxf7', () => {
    expect(checkCue('Knight: sacrifice, fork queen and rook', NXF7)).toEqual({ violations: [], unchecked: ['sacrifice'] })
  })

  it('check and capture words when the move checks or captures', () => {
    expect(checkCue('Queen: check, hit the pinned knight', QF3).violations).toEqual([])
    expect(checkCue('Pawn: take, attack the knight', EXD5).violations).toEqual([])
  })
})

describe('checkCue: one failing cue per rule', () => {
  const fails = (cue: string, move: { fenBefore: string; uci: string }, what: RegExp) => {
    const { violations } = checkCue(cue, move)
    expect(violations.join(' | ')).toMatch(what)
  }

  it('rule 2: two to six words, at most 40 characters, no trailing full stop', () => {
    fails('centre', E4, /2–6 words/)
    fails('Pawn: claim all of the centre right now', E4, /2–6 words/)
    fails('Pawn: claim the centre.', E4, /full stop/)
    fails('Knight: counterattacking counterpressure everywhere', NG5, /40 characters/)
    fails('Pawn:  claim the centre', E4, /spacing/)
  })

  it('rule 3: a leading piece must be the piece that moves', () => {
    fails('Bishop: hit f7 again', NG5, /moves a knight/)
    fails('Rook: tuck the king away', CASTLE, /moves a king/)
    fails('Horse: hit f7 again', NG5, /not a piece/)
  })

  it("rule 4: never the move's SAN, its destination square, or (castling) a word starting castl", () => {
    fails('Knight: play Ng5 now', NG5, /names the move Ng5/)
    fails('Knight: jump to g5', NG5, /destination square g5/)
    fails('Bishop: Bxf7 draws him out', at('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5', 'c4f7'), /names the move Bxf7/)
    fails('King: castle to safety', CASTLE, /castl/)
    fails('King: castling comes first', CASTLE, /castl/)
  })

  it('rule 5: a named square must be attacked by the moved piece or a newly attacking piece', () => {
    fails('Knight: hit h6 now', NG5, /h6 is not attacked/)
    // The bishop on c4 attacked d5 before the knight moved: nothing new.
    fails('Knight: add pressure on d5', NG5, /d5 is not attacked/)
  })

  it('rule 6: after an attack word, each opponent piece named must be attacked; fork needs two', () => {
    fails('Knight: hit the queen', NG5, /no queen is attacked/)
    fails('Knight: sacrifice, fork queen and bishop', NXF7, /no bishop is attacked/)
    fails('Knight: fork the queen', NXF7, /fork needs two/)
  })

  it('rule 7: check needs a check, capture words need a capture', () => {
    fails('Knight: check the king', NG5, /does not give check/)
    fails('Knight: take the pawn', NG5, /not a capture/)
    fails('Pawn: win the centre', E4, /not a capture/)
  })
})

describe('checkCue: edges', () => {
  const EP = at('e4 Nf6 e5 d5', 'e5d6')

  it('en passant is a capture', () => {
    expect(checkCue('Pawn: take the pawn', EP).violations).toEqual([])
  })

  it('a fork needs two different pieces: one piece named twice is one', () => {
    const nxe5 = at('e4 e5 Nf3 Nc6', 'f3e5')
    expect(checkCue('Knight: fork knight and knight', nxe5).violations.join()).toMatch(/fork needs two/)
  })

  it('checks a square inside a compound token', () => {
    const nf3 = at('e4 e5', 'g1f3')
    expect(checkCue('Knight: pressure the a7-pawn', nf3).violations.join()).toMatch(/a7 is not attacked/)
    expect(checkCue('Knight: pressure the e5-pawn', nf3).violations).toEqual([])
  })

  it("finds the move's SAN in any case", () => {
    expect(checkCue('Knight: nf3 now', at('e4 e5', 'g1f3')).violations.join()).toMatch(/names the move Nf3/)
  })

  it('knows the -ing and -ed forms of its words', () => {
    const nf3 = at('e4 e5', 'g1f3')
    expect(checkCue('Knight: attacking the queen', nf3).violations.join()).toMatch(/no queen is attacked/)
    expect(checkCue('Knight: winning a pawn', nf3).violations.join()).toMatch(/not a capture/)
    expect(checkCue('Knight: checking the king', nf3).violations.join()).toMatch(/does not give check/)
    expect(checkCue('Knight: develop, hitting the pawn', nf3).violations).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// The table: rule 1, coverage, and the messages the data test prints
// ---------------------------------------------------------------------------

/** A minimal Italian-as-White tree: trunk 1.e4 e5 2.Nf3 Nc6 3.Bc4, one reply 3…Nf6 answered by 4.Ng5. */
function tinyTree(): OpeningTree {
  const trunkSan = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
  const trunk = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']
  const fen = (sans: string[]) => {
    const c = new Chess()
    for (const s of sans) c.move(s)
    return c.fen()
  }
  const node = (over: Partial<TreeNode>): TreeNode => ({
    id: 'root',
    parentId: null,
    depth: 0,
    ply: 5,
    fen: fen(trunkSan),
    opponentMove: null,
    learnerMove: null,
    pathShare: 1,
    games: 1000,
    opening: null,
    children: [],
    ...over,
  })
  return {
    openingId: 'tiny',
    name: 'Italian Game',
    learner: 'white',
    trunk,
    trunkSan,
    speeds: [],
    params: {} as OpeningTree['params'],
    generatedAt: '',
    bands: [
      {
        bandId: 'all',
        label: 'All ratings',
        ratings: [1400, 1600],
        rootId: 'root',
        nodes: {
          root: node({ children: ['g8f6.f3g5'] }),
          'g8f6.f3g5': node({
            id: 'g8f6.f3g5',
            parentId: 'root',
            depth: 1,
            ply: 7,
            fen: fen([...trunkSan, 'Nf6', 'Ng5']),
            opponentMove: { san: 'Nf6', uci: 'g8f6', share: 0.5, games: 500 },
            learnerMove: { san: 'Ng5', uci: 'f3g5', games: 300 },
            pathShare: 0.5,
            games: 500,
          }),
        },
      },
    ],
  }
}

const K = {
  e4: moveKey(E4.fenBefore, 'e2e4'),
  e5: moveKey(at('e4', 'e7e5').fenBefore, 'e7e5'),
  nf3: moveKey(at('e4 e5', 'g1f3').fenBefore, 'g1f3'),
  bc4: moveKey(at('e4 e5 Nf3 Nc6', 'f1c4').fenBefore, 'f1c4'),
  ng5: moveKey(NG5.fenBefore, 'f3g5'),
}

const note = 'A note of the usual length about this move, long enough to pass.'
const fullTable = (): Required<NoteTable> => ({
  notes: { [K.e4]: note, [K.e5]: note, [K.nf3]: note, [K.bc4]: note, [K.ng5]: note },
  cues: {
    [K.e4]: 'Pawn: claim the centre',
    [K.nf3]: 'Knight: develop, hit e5',
    [K.bc4]: 'Bishop: aim at f7',
    [K.ng5]: 'Knight: hit f7 again',
  },
})

describe('checkCues', () => {
  it('has one row per move of yours, in tree order, and no problems when every cue passes', () => {
    const report = checkCues(tinyTree(), fullTable())
    expect(report.rows.map((r) => r.move.san)).toEqual(['e4', 'Nf3', 'Bc4', 'Ng5'])
    expect(report.rows.map((r) => r.cue)).toEqual(Object.values(fullTable().cues))
    expect(cueProblems(report)).toEqual([])
  })

  it('names the move whose cue is missing', () => {
    const table = fullTable()
    delete table.cues[K.ng5]
    expect(cueProblems(checkCues(tinyTree(), table))).toEqual([
      `MISSING 4.Ng5 in 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 [key=${K.ng5}]`,
    ])
  })

  it('treats a file without a cues table as every cue missing', () => {
    const report = checkCues(tinyTree(), { notes: fullTable().notes })
    expect(report.rows.every((r) => r.cue === undefined)).toBe(true)
    expect(cueProblems(report)).toHaveLength(4)
  })

  it("rule 1: a cue under a key that is not one of your moves is an orphan (the opponent's move too)", () => {
    const table = fullTable()
    table.cues[K.e5] = 'Pawn: hold the centre'
    table.cues['nonsense|a1a2'] = 'Rook: do something'
    expect(cueProblems(checkCues(tinyTree(), table))).toEqual([`ORPHAN [key=${K.e5}]`, 'ORPHAN [key=nonsense|a1a2]'])
  })

  it('rule 1: a cue for a move without a note is a violation', () => {
    const table = fullTable()
    delete table.notes[K.ng5]
    const problems = cueProblems(checkCues(tinyTree(), table))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^4\.Ng5 in .*: the move has no note — "Knight: hit f7 again"$/)
  })

  it('reports a violating cue with its move, the rule broken and the cue', () => {
    const table = fullTable()
    table.cues[K.ng5] = 'Knight: jump to g5'
    const problems = cueProblems(checkCues(tinyTree(), table))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^4\.Ng5 in .*\[key=.*\]: .*destination square g5.* — "Knight: jump to g5"$/)
  })

  it('reports a cue that is not a string', () => {
    const table = fullTable()
    ;(table.cues as Record<string, unknown>)[K.ng5] = { piece: 'Knight', text: 'hit f7 again' }
    expect(cueProblems(checkCues(tinyTree(), table))[0]).toMatch(/not a string/)
  })
})
