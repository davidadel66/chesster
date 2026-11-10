/**
 * Where a game's middlegame and endgame start: a port of scalachess's `Divider`
 * (https://github.com/lichess-org/scalachess/blob/master/core/src/main/scala/Divider.scala), so the split
 * matches Lichess's. The mixedness table is ported verbatim.
 */

/** The ply (index into the positions) where each starts; null when the game never gets there. */
export interface Division {
  middle: number | null
  end: number | null
}

/**
 * `Divider.apply` over the FENs after 0, 1, …, n plies: the middlegame starts at the first position with
 * ≤ 10 pieces other than kings and pawns, a back rank under 4 pieces, or mixedness over 150; the endgame,
 * looked for only when a middlegame was found, at the first position with ≤ 6 of those pieces; the
 * middlegame is dropped unless it starts before the endgame.
 */
export function divide(fens: string[]): Division {
  const boards = fens.map(parseBoard)
  const midGame = boards.findIndex((b) => majorsAndMinors(b) <= 10 || backrankSparse(b) || mixedness(b) > 150)
  const endGame = midGame >= 0 ? boards.findIndex((b) => majorsAndMinors(b) <= 6) : -1
  return {
    middle: midGame >= 0 && (endGame < 0 || midGame < endGame) ? midGame : null,
    end: endGame >= 0 ? endGame : null,
  }
}

/** 64 squares, a1 = 0 … h8 = 63 (scalachess's `Square` order): the piece letter, or '' when empty. */
type Board = string[]

function parseBoard(fen: string): Board {
  const board: Board = Array.from({ length: 64 }, () => '')
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, r) => {
      let file = 0
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') file += Number(ch)
        else board[(7 - r) * 8 + file++] = ch
      }
    })
  return board
}

const isWhite = (p: string) => p !== '' && p === p.toUpperCase()
const isBlack = (p: string) => p !== '' && p === p.toLowerCase()

function majorsAndMinors(board: Board): number {
  return board.filter((p) => p !== '' && !'kKpP'.includes(p)).length
}

/** A sparse back rank means pieces have been developed. */
function backrankSparse(board: Board): boolean {
  const white = board.slice(0, 8).filter(isWhite).length
  const black = board.slice(56, 64).filter(isBlack).length
  return white < 4 || black < 4
}

/** `Divider.score`, verbatim: a 2×2 region at row `y` (1–7) holding `white` and `black` pieces. */
function score(y: number, white: number, black: number): number {
  switch (white) {
    case 0:
      switch (black) {
        case 1:
          return 1 + y
        case 2:
          return y < 6 ? 2 + (6 - y) : 0
        case 3:
          return y < 7 ? 3 + (7 - y) : 0
        case 4:
          return y < 7 ? 3 + (7 - y) : 0
        default:
          return 0
      }
    case 1:
      switch (black) {
        case 0:
          return 1 + (8 - y)
        case 1:
          return 5 + Math.abs(4 - y)
        case 2:
          return 4 + (7 - y)
        case 3:
          return 5 + (7 - y)
        default:
          return 0
      }
    case 2:
      switch (black) {
        case 0:
          return y > 2 ? 2 + (y - 2) : 0
        case 1:
          return 4 + (y - 1)
        case 2:
          return 7
        default:
          return 0
      }
    case 3:
      switch (black) {
        case 0:
          return y > 1 ? 3 + (y - 1) : 0
        case 1:
          return 5 + (y - 1)
        default:
          return 0
      }
    case 4:
      switch (black) {
        case 0:
          return y > 1 ? 3 + (y - 1) : 0 // group of 4 on the home row = 0
        default:
          return 0
      }
    default:
      return 0
  }
}

/** `Divider.mixedness`: the 49 overlapping 2×2 regions (`0x0303 << (x + 8y)`, x, y in 0–6), scored. */
function mixedness(board: Board): number {
  let acc = 0
  for (let i = 0; i < 49; i++) {
    const x = i % 7
    const row = Math.floor(i / 7)
    const squares = [x + 8 * row, x + 1 + 8 * row, x + 8 * (row + 1), x + 1 + 8 * (row + 1)]
    const white = squares.filter((s) => isWhite(board[s])).length
    const black = squares.filter((s) => isBlack(board[s])).length
    acc += score(row + 1, white, black)
  }
  return acc
}
