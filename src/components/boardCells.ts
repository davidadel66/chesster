import type { Side } from '../openings'

export interface BoardCell {
  square: string // 'e4'
  piece: string | null // the FEN letter: 'K' is White's king, 'n' a Black knight
  light: boolean
}

const FILES = 'abcdefgh'

/**
 * A FEN's 64 squares in reading order (top-left first, row by row) as seen from `orientation`: a8 … h1 for White,
 * h1 … a8 for Black (the board turned 180°). Reads the board field only.
 */
export function boardCells(fen: string, orientation: Side = 'white'): BoardCell[] {
  const cells = fen
    .split(' ')[0]
    .split('/')
    .flatMap((rank, row) => {
      const pieces: (string | null)[] = []
      for (const ch of rank) {
        if (/\d/.test(ch)) pieces.push(...Array<null>(Number(ch)).fill(null))
        else pieces.push(ch)
      }
      return pieces.map((piece, col) => ({ square: `${FILES[col]}${8 - row}`, piece, light: (row + col) % 2 === 0 }))
    })
  return orientation === 'white' ? cells : cells.reverse()
}
