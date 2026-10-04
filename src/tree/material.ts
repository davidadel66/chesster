export type PieceType = 'q' | 'r' | 'b' | 'n' | 'p'
export const PIECE_VALUES: Record<PieceType, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 }
const ORDER: PieceType[] = ['q', 'r', 'b', 'n', 'p']

export interface MaterialDiff {
  white: { type: PieceType; count: number }[] // net Black pieces White has captured, by type, in order q r b n p
  black: { type: PieceType; count: number }[] // net White pieces Black has captured, same order
  score: number // Σ value(White's pieces) − Σ value(Black's pieces); kings ignored
}

/** Who is up material in `fen` (placement field only), lichess-style: net captures per type and the point lead. */
export function materialDiff(fen: string): MaterialDiff {
  const net: Record<PieceType, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 }
  for (const ch of fen.split(' ')[0]) {
    const type = ch.toLowerCase() as PieceType
    if (!Object.hasOwn(net, type)) continue // digits, '/', kings
    net[type] += ch === type ? -1 : 1 // lowercase = Black
  }
  const out: MaterialDiff = { white: [], black: [], score: 0 }
  for (const type of ORDER) {
    const d = net[type]
    if (d > 0) out.white.push({ type, count: d })
    if (d < 0) out.black.push({ type, count: -d })
    out.score += d * PIECE_VALUES[type]
  }
  return out
}
