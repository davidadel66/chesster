import { Chess } from 'chess.js'
import { playUci } from '../tree/format'

export interface PlacedPiece {
  id: string // `${piece}-${startSquare}` (e.g. 'wP-e2'), stable for the whole game
  piece: string // 'wP', 'bN', … (a promoted pawn keeps its id and changes this)
  square: string
}

function initialFrame(chess: Chess): PlacedPiece[] {
  return chess.board().flatMap((rank) =>
    rank.flatMap((sq) => {
      if (!sq) return []
      const piece = `${sq.color}${sq.type.toUpperCase()}`
      return [{ id: `${piece}-${sq.square}`, piece, square: sq.square }]
    }),
  )
}

/** Frame 0 = the initial position; frame k = after k moves. Each frame is a fresh array of fresh objects. Throws on an illegal move. */
export function trackPieces(uciMoves: string[]): PlacedPiece[][] {
  const chess = new Chess()
  const frames = [initialFrame(chess)]
  for (const uci of uciMoves) {
    const m = playUci(chess, uci)
    const rank = m.from[1]
    // En passant takes the pawn beside the mover (the target's file, the mover's starting rank).
    const capturedOn: string | null = m.isEnPassant() ? `${m.to[0]}${rank}` : m.captured ? m.to : null
    const rookFrom = m.isKingsideCastle() ? `h${rank}` : m.isQueensideCastle() ? `a${rank}` : null
    const rookTo = m.isKingsideCastle() ? `f${rank}` : `d${rank}`
    const promoted = m.promotion ? `${m.color}${m.promotion.toUpperCase()}` : null
    const prev = frames[frames.length - 1]
    frames.push(
      prev
        .filter((p) => p.square !== capturedOn)
        .map((p) => {
          if (p.square === m.from) return { ...p, square: m.to, piece: promoted ?? p.piece }
          if (p.square === rookFrom) return { ...p, square: rookTo }
          return { ...p }
        }),
    )
  }
  return frames
}
