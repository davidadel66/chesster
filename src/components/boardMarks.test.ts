import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { CHECK, DEST_CAPTURE, DEST_DOT, LAST_MOVE, SELECTED, checkLayers, checkedKing, destinationLayers, destinations, lastMoveLayers, markArrowColours, markColour, paintSquares, pieceAt, ringLayers, toggleRing } from './boardMarks'

/** The destinations as "square" or "square×" (a capture), sorted: easy to read against the board. */
const marks = (fen: string, from: string) =>
  destinations(fen, from)
    .map((d) => d.square + (d.capture ? '×' : ''))
    .sort()

describe('pieceAt', () => {
  it('reads White and Black pieces directly from the FEN placement field', () => {
    expect(pieceAt(DEFAULT_POSITION, 'e1')).toEqual({ color: 'w', type: 'k' })
    expect(pieceAt(DEFAULT_POSITION, 'd8')).toEqual({ color: 'b', type: 'q' })
    expect(pieceAt(DEFAULT_POSITION, 'g1')).toEqual({ color: 'w', type: 'n' })
    expect(pieceAt(DEFAULT_POSITION, 'a7')).toEqual({ color: 'b', type: 'p' })
    expect(pieceAt(DEFAULT_POSITION, 'h8')).toEqual({ color: 'b', type: 'r' })
    expect(pieceAt(DEFAULT_POSITION, 'c1')).toEqual({ color: 'w', type: 'b' })
  })

  it('returns undefined for empty squares and invalid square strings', () => {
    expect(pieceAt(DEFAULT_POSITION, 'e4')).toBeUndefined()
    expect(pieceAt('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e7')).toEqual({ color: 'w', type: 'p' })
    expect(pieceAt('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'd7')).toBeUndefined()
    expect(pieceAt(DEFAULT_POSITION, '')).toBeUndefined()
    expect(pieceAt(DEFAULT_POSITION, 'i1')).toBeUndefined()
    expect(pieceAt(DEFAULT_POSITION, 'e9')).toBeUndefined()
    expect(pieceAt(DEFAULT_POSITION, 'e0')).toBeUndefined()
  })
})

describe('destinations', () => {
  it('lists a knight’s squares from g1 at the start, none of them captures', () => {
    expect(marks(DEFAULT_POSITION, 'g1')).toEqual(['f3', 'h3'])
  })

  it('marks a pawn’s capture (1.e4 d5: exd5)', () => {
    expect(marks('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2', 'e4')).toEqual(['d5×', 'e5'])
  })

  it('marks en passant as a capture, though its square is empty', () => {
    // 1.e4 a6 2.e5 d5: exd6 e.p.
    expect(marks('rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3', 'e5')).toEqual(['d6×', 'e6'])
  })

  it('gives the king its castling squares', () => {
    // Italian, after 4…Nf6: the king may castle short.
    expect(marks('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'e1')).toEqual(['e2', 'f1', 'g1'])
  })

  it('leaves out the squares a pinned piece can’t go to', () => {
    // 1.d4 e5 2.Nc3 Bb4: the knight on c3 is pinned to the king on e1.
    expect(marks('rnbqk1nr/pppp1ppp/8/4p3/1b1P4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 2 3', 'c3')).toEqual([])
    // A bishop pinned on the diagonal keeps the squares along the pin: c3, and the pinning bishop.
    expect(marks('4k3/8/8/8/1b6/8/3B4/4K3 w - - 0 1', 'd2')).toEqual(['b4×', 'c3'])
  })

  it('names a promotion square once, not once per piece', () => {
    expect(marks('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e7')).toEqual(['e8'])
  })

  it('has none for an empty square or a piece whose side is not to move', () => {
    expect(marks(DEFAULT_POSITION, 'e4')).toEqual([])
    expect(marks(DEFAULT_POSITION, 'g8')).toEqual([])
  })

  it('memoises identical (fen, from) lookups', () => {
    expect(destinations(DEFAULT_POSITION, 'g1')).toBe(destinations(DEFAULT_POSITION, 'g1'))
  })
})

describe('checkedKing', () => {
  it('is the square of the king in check', () => {
    // The Fried Liver: 6…Kxf7 7.Qf3+, Black's king on f7.
    expect(checkedKing('r1bq1b1r/ppp2kpp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R b KQ - 1 7')).toBe('f7')
    // Giuoco Piano: 6…Bb4+, White's king on e1.
    expect(checkedKing('r1bqk2r/pppp1ppp/2n2n2/8/1bBPP3/5N2/PP3PPP/RNBQK2R w KQkq - 1 7')).toBe('e1')
  })

  it('is null when no king is in check', () => {
    expect(checkedKing(DEFAULT_POSITION)).toBeNull()
  })
})

describe('paintSquares', () => {
  it('keeps a colour layer under a dot or a ring on the same square', () => {
    // 2…Nc6 leaves the last move's tint on c6; Nf3 picked can take e5, which the reply before tinted too.
    const styles = paintSquares([
      ['e5', LAST_MOVE],
      ['e5', DEST_CAPTURE],
      ['f3', SELECTED],
    ])
    expect(styles.e5).toEqual({ backgroundColor: 'var(--last-move)', backgroundImage: DEST_CAPTURE.backgroundImage })
    expect(styles.f3).toEqual({ backgroundColor: 'var(--select)' })
  })

  it('lets a later colour cover an earlier one, and stacks images with the later on top', () => {
    const styles = paintSquares([
      ['e1', LAST_MOVE],
      ['e1', CHECK],
      ['e1', SELECTED],
      ['e1', DEST_DOT],
    ])
    expect(styles.e1).toEqual({ backgroundColor: 'var(--select)', backgroundImage: `${DEST_DOT.backgroundImage}, ${CHECK.backgroundImage}` })
  })

  it('keeps a ring drawn as a shadow beside the images', () => {
    const ring = { boxShadow: 'inset 0 0 0 4px var(--hint-ring)' }
    expect(paintSquares([['d4', DEST_DOT], ['d4', ring]]).d4).toEqual({ backgroundImage: DEST_DOT.backgroundImage, boxShadow: ring.boxShadow })
  })
})

describe('the marks as layers', () => {
  it('draws a dot on each empty destination and a ring on each capture of the picked piece', () => {
    const layers = destinationLayers('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2', 'e4')
    expect(layers).toHaveLength(2)
    expect(layers).toContainEqual(['e5', DEST_DOT])
    expect(layers).toContainEqual(['d5', DEST_CAPTURE])
  })

  it('draws nothing with no piece picked', () => {
    expect(destinationLayers(DEFAULT_POSITION, null)).toEqual([])
  })

  it('tints the last move\'s two squares, and nothing before the first move', () => {
    expect(lastMoveLayers('e1g1')).toEqual([['e1', LAST_MOVE], ['g1', LAST_MOVE]])
    expect(lastMoveLayers('e7e8q')).toEqual([['e7', LAST_MOVE], ['e8', LAST_MOVE]])
    expect(lastMoveLayers(undefined)).toEqual([])
    expect(lastMoveLayers(null)).toEqual([])
  })

  it('glows under the king in check, and nowhere without a check', () => {
    expect(checkLayers('r1bq1b1r/ppp2kpp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R b KQ - 1 7')).toEqual([['f7', CHECK]])
    expect(checkLayers(DEFAULT_POSITION)).toEqual([])
  })
})

describe('your marks (right-click rings and right-drag arrows)', () => {
  const held = (keys: Partial<Record<'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey', boolean>>) => ({
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...keys,
  })

  it('takes its colour from the key held: none green, Shift or Ctrl red, Alt or Meta blue; Alt first, as the arrows', () => {
    expect(markColour(held({}))).toBe('green')
    expect(markColour(held({ shiftKey: true }))).toBe('red')
    expect(markColour(held({ ctrlKey: true }))).toBe('red')
    expect(markColour(held({ altKey: true }))).toBe('blue')
    expect(markColour(held({ metaKey: true }))).toBe('blue')
    expect(markColour(held({ shiftKey: true, altKey: true }))).toBe('blue')
    expect(markColour(held({ shiftKey: true, metaKey: true }))).toBe('red')
  })

  it('rings a square, takes the ring off with the same colour, and recolours it with another', () => {
    const one = toggleRing({}, 'e4', 'green')
    expect(one).toEqual({ e4: 'green' })
    expect(toggleRing(one, 'd4', 'red')).toEqual({ e4: 'green', d4: 'red' })
    expect(toggleRing(one, 'e4', 'green')).toEqual({})
    expect(toggleRing(one, 'e4', 'blue')).toEqual({ e4: 'blue' })
    expect(one, 'unchanged').toEqual({ e4: 'green' })
  })

  it('draws each ring as an image in its colour’s token, over the last move’s tint and beside a hint’s ring', () => {
    const layers = ringLayers({ e4: 'green', d5: 'red' })
    expect(layers.map(([square]) => square)).toEqual(['e4', 'd5'])
    expect(layers[0][1].backgroundImage).toContain('var(--mark-green)')
    expect(layers[1][1].backgroundImage).toContain('var(--mark-red)')
    const hint = { boxShadow: 'inset 0 0 0 4px var(--hint-ring)' }
    const e4 = paintSquares([['e4', LAST_MOVE], ['e4', hint], ['e4', DEST_DOT], ...layers]).e4
    expect(e4.backgroundColor).toBe('var(--last-move)')
    expect(e4.boxShadow).toBe(hint.boxShadow)
    expect(e4.backgroundImage).toBe(`${layers[0][1].backgroundImage}, ${DEST_DOT.backgroundImage}`)
  })

  it('gives the arrows the tokens’ colours by the key held (SVG can’t read a token), else its own', () => {
    const tokens: Record<string, string> = { '--mark-green': ' #00ff00', '--mark-red': 'rgba(255, 0, 0, 0.5)', '--mark-blue': '#0000ff' }
    expect(markArrowColours((t) => tokens[t] ?? '')).toEqual({
      default: '#00ff00',
      shift: 'rgba(255, 0, 0, 0.5)',
      ctrl: 'rgba(255, 0, 0, 0.5)',
      alt: '#0000ff',
      meta: '#0000ff',
    })
    const fallback = markArrowColours(() => '')
    expect(fallback.default).toMatch(/^rgba\(/)
    expect(new Set(Object.values(fallback)).size, 'three colours').toBe(3)
  })
})
