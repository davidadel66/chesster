/**
 * Two real Lichess games with Lichess's own computer analysis, as its API returned them on 2026-11-10
 * (`GET /api/games/user/…?analysed=true&evals=true&accuracy=true&division=true`): the moves, the eval after
 * every ply (White's view; Lichess starts from its `legacyInitial` 15 cp), the better move and judgment where
 * Lichess gave one, its division and both players' accuracy. The analysis core must reproduce them.
 */
export interface LichessGame {
  id: string // https://lichess.org/<id>
  san: string
  /** The eval of the position after each ply, White's view. */
  evals: ({ cp: number } | { mate: number })[]
  /** Per ply (1-based key), Lichess's better move (UCI) and its judgment. */
  advice: Record<number, { best: string; judgment: 'Inaccuracy' | 'Mistake' | 'Blunder' }>
  division: { middle: number | null; end: number | null }
  accuracy: { white: number; black: number }
}

export const LICHESS_GAMES: LichessGame[] = [
  {
    id: 'HqjDTU4A',
    san: 'd4 Nf6 c4 b6 Nc3 Bb7 Nf3 g6 d5 Bg7 e4 d6 Bd3 O-O O-O Nbd7 h3 a5 Re1 e5 Bc2 Nc5 a3 Qd7 Be3 Nh5 b4 Na6 Rb1 axb4 axb4 Bc8 Ba4 Qe7 Bc6 Rb8 Bb5 f5 Qd3 fxe4 Nxe4 Rxf3 gxf3 Qh4 Kf1 Bxh3+ Ke2 Bg2 Rg1 Nxb4 Rxb4 Qh2 Rbb1 Rf8 Nd2 e4 Nxe4 Bxf3+ Kd2 Ra8 Kc2 Nf4 Bxf4 Qxf4 Nc3 Bxc3 Qxc3 Be4+ Kb3 Qxf2 Ra1 Rf8 Rgf1 Qxf1 Rxf1 Rxf1 Qd2 Rf3+ Kb4 Bf5 Qg5 Bc2 Qd8+ Kg7 Qxc7+ Kh6 Ba4 Rb3+ Bxb3 Bf5 Qxd6',
    evals: [{ cp: 15 }, { cp: 15 }, { cp: 16 }, { cp: 41 }, { cp: 39 }, { cp: 65 }, { cp: 13 }, { cp: 72 }, { cp: 66 }, { cp: 66 }, { cp: 56 }, { cp: 59 }, { cp: 53 }, { cp: 60 }, { cp: 61 }, { cp: 67 }, { cp: 47 }, { cp: 89 }, { cp: 50 }, { cp: 95 }, { cp: 92 }, { cp: 110 }, { cp: 105 }, { cp: 163 }, { cp: 168 }, { cp: 254 }, { cp: 278 }, { cp: 269 }, { cp: 281 }, { cp: 303 }, { cp: 286 }, { cp: 416 }, { cp: 406 }, { cp: 380 }, { cp: 389 }, { cp: 426 }, { cp: 394 }, { cp: 423 }, { cp: 252 }, { cp: 355 }, { cp: 335 }, { cp: 332 }, { cp: 379 }, { cp: 413 }, { cp: 274 }, { cp: 372 }, { cp: 349 }, { cp: 400 }, { cp: 354 }, { cp: 470 }, { cp: 470 }, { cp: 442 }, { cp: 293 }, { cp: 271 }, { cp: -111 }, { cp: -24 }, { cp: -69 }, { cp: -64 }, { cp: -62 }, { cp: 6 }, { cp: 11 }, { cp: 402 }, { cp: 408 }, { cp: 345 }, { cp: 38 }, { cp: 251 }, { cp: 41 }, { cp: 52 }, { cp: 10 }, { cp: 551 }, { cp: 543 }, { cp: 613 }, { cp: 613 }, { cp: 573 }, { cp: 552 }, { cp: 505 }, { cp: 526 }, { cp: 554 }, { cp: 531 }, { cp: 725 }, { cp: 738 }, { cp: 773 }, { cp: 798 }, { cp: 789 }, { cp: 763 }, { cp: 780 }, { cp: 749 }, { cp: 1040 }, { cp: 970 }, { cp: 1124 }, { cp: 1123 }],
    advice: {
      8: { best: 'e7e6', judgment: 'Inaccuracy' },
      24: { best: 'b7c8', judgment: 'Inaccuracy' },
      26: { best: 'd7c8', judgment: 'Inaccuracy' },
      32: { best: 'd7d8', judgment: 'Inaccuracy' },
      39: { best: 'e4f5', judgment: 'Mistake' },
      40: { best: 'b8a8', judgment: 'Inaccuracy' },
      45: { best: 'd3f1', judgment: 'Inaccuracy' },
      46: { best: 'h4h3', judgment: 'Inaccuracy' },
      50: { best: 'h4h2', judgment: 'Inaccuracy' },
      53: { best: 'g1g2', judgment: 'Inaccuracy' },
      55: { best: 'e2d2', judgment: 'Blunder' },
      60: { best: 'h5f4', judgment: 'Inaccuracy' },
      62: { best: 'a8a2', judgment: 'Blunder' },
      65: { best: 'e4g5', judgment: 'Blunder' },
      66: { best: 'a8a3', judgment: 'Blunder' },
      67: { best: 'c2c3', judgment: 'Blunder' },
      70: { best: 'e4b1', judgment: 'Blunder' },
      80: { best: 'f3f5', judgment: 'Inaccuracy' },
    },
    division: { middle: 24, end: 74 },
    accuracy: { white: 84, black: 79 },
  },
  {
    id: 'kAdOQKeh',
    san: 'e4 Nf6 e5 Nd5 Nc3 Nxc3 dxc3 d6 Nf3 Nc6 Bb5 a6 Bxc6+ bxc6 O-O f6 exf6 exf6 Nd4 Qd7 Qh5+ g6 Qf3 Kf7 Nxc6 Bb7 Nd8+ Rxd8 Qxb7 Qb5 Qxc7+ Rd7 c4 Rxc7 cxb5 axb5 c3 Be7 Rd1 Ra8 a3 f5 Be3 Ke6 Rd3 Bf6 Rad1 Rc6 Bf4 Be5 Re1 Kf6 Bxe5+ dxe5 Rd5 e4 Rxb5 Rd6 g3 Rd2 c4 Rc2 c5 Rd8 Rb6+ Kg5 Rd6 Ra8 c6 Rxb2 Rc1 Rc8 c7 Rb7 Rdc6 Ra7 R1c3 f4 R6c5+ Kg4 gxf4 Kxf4 Kg2 g5 R5c4 Ke5 Rc5+ Kf4 f3 exf3+ Kf2 Ke4 R5c4+ Kf5 Kxf3 h5 Rc5+ Ke6 Rc6+ Kd7 Ke4 g4 Kd5 Ra5+ R6c5 Rxc7 Rxa5 Rxc3 Ke4 Rh3 Rd5+ Ke6 Rd2 Kf6 Kf4 Rf3+ Ke4 Rxa3 Kf4 Rf3+ Ke4 Kg5 Rg2 Kh4 Ke5 Kh3 Rd2 h4 Ke4 Rf8 Ke3 g3 hxg3 hxg3 Rd1 g2',
    evals: [{ cp: 18 }, { cp: 68 }, { cp: 53 }, { cp: 51 }, { cp: 10 }, { cp: 15 }, { cp: 30 }, { cp: 15 }, { cp: 15 }, { cp: 22 }, { cp: 19 }, { cp: 28 }, { cp: 27 }, { cp: 27 }, { cp: 37 }, { cp: 119 }, { cp: 97 }, { cp: 148 }, { cp: 146 }, { cp: 138 }, { cp: 148 }, { cp: 102 }, { cp: 105 }, { cp: 191 }, { cp: 195 }, { cp: 201 }, { cp: 182 }, { cp: 193 }, { cp: 201 }, { cp: 205 }, { cp: 195 }, { cp: 188 }, { cp: 194 }, { cp: 192 }, { cp: 192 }, { cp: 197 }, { cp: 189 }, { cp: 193 }, { cp: 192 }, { cp: 198 }, { cp: 187 }, { cp: 184 }, { cp: 187 }, { cp: 184 }, { cp: 187 }, { cp: 245 }, { cp: 246 }, { cp: 248 }, { cp: 226 }, { cp: 223 }, { cp: 209 }, { cp: 211 }, { cp: 230 }, { cp: 213 }, { cp: 226 }, { cp: 225 }, { cp: 153 }, { cp: 166 }, { cp: 123 }, { cp: 123 }, { cp: 93 }, { cp: 88 }, { cp: 7 }, { cp: 33 }, { cp: 37 }, { cp: 152 }, { cp: 170 }, { cp: 154 }, { cp: 131 }, { cp: 329 }, { cp: 312 }, { cp: 359 }, { cp: 366 }, { cp: 359 }, { cp: 323 }, { cp: 311 }, { cp: 325 }, { cp: 331 }, { cp: 340 }, { cp: 312 }, { cp: 308 }, { cp: 334 }, { cp: 341 }, { cp: 303 }, { cp: 303 }, { cp: 300 }, { cp: 315 }, { cp: 304 }, { cp: 301 }, { cp: 251 }, { cp: 286 }, { cp: 268 }, { cp: 129 }, { cp: 316 }, { cp: 316 }, { cp: 312 }, { cp: 212 }, { cp: 234 }, { cp: 221 }, { cp: 242 }, { cp: 16 }, { cp: 147 }, { cp: 0 }, { cp: 12 }, { cp: 0 }, { cp: -2 }, { cp: 0 }, { cp: 0 }, { cp: 0 }, { cp: 0 }, { cp: 0 }, { cp: 0 }, { cp: -9 }, { cp: 0 }, { cp: -267 }, { cp: -287 }, { cp: -259 }, { cp: -271 }, { cp: -468 }, { cp: -484 }, { cp: -453 }, { cp: -463 }, { cp: -488 }, { cp: -474 }, { cp: -490 }, { cp: -479 }, { cp: -436 }, { cp: -444 }, { cp: -444 }, { cp: -443 }, { cp: -443 }, { cp: -421 }, { cp: -422 }, { cp: -420 }, { cp: -433 }, { cp: -437 }],
    advice: {
      16: { best: 'e7e6', judgment: 'Inaccuracy' },
      24: { best: 'f8g7', judgment: 'Inaccuracy' },
      57: { best: 'e1d1', judgment: 'Inaccuracy' },
      63: { best: 'e1d1', judgment: 'Inaccuracy' },
      66: { best: 'f6f7', judgment: 'Mistake' },
      70: { best: 'a8a4', judgment: 'Blunder' },
      93: { best: 'c3c4', judgment: 'Mistake' },
      94: { best: 'e4d5', judgment: 'Mistake' },
      97: { best: 'c4c6', judgment: 'Inaccuracy' },
      101: { best: 'c6h6', judgment: 'Blunder' },
      102: { best: 'a7a3', judgment: 'Mistake' },
      103: { best: 'c6c5', judgment: 'Mistake' },
      115: { best: 'd2a2', judgment: 'Blunder' },
      119: { best: 'h2h4', judgment: 'Mistake' },
    },
    division: { middle: 14, end: 35 },
    accuracy: { white: 89, black: 93 },
  },
]
