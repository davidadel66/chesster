import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { CHECK, DEST_CAPTURE, DEST_DOT, LAST_MOVE, SELECTED, checkLayers, checkedKing, destinationLayers, destinations, paintSquares } from './boardMarks'

/** The destinations as "square" or "square×" (a capture), sorted: easy to read against the board. */
const marks = (fen: string, from: string) =>
  destinations(fen, from)
    .map((d) => d.square + (d.capture ? '×' : ''))
    .sort()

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

  it('glows under the king in check, and nowhere without a check', () => {
    expect(checkLayers('r1bq1b1r/ppp2kpp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R b KQ - 1 7')).toEqual([['f7', CHECK]])
    expect(checkLayers(DEFAULT_POSITION)).toEqual([])
  })
})
