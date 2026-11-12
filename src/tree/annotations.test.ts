/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import {
  evalScore,
  formatEval,
  learnerRepliesTo,
  moveKey,
  positionKey,
  povScore,
  showableMoves,
  showablePositions,
  whiteShare,
  winningChances,
  yourMoveKeys,
} from './annotations';
import { readFileSync } from 'node:fs';
import { AVAILABLE, SPEEDS, TREE_PARAMS } from '../openings';
import type { BandId, Side } from '../openings';
import type { BandTree, Evaluation, OpeningTree, ShowableMove, TreeNode } from './types';

// ---------------------------------------------------------------------------
// Independent reference computations (from the spec text, not the implementation)
// ---------------------------------------------------------------------------

/** lichess raw winning chances (spec §1.3). */
const raw = (cp: number): number => 2 / (1 + Math.exp(-0.00368208 * cp)) - 1;
const clampCp = (cp: number): number => Math.max(-1000, Math.min(1000, cp));
const cpWC = (cp: number): number => raw(clampCp(cp));
const mateWC = (m: number): number => raw(Math.sign(m) * (21 - Math.min(10, Math.abs(m))) * 100);

/** First 4 FEN fields joined by single spaces (spec §4.1), for building expectations. */
const pk = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const mk = (fenBefore: string, uci: string): string => `${pk(fenBefore)}|${uci}`;

// ---------------------------------------------------------------------------
// Fixture: a 2-band Italian tree, every fen/san computed by chess.js
// ---------------------------------------------------------------------------

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
const TRUNK_SAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];
/** 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move. */
const ROOT_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

function playUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

/** chess.js replay of standard-UCI moves from the initial position: { uci, san, fen } after each move. */
function replay(moves: string[]): { uci: string; san: string; fen: string }[] {
  const chess = new Chess();
  return moves.map((uci) => {
    const san = playUci(chess, uci).san;
    return { uci, san, fen: chess.fen() };
  });
}
const fenAfter = (moves: string[]): string => (moves.length ? replay(moves)[moves.length - 1].fen : DEFAULT_POSITION);
const sanAfter = (before: string[], uci: string): string => replay([...before, uci])[before.length].san;

interface Def {
  id: string;
  share: number;
  games: number;
  children: string[];
}

/**
 * Builds a self-consistent BandTree from post-trunk UCI ids (same scheme as format.test.ts).
 * A def's parent is the already-built node whose `children` lists it; its own moves are the id
 * segments beyond the parent id (1 segment → opponent move only, learnerMove null; 2 → opponent +
 * learner). Defs must be listed parent-first; node insertion (= Object.keys) order is root, then defs.
 * With `firstMove` (a Black tree), the root carries it as its learnerMove and ids are paths after it.
 */
function buildBand(bandId: BandId, rootChildren: string[], defs: Def[], firstMove?: string): BandTree {
  const line = firstMove ? [...TRUNK, firstMove] : TRUNK;
  const nodes: Record<string, TreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      depth: 0,
      ply: line.length,
      fen: fenAfter(line),
      opponentMove: null,
      learnerMove: firstMove ? { san: sanAfter(TRUNK, firstMove), uci: firstMove, games: 6000 } : null,
      pathShare: 1,
      games: 10000,
      opening: { eco: 'C50', name: 'Italian Game' },
      children: rootChildren,
    },
  };
  for (const d of defs) {
    const parent = Object.values(nodes).find((n) => n.children.includes(d.id));
    if (!parent) throw new Error(`fixture bug: no built parent lists ${d.id}`);
    const before = parent.id === 'root' ? [] : parent.id.split('.');
    const segs = d.id.split('.');
    const own = segs.slice(before.length);
    if (segs.slice(0, before.length).join('.') !== before.join('.') || own.length < 1 || own.length > 2) {
      throw new Error(`fixture bug: ${d.id} does not extend ${parent.id} by 1–2 moves`);
    }
    const [opp, learn] = own;
    nodes[d.id] = {
      id: d.id,
      parentId: parent.id,
      depth: parent.depth + 1,
      ply: line.length + segs.length,
      fen: fenAfter([...line, ...segs]),
      opponentMove: { san: sanAfter([...line, ...before], opp), uci: opp, share: d.share, games: d.games },
      learnerMove: learn
        ? { san: sanAfter([...line, ...before, opp], learn), uci: learn, games: Math.round(d.games * 0.6) }
        : null,
      pathShare: parent.pathShare * d.share,
      games: d.games,
      opening: parent.opening,
      children: d.children,
    };
  }
  return { bandId, label: bandId, ratings: [1000], rootId: 'root', nodes };
}

// Band X ('1000-1200'). Defs are inserted breadth-first, so Object.keys order (root, A, B, A1, B1, A1a, B1a)
// differs from a depth-first walk — the spec's traversal is Object.keys order.
const A = 'f8c5.d2d3'; // 3…Bc5 4.d3
const B = 'g8f6.b1c3'; // 3…Nf6 4.Nc3            (shared by both bands)
const A1 = 'f8c5.d2d3.g8f6.b1c3'; // 4…Nf6 5.Nc3  → position P (halfmove clock 2)
const B1 = 'g8f6.b1c3.f8c5.d2d3'; // 4…Bc5 5.d3   → same position P by transposition (halfmove clock 0)
const A1a = 'f8c5.d2d3.g8f6.b1c3.e8g8.e1g1'; // 5…O-O 6.O-O
const B1a = 'g8f6.b1c3.f8c5.d2d3.e8g8.c1g5'; // 5…O-O 6.Bg5 (5…O-O has the same moveKey as in A1a)
// Band Y ('1400-1600'): root children C and the shared B (with a different child).
const C = 'f8c5.c2c3'; // 3…Bc5 4.c3 (same opponent move as A, different learner reply)
const B2 = 'g8f6.b1c3.f6e4'; // 4…Nxe4, no learner reply

const BAND_X = buildBand(
  '1000-1200',
  [A, B],
  [
    { id: A, share: 0.5, games: 5000, children: [A1] },
    { id: B, share: 0.4, games: 4000, children: [B1] },
    { id: A1, share: 0.6, games: 3000, children: [A1a] },
    { id: B1, share: 0.5, games: 2000, children: [B1a] },
    { id: A1a, share: 0.7, games: 2100, children: [] },
    { id: B1a, share: 0.6, games: 1200, children: [] },
  ],
);
const BAND_Y = buildBand(
  '1400-1600',
  [C, B],
  [
    { id: C, share: 0.45, games: 4500, children: [] },
    { id: B, share: 0.35, games: 3500, children: [B2] },
    { id: B2, share: 0.2, games: 700, children: [] },
  ],
);

function makeTree(bands: BandTree[], learner: Side = 'white'): OpeningTree {
  return {
    openingId: learner === 'white' ? 'italian' : 'italian-black',
    name: 'Italian Game',
    learner,
    trunk: TRUNK,
    trunkSan: TRUNK_SAN,
    speeds: SPEEDS,
    params: TREE_PARAMS,
    generatedAt: '2026-10-03T00:00:00.000Z',
    bands,
  };
}
const TREE = makeTree([BAND_X, BAND_Y]);
const ROOT_ONLY_TREE = makeTree([buildBand('1000-1200', [], [])]);

// The Italian as Black: each root carries your first move, which differs by level (3…Nf6 under 1400, 3…Bc5
// above), and branches on White's replies. Ids are paths after the band line.
const BX_A = 'd2d3.f8c5'; // after 3…Nf6: 4.d3 Bc5
const BX_B = 'f3g5'; // after 3…Nf6: 4.Ng5, no answer
const BY_A = 'c2c3.g8f6'; // after 3…Bc5: 4.c3 Nf6
const BY_B = 'd2d3.g8f6'; // after 3…Bc5: 4.d3 Nf6
const BY_A1 = 'c2c3.g8f6.d2d4.e5d4'; // 5.d4 exd4
const BLACK_X = buildBand(
  '1000-1200',
  [BX_A, BX_B],
  [
    { id: BX_A, share: 0.5, games: 3000, children: [] },
    { id: BX_B, share: 0.3, games: 1800, children: [] },
  ],
  'g8f6',
);
const BLACK_Y = buildBand(
  '1400-1600',
  [BY_A, BY_B],
  [
    { id: BY_A, share: 0.5, games: 3000, children: [BY_A1] },
    { id: BY_B, share: 0.4, games: 2400, children: [] },
    { id: BY_A1, share: 0.6, games: 1800, children: [] },
  ],
  'f8c5',
);
const BLACK_Z = buildBand('1800plus', [BY_B], [{ id: BY_B, share: 0.6, games: 3600, children: [] }], 'f8c5');
const BLACK_TREE = makeTree([BLACK_X, BLACK_Y, BLACK_Z], 'black');
/** Full UCI path of a Black node's line: the trunk, your first move, then the id segments. */
const blackPath = (first: string, id: string): string[] => [...TRUNK, first, ...id.split('.')];

/** Full UCI path (trunk + node id segments) of a node's line. */
const path = (id: string): string[] => [...TRUNK, ...id.split('.')];

/** Expected ShowableMove for move index `i` of the line `ucis` in a `learner` tree, computed by chess.js. */
function expectedMove(ucis: string[], i: number, learner: Side = 'white'): ShowableMove {
  const line = replay(ucis);
  const fenBefore = i === 0 ? DEFAULT_POSITION : line[i - 1].fen;
  const mover = i % 2 === 0 ? 'white' : 'black';
  return {
    key: mk(fenBefore, ucis[i]),
    fenBefore,
    fenAfter: line[i].fen,
    uci: ucis[i],
    san: line[i].san,
    mover,
    role: mover === learner ? 'learner' : 'opponent',
    plyBefore: i,
    lineSan: line.slice(0, i + 1).map((m) => m.san),
  };
}

// Fixture sanity: the transposition really reaches one position with different clocks.
const P_VIA_A = fenAfter(path(A1));
const P_VIA_B = fenAfter(path(B1));

// ---------------------------------------------------------------------------
// positionKey / moveKey
// ---------------------------------------------------------------------------

describe('positionKey', () => {
  it('spec example: drops the halfmove and fullmove clocks after 1.e4', () => {
    expect(positionKey(AFTER_E4)).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -');
  });

  it('start position → its first 4 fields', () => {
    expect(positionKey(DEFAULT_POSITION)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  });

  it('ignores the halfmove and fullmove clocks', () => {
    const a = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const b = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 17 42';
    expect(positionKey(a)).toBe(positionKey(b));
    // and on a real transposition reached with different clocks
    expect(P_VIA_A).not.toBe(P_VIA_B);
    expect(positionKey(P_VIA_A)).toBe(positionKey(P_VIA_B));
  });

  it('keeps side to move, castling rights and en passant square (fields 2–4)', () => {
    const board = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR';
    expect(positionKey(`${board} b KQkq e3 0 1`)).toBe(`${board} b KQkq e3`);
    expect(positionKey(`${board} b KQkq e3 0 1`)).not.toBe(positionKey(`${board} b KQkq - 0 1`));
    expect(positionKey(`${board} w KQkq - 0 1`)).not.toBe(positionKey(`${board} b KQkq - 0 1`));
    expect(positionKey(`${board} b Kq - 0 1`)).toBe(`${board} b Kq -`);
    expect(positionKey(`${board} b - - 0 1`)).toBe(`${board} b - -`);
  });
});

describe('moveKey', () => {
  it('is `${positionKey(fenBefore)}|${uci}`', () => {
    expect(moveKey(AFTER_E4, 'e7e5')).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -|e7e5');
    expect(moveKey(DEFAULT_POSITION, 'e2e4')).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|e2e4');
    expect(moveKey(ROOT_FEN, 'g8f6')).toBe(`${positionKey(ROOT_FEN)}|g8f6`);
  });

  it('ignores clocks: the same move from a transposed position has the same key', () => {
    expect(moveKey(P_VIA_A, 'e8g8')).toBe(moveKey(P_VIA_B, 'e8g8'));
  });

  it('distinguishes moves from the same position', () => {
    expect(moveKey(ROOT_FEN, 'g8f6')).not.toBe(moveKey(ROOT_FEN, 'f8c5'));
  });

  it('keeps a 5-character promotion uci intact', () => {
    const fen = '8/1P6/8/8/8/8/k6K/8 w - - 0 1';
    expect(moveKey(fen, 'b7b8q')).toBe('8/1P6/8/8/8/8/k6K/8 w - -|b7b8q');
  });
});

// ---------------------------------------------------------------------------
// winningChances / whiteShare
// ---------------------------------------------------------------------------

describe('winningChances', () => {
  it('{cp: 0} → 0', () => {
    expect(Math.abs(winningChances({ cp: 0 }))).toBe(0);
  });

  it('cp matches the lichess formula exactly for in-range values', () => {
    for (const cp of [1, 12, 30, -71, 100, -250, 500, 999, -999, 1000, -1000]) {
      expect(winningChances({ cp })).toBeCloseTo(raw(cp), 12);
    }
    // a couple of hard numbers so the formula itself is pinned, not just mirrored
    expect(winningChances({ cp: 100 })).toBeCloseTo(0.18205, 4);
    expect(winningChances({ cp: 1000 })).toBeCloseTo(0.95089, 4);
  });

  it('clamps cp to ±1000: {cp:1000} and {cp:5000} give the same value', () => {
    expect(winningChances({ cp: 5000 })).toBe(winningChances({ cp: 1000 }));
    expect(winningChances({ cp: 1001 })).toBe(winningChances({ cp: 1000 }));
    expect(winningChances({ cp: -5000 })).toBe(winningChances({ cp: -1000 }));
    expect(winningChances({ cp: 5000 })).toBeCloseTo(cpWC(5000), 12);
    expect(winningChances({ cp: 999 })).toBeLessThan(winningChances({ cp: 1000 }));
  });

  it('is monotonic non-decreasing in cp, strictly increasing inside the clamp', () => {
    let prev = -Infinity;
    for (let cp = -1500; cp <= 1500; cp += 10) {
      const wc = winningChances({ cp });
      if (cp > -1000 && cp <= 1000) expect(wc).toBeGreaterThan(prev);
      else expect(wc).toBeGreaterThanOrEqual(prev);
      prev = wc;
    }
  });

  it('is symmetric: wc(-x) = -wc(x), for cp and mate', () => {
    for (const cp of [1, 25, 71, 300, 999, 1000, 2500]) {
      expect(winningChances({ cp: -cp })).toBeCloseTo(-winningChances({ cp }), 14);
    }
    for (const mate of [1, 2, 7, 10, 15]) {
      expect(winningChances({ mate: -mate })).toBeCloseTo(-winningChances({ mate }), 14);
    }
  });

  it('mate matches raw(sign(m) * (21 - min(10, |m|)) * 100), unclamped', () => {
    expect(winningChances({ mate: 1 })).toBeCloseTo(raw(2000), 12);
    expect(winningChances({ mate: 3 })).toBeCloseTo(raw(1800), 12);
    expect(winningChances({ mate: -2 })).toBeCloseTo(raw(-1900), 12);
    expect(winningChances({ mate: 10 })).toBeCloseTo(raw(1100), 12);
    for (const m of [1, 2, 3, 5, 9, 10, 11, 20, -1, -4, -10, -30]) {
      expect(winningChances({ mate: m })).toBeCloseTo(mateWC(m), 12);
    }
  });

  it('caps |mate| at 10: mate 11 and mate 50 equal mate 10', () => {
    expect(winningChances({ mate: 11 })).toBe(winningChances({ mate: 10 }));
    expect(winningChances({ mate: 50 })).toBe(winningChances({ mate: 10 }));
    expect(winningChances({ mate: -50 })).toBe(winningChances({ mate: -10 }));
  });

  it('a faster mate is worth more: mate 1 > mate 3 > mate 10', () => {
    expect(winningChances({ mate: 1 })).toBeGreaterThan(winningChances({ mate: 3 }));
    expect(winningChances({ mate: 3 })).toBeGreaterThan(winningChances({ mate: 10 }));
    expect(winningChances({ mate: -1 })).toBeLessThan(winningChances({ mate: -3 }));
  });

  it('mate has a larger magnitude than cp 1000 (even capped), on both sides', () => {
    expect(winningChances({ mate: 1 })).toBeGreaterThan(winningChances({ cp: 1000 }));
    for (const m of [1, 5, 10, 11, 99]) {
      expect(winningChances({ mate: m })).toBeGreaterThan(winningChances({ cp: 1000 }));
      expect(winningChances({ mate: -m })).toBeLessThan(winningChances({ cp: -1000 }));
    }
  });

  it('stays strictly inside (−1, 1)', () => {
    const evs: Evaluation[] = [{ cp: 5000 }, { cp: -5000 }, { mate: 1 }, { mate: -1 }, { cp: 0 }];
    for (const ev of evs) {
      const wc = winningChances(ev);
      expect(wc).toBeGreaterThan(-1);
      expect(wc).toBeLessThan(1);
    }
  });
});

describe('whiteShare', () => {
  it('{cp: 0} → 0.5', () => {
    expect(whiteShare({ cp: 0 })).toBe(0.5);
  });

  it('is (winningChances + 1) / 2', () => {
    const evs: Evaluation[] = [{ cp: 30 }, { cp: -71 }, { cp: 1000 }, { cp: -5000 }, { mate: 1 }, { mate: -2 }, { mate: 12 }];
    for (const ev of evs) {
      expect(whiteShare(ev)).toBeCloseTo((winningChances(ev) + 1) / 2, 14);
    }
    expect(whiteShare({ cp: 30 })).toBeCloseTo((raw(30) + 1) / 2, 12);
  });

  it('stays strictly inside (0, 1), above 0.5 for White, below for Black', () => {
    const evs: Evaluation[] = [{ cp: 5000 }, { cp: -5000 }, { mate: 1 }, { mate: -1 }, { mate: 40 }, { mate: -40 }];
    for (const ev of evs) {
      const s = whiteShare(ev);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(1);
    }
    expect(whiteShare({ cp: 30 })).toBeGreaterThan(0.5);
    expect(whiteShare({ cp: -71 })).toBeLessThan(0.5);
    expect(whiteShare({ mate: 3 })).toBeGreaterThan(0.5);
    expect(whiteShare({ mate: -3 })).toBeLessThan(0.5);
  });
});

// ---------------------------------------------------------------------------
// formatEval
// ---------------------------------------------------------------------------

describe('formatEval', () => {
  it("spec examples: 30 → '+0.3', -71 → '-0.7', 4 → '0.0', -4 → '0.0'", () => {
    expect(formatEval({ cp: 30 })).toBe('+0.3');
    expect(formatEval({ cp: -71 })).toBe('-0.7');
    expect(formatEval({ cp: 4 })).toBe('0.0');
    expect(formatEval({ cp: -4 })).toBe('0.0');
  });

  it("halves round toward +∞ (Math.round): 25 → '+0.3', -25 → '-0.2'", () => {
    expect(formatEval({ cp: 25 })).toBe('+0.3');
    expect(formatEval({ cp: -25 })).toBe('-0.2');
    expect(formatEval({ cp: 5 })).toBe('+0.1');
    expect(formatEval({ cp: -15 })).toBe('-0.1');
  });

  it("zero and negative zero both print '0.0' (no sign)", () => {
    expect(formatEval({ cp: 0 })).toBe('0.0');
    // Math.round(-0.5) is -0
    expect(formatEval({ cp: -5 })).toBe('0.0');
    expect(formatEval({ cp: -1 })).toBe('0.0');
  });

  it('always one decimal, with a + sign for White', () => {
    expect(formatEval({ cp: 100 })).toBe('+1.0');
    expect(formatEval({ cp: -100 })).toBe('-1.0');
    expect(formatEval({ cp: 1234 })).toBe('+12.3');
    expect(formatEval({ cp: -1250 })).toBe('-12.5');
    expect(formatEval({ cp: 12 })).toBe('+0.1');
  });

  it("clamps to ±9900: 12345 → '+99.0'", () => {
    expect(formatEval({ cp: 12345 })).toBe('+99.0');
    expect(formatEval({ cp: 9900 })).toBe('+99.0');
    expect(formatEval({ cp: -9900 })).toBe('-99.0');
    expect(formatEval({ cp: -12345 })).toBe('-99.0');
    expect(formatEval({ cp: 9850 })).toBe('+98.5');
  });

  it("mates: {mate:3} → '#3', {mate:-2} → '#-2'", () => {
    expect(formatEval({ mate: 3 })).toBe('#3');
    expect(formatEval({ mate: -2 })).toBe('#-2');
    expect(formatEval({ mate: 1 })).toBe('#1');
    expect(formatEval({ mate: -1 })).toBe('#-1');
    expect(formatEval({ mate: 15 })).toBe('#15');
  });
});

// ---------------------------------------------------------------------------
// showablePositions
// ---------------------------------------------------------------------------

describe('showablePositions', () => {
  // Expected by hand from the spec traversal: DEFAULT_POSITION, then band X nodes in Object.keys order
  // (root, A, B, A1, B1, A1a, B1a), then band Y (root, C, B, B2), each line's fens in order,
  // deduped by positionKey keeping the first occurrence.
  const EXPECTED = [
    DEFAULT_POSITION,
    // root (trunk)
    fenAfter(TRUNK.slice(0, 1)),
    fenAfter(TRUNK.slice(0, 2)),
    fenAfter(TRUNK.slice(0, 3)),
    fenAfter(TRUNK.slice(0, 4)),
    fenAfter(TRUNK),
    // A: 3…Bc5 4.d3
    fenAfter([...TRUNK, 'f8c5']),
    fenAfter(path(A)),
    // B: 3…Nf6 4.Nc3
    fenAfter([...TRUNK, 'g8f6']),
    fenAfter(path(B)),
    // A1: 4…Nf6 5.Nc3 (P, first reached here with halfmove clock 2)
    fenAfter([...path(A), 'g8f6']),
    P_VIA_A,
    // B1: 4…Bc5 new; 5.d3 transposes to P → dropped
    fenAfter([...path(B), 'f8c5']),
    // A1a: 5…O-O, 6.O-O
    fenAfter([...path(A1), 'e8g8']),
    fenAfter(path(A1a)),
    // B1a: 5…O-O transposes → dropped; 6.Bg5 new
    fenAfter(path(B1a)),
    // band Y — root dup; C: 3…Bc5 dup, 4.c3 new; B dup; B2: 4…Nxe4 new
    fenAfter(path(C)),
    fenAfter(path(B2)),
  ];

  it('fixture sanity: 18 distinct position keys', () => {
    expect(new Set(EXPECTED.map(pk)).size).toBe(18);
  });

  it('DEFAULT_POSITION first, then the trunk', () => {
    const got = showablePositions(TREE);
    expect(got[0]).toBe(DEFAULT_POSITION);
    expect(got.slice(1, 6)).toEqual(replay(TRUNK).map((m) => m.fen));
  });

  it('exact list: band order, Object.keys node order, line order, deduped by positionKey keeping the first', () => {
    expect(showablePositions(TREE)).toEqual(EXPECTED);
  });

  it('every returned positionKey is unique', () => {
    const got = showablePositions(TREE);
    expect(new Set(got.map(pk)).size).toBe(got.length);
  });

  it('a transposition keeps the first-seen fen (clock 2), not the later one (clock 0)', () => {
    const got = showablePositions(TREE);
    expect(got).toContain(P_VIA_A);
    expect(got).not.toContain(P_VIA_B);
  });

  it('the shared node B contributes nothing new from the second band', () => {
    const onlyX = showablePositions(makeTree([BAND_X]));
    const both = showablePositions(TREE);
    expect(both.slice(0, onlyX.length)).toEqual(onlyX);
    expect(both.slice(onlyX.length)).toEqual([fenAfter(path(C)), fenAfter(path(B2))]);
  });

  it('band order matters: band Y first puts its positions before band X ones', () => {
    const got = showablePositions(makeTree([BAND_Y, BAND_X]));
    expect(got.slice(0, 9)).toEqual([
      DEFAULT_POSITION,
      ...replay(TRUNK).map((m) => m.fen),
      fenAfter([...TRUNK, 'f8c5']),
      fenAfter(path(C)),
      fenAfter([...TRUNK, 'g8f6']),
    ]);
    expect(new Set(got.map(pk))).toEqual(new Set(EXPECTED.map(pk)));
  });

  it('is deterministic across calls', () => {
    expect(showablePositions(TREE)).toEqual(showablePositions(TREE));
  });

  it('root-only tree → DEFAULT_POSITION plus the 5 trunk positions', () => {
    expect(showablePositions(ROOT_ONLY_TREE)).toEqual([DEFAULT_POSITION, ...replay(TRUNK).map((m) => m.fen)]);
  });
});

// ---------------------------------------------------------------------------
// showableMoves
// ---------------------------------------------------------------------------

describe('showableMoves', () => {
  // Same traversal as showablePositions, deduped by moveKey keeping the first occurrence.
  const EXPECTED: ShowableMove[] = [
    // root: the trunk
    ...[0, 1, 2, 3, 4].map((i) => expectedMove(TRUNK, i)),
    // A: 3…Bc5, 4.d3
    expectedMove(path(A), 5),
    expectedMove(path(A), 6),
    // B: 3…Nf6, 4.Nc3
    expectedMove(path(B), 5),
    expectedMove(path(B), 6),
    // A1: 4…Nf6, 5.Nc3
    expectedMove(path(A1), 7),
    expectedMove(path(A1), 8),
    // B1: 4…Bc5, 5.d3 (different fenBefore from A1's moves → new keys)
    expectedMove(path(B1), 7),
    expectedMove(path(B1), 8),
    // A1a: 5…O-O, 6.O-O
    expectedMove(path(A1a), 9),
    expectedMove(path(A1a), 10),
    // B1a: 5…O-O has A1a's key → dropped; 6.Bg5 new (fenBefore = this line's previous fen)
    expectedMove(path(B1a), 10),
    // band Y: C's 3…Bc5 dup; 4.c3 new; B dup; B2's 4…Nxe4 new
    expectedMove(path(C), 6),
    expectedMove(path(B2), 7),
  ];

  it('fixture sanity: 18 distinct move keys', () => {
    expect(new Set(EXPECTED.map((m) => m.key)).size).toBe(18);
  });

  it('the first 5 entries are the trunk moves e4 e5 Nf3 Nc6 Bc4', () => {
    const got = showableMoves(TREE);
    expect(got.slice(0, 5).map((m) => m.san)).toEqual(TRUNK_SAN);
    expect(got.slice(0, 5).map((m) => m.uci)).toEqual(TRUNK);
  });

  it("first move's fenBefore is DEFAULT_POSITION; fenAfter is the position after 1.e4", () => {
    const [first] = showableMoves(TREE);
    expect(first.fenBefore).toBe(DEFAULT_POSITION);
    expect(first.fenAfter).toBe(AFTER_E4);
    expect(first.key).toBe(moveKey(DEFAULT_POSITION, 'e2e4'));
    expect(first.plyBefore).toBe(0);
    expect(first.mover).toBe('white');
    expect(first.lineSan).toEqual(['e4']);
  });

  it('exact list: traversal order, all fields, deduped by moveKey keeping the first', () => {
    expect(showableMoves(TREE)).toEqual(EXPECTED);
  });

  it('every key is moveKey(fenBefore, uci) and unique', () => {
    const got = showableMoves(TREE);
    for (const m of got) expect(m.key).toBe(moveKey(m.fenBefore, m.uci));
    expect(new Set(got.map((m) => m.key)).size).toBe(got.length);
  });

  it('mover is white exactly when plyBefore is even; plyBefore = lineSan.length - 1', () => {
    const got = showableMoves(TREE);
    for (const m of got) {
      expect(m.mover).toBe(m.plyBefore % 2 === 0 ? 'white' : 'black');
      expect(m.lineSan).toHaveLength(m.plyBefore + 1);
      expect(m.lineSan.at(-1)).toBe(m.san);
    }
    const bc5 = got.find((m) => m.key === mk(ROOT_FEN, 'f8c5'));
    expect(bc5).toMatchObject({ plyBefore: 5, mover: 'black', san: 'Bc5' });
  });

  it('fenAfter and lineSan of a deep move (6.Bg5 after the transposition)', () => {
    const got = showableMoves(TREE);
    const bg5 = got.find((m) => m.uci === 'c1g5');
    expect(bg5).toBeDefined();
    expect(bg5!.fenBefore).toBe(fenAfter([...path(B1), 'e8g8']));
    expect(bg5!.fenAfter).toBe('r1bq1rk1/pppp1ppp/2n2n2/2b1p1B1/2B1P3/2NP1N2/PPP2PPP/R2QK2R b KQ - 2 6');
    expect(bg5!.lineSan).toEqual([...TRUNK_SAN, 'Nf6', 'Nc3', 'Bc5', 'd3', 'O-O', 'Bg5']);
    expect(bg5!.plyBefore).toBe(10);
    expect(bg5!.mover).toBe('white');
  });

  it('a move reached by transposition appears once, from the first line that shows it', () => {
    const got = showableMoves(TREE);
    const castles = got.filter((m) => m.uci === 'e8g8');
    expect(castles).toHaveLength(1);
    expect(castles[0].fenBefore).toBe(P_VIA_A);
    expect(castles[0].lineSan).toEqual([...TRUNK_SAN, 'Bc5', 'd3', 'Nf6', 'Nc3', 'O-O']);
  });

  it('the shared node B and the repeated 3…Bc5 from band Y add nothing new', () => {
    const onlyX = showableMoves(makeTree([BAND_X]));
    const both = showableMoves(TREE);
    expect(both.slice(0, onlyX.length)).toEqual(onlyX);
    expect(both.slice(onlyX.length).map((m) => m.san)).toEqual(['c3', 'Nxe4']);
  });

  it('is deterministic across calls', () => {
    expect(showableMoves(TREE)).toEqual(showableMoves(TREE));
  });

  it('root-only tree → exactly the 5 trunk moves', () => {
    expect(showableMoves(ROOT_ONLY_TREE)).toEqual([0, 1, 2, 3, 4].map((i) => expectedMove(TRUNK, i)));
  });

  it('every move fenAfter is a showable position (by key)', () => {
    const positions = new Set(showablePositions(TREE).map(pk));
    for (const m of showableMoves(TREE)) {
      expect(positions.has(pk(m.fenBefore))).toBe(true);
      expect(positions.has(pk(m.fenAfter))).toBe(true);
    }
  });

  it("a White tree: White's moves are yours (learner), Black's the opponent's", () => {
    for (const m of showableMoves(TREE)) expect(m.role, m.san).toBe(m.mover === 'white' ? 'learner' : 'opponent');
  });

  it("a Black tree: exact list, each level's first move included as yours", () => {
    expect(showableMoves(BLACK_TREE)).toEqual([
      // band X: the trunk, 3…Nf6, then 4.d3 Bc5 and 4.Ng5
      ...[0, 1, 2, 3, 4].map((i) => expectedMove(TRUNK, i, 'black')),
      expectedMove([...TRUNK, 'g8f6'], 5, 'black'),
      expectedMove(blackPath('g8f6', BX_A), 6, 'black'),
      expectedMove(blackPath('g8f6', BX_A), 7, 'black'),
      expectedMove(blackPath('g8f6', BX_B), 6, 'black'),
      // band Y: 3…Bc5, 4.c3 Nf6, 4.d3 Nf6 (transposes to X's 4…Bc5, but a new move), 5.d4 exd4
      expectedMove([...TRUNK, 'f8c5'], 5, 'black'),
      expectedMove(blackPath('f8c5', BY_A), 6, 'black'),
      expectedMove(blackPath('f8c5', BY_A), 7, 'black'),
      expectedMove(blackPath('f8c5', BY_B), 6, 'black'),
      expectedMove(blackPath('f8c5', BY_B), 7, 'black'),
      expectedMove(blackPath('f8c5', BY_A1), 8, 'black'),
      expectedMove(blackPath('f8c5', BY_A1), 9, 'black'),
      // band Z adds nothing new
    ]);
  });

  it("a Black tree: Black's moves are yours (learner), White's the opponent's, from 1.e4 on", () => {
    const got = showableMoves(BLACK_TREE);
    expect(got.slice(0, 6).map((m) => [m.san, m.role])).toEqual([
      ['e4', 'opponent'],
      ['e5', 'learner'],
      ['Nf3', 'opponent'],
      ['Nc6', 'learner'],
      ['Bc4', 'opponent'],
      ['Nf6', 'learner'],
    ]);
    for (const m of got) expect(m.role, m.san).toBe(m.mover === 'black' ? 'learner' : 'opponent');
  });
});

// ---------------------------------------------------------------------------
// yourMoveKeys (progress spec: the membership index of one level)
// ---------------------------------------------------------------------------

describe('yourMoveKeys', () => {
  /** The key of your move `uci` at the end of `before` (UCI from the initial position). */
  const yours = (before: string[], uci: string): string => mk(fenAfter(before), uci);
  const sorted = (keys: string[]): string[] => [...keys].sort();

  it("a White tree's level: your trunk moves (e4, Nf3, Bc4), then every node's move for you, deduped", () => {
    expect(sorted(yourMoveKeys(TREE, BAND_X))).toEqual(
      sorted([
        yours([], 'e2e4'),
        yours(TRUNK.slice(0, 2), 'g1f3'),
        yours(TRUNK.slice(0, 4), 'f1c4'),
        yours([...TRUNK, 'f8c5'], 'd2d3'), // A: 4.d3
        yours([...TRUNK, 'g8f6'], 'b1c3'), // B: 4.Nc3
        yours(path(A1).slice(0, -1), 'b1c3'), // A1: 5.Nc3
        yours(path(B1).slice(0, -1), 'd2d3'), // B1: 5.d3
        yours(path(A1a).slice(0, -1), 'e1g1'), // A1a: 6.O-O
        yours(path(B1a).slice(0, -1), 'c1g5'), // B1a: 6.Bg5 (same position as 6.O-O, another move)
      ]),
    );
  });

  it('only that level: band Y has the trunk, 4.c3 and 4.Nc3; a reply with no move for you adds nothing', () => {
    expect(sorted(yourMoveKeys(TREE, BAND_Y))).toEqual(
      sorted([
        yours([], 'e2e4'),
        yours(TRUNK.slice(0, 2), 'g1f3'),
        yours(TRUNK.slice(0, 4), 'f1c4'),
        yours([...TRUNK, 'f8c5'], 'c2c3'),
        yours([...TRUNK, 'g8f6'], 'b1c3'),
      ]),
    );
  });

  it("a Black tree's level: your trunk moves, the level's first move, then your answers; never White's moves", () => {
    expect(sorted(yourMoveKeys(BLACK_TREE, BLACK_Y))).toEqual(
      sorted([
        yours(TRUNK.slice(0, 1), 'e7e5'),
        yours(TRUNK.slice(0, 3), 'b8c6'),
        yours(TRUNK, 'f8c5'), // 3…Bc5, this level's first move
        yours([...TRUNK, 'f8c5', 'c2c3'], 'g8f6'),
        yours([...TRUNK, 'f8c5', 'd2d3'], 'g8f6'),
        yours(blackPath('f8c5', 'c2c3.g8f6.d2d4'), 'e5d4'),
      ]),
    );
    expect(sorted(yourMoveKeys(BLACK_TREE, BLACK_X))).toEqual(
      sorted([
        yours(TRUNK.slice(0, 1), 'e7e5'),
        yours(TRUNK.slice(0, 3), 'b8c6'),
        yours(TRUNK, 'g8f6'),
        yours(blackPath('g8f6', 'd2d3'), 'f8c5'), // 4.Ng5 has no answer
      ]),
    );
  });

  it('a root-only level: just your trunk moves', () => {
    expect(sorted(yourMoveKeys(ROOT_ONLY_TREE, ROOT_ONLY_TREE.bands[0]))).toEqual(
      sorted([yours([], 'e2e4'), yours(TRUNK.slice(0, 2), 'g1f3'), yours(TRUNK.slice(0, 4), 'f1c4')]),
    );
  });

  it('real data: every level of every opening gives exactly the moves showableMoves calls yours on that level', () => {
    for (const id of AVAILABLE) {
      const tree = JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;
      for (const band of tree.bands) {
        const keys = yourMoveKeys(tree, band);
        const want = showableMoves({ ...tree, bands: [band] })
          .filter((m) => m.role === 'learner')
          .map((m) => m.key);
        expect(new Set(keys).size, `${id} ${band.bandId}: no duplicates`).toBe(keys.length);
        expect(sorted(keys), `${id} ${band.bandId}`).toEqual(sorted(want));
      }
    }
  });
});

// ---------------------------------------------------------------------------
// learnerRepliesTo
// ---------------------------------------------------------------------------

describe('learnerRepliesTo', () => {
  it('collects replies from both bands in first-seen order: 3…Bc5 → [d3 (band X), c3 (band Y)]', () => {
    expect(learnerRepliesTo(TREE, mk(ROOT_FEN, 'f8c5'))).toEqual(['d3', 'c3']);
  });

  it('first-seen order follows band order', () => {
    expect(learnerRepliesTo(makeTree([BAND_Y, BAND_X]), mk(ROOT_FEN, 'f8c5'))).toEqual(['c3', 'd3']);
  });

  it('is distinct: the shared node B gives 3…Nf6 → [Nc3] once', () => {
    expect(learnerRepliesTo(TREE, mk(ROOT_FEN, 'g8f6'))).toEqual(['Nc3']);
  });

  it('deeper opponent moves: 4…Nf6 → [Nc3], 4…Bc5 → [d3]', () => {
    expect(learnerRepliesTo(TREE, mk(fenAfter(path(A)), 'g8f6'))).toEqual(['Nc3']);
    expect(learnerRepliesTo(TREE, mk(fenAfter(path(B)), 'f8c5'))).toEqual(['d3']);
  });

  it('matches by key, so a transposed opponent move gathers replies from every line: 5…O-O → [O-O, Bg5]', () => {
    expect(learnerRepliesTo(TREE, mk(P_VIA_A, 'e8g8'))).toEqual(['O-O', 'Bg5']);
    expect(learnerRepliesTo(TREE, mk(P_VIA_B, 'e8g8'))).toEqual(['O-O', 'Bg5']);
  });

  it('a tree opponent move with no learner reply → []', () => {
    expect(learnerRepliesTo(TREE, mk(fenAfter(path(B)), 'f6e4'))).toEqual([]);
  });

  it("trunk Black moves → the next trunk SAN: 1…e5 → ['Nf3'], 2…Nc6 → ['Bc4']", () => {
    expect(learnerRepliesTo(TREE, mk(AFTER_E4, 'e7e5'))).toEqual(['Nf3']);
    expect(learnerRepliesTo(TREE, mk(fenAfter(TRUNK.slice(0, 3)), 'b8c6'))).toEqual(['Bc4']);
  });

  it('trunk Black-move keys come from showableMoves entries too (1…e5, 2…Nc6)', () => {
    const moves = showableMoves(TREE);
    expect(learnerRepliesTo(TREE, moves[1].key)).toEqual(['Nf3']);
    expect(learnerRepliesTo(TREE, moves[3].key)).toEqual(['Bc4']);
  });

  it('White-move keys → []', () => {
    expect(learnerRepliesTo(TREE, mk(DEFAULT_POSITION, 'e2e4'))).toEqual([]); // 1.e4
    expect(learnerRepliesTo(TREE, mk(fenAfter(TRUNK.slice(0, 4)), 'f1c4'))).toEqual([]); // 3.Bc4
    expect(learnerRepliesTo(TREE, mk(fenAfter([...TRUNK, 'f8c5']), 'd2d3'))).toEqual([]); // 4.d3 (learner move)
    expect(learnerRepliesTo(TREE, mk(fenAfter([...path(A1), 'e8g8']), 'e1g1'))).toEqual([]); // 6.O-O
  });

  it('unknown keys → []', () => {
    expect(learnerRepliesTo(TREE, 'nonsense')).toEqual([]);
    expect(learnerRepliesTo(TREE, '')).toEqual([]);
    expect(learnerRepliesTo(TREE, mk(ROOT_FEN, 'h7h6'))).toEqual([]); // legal but not in the tree
  });

  it('every White showable move key → []', () => {
    for (const m of showableMoves(TREE)) {
      const replies = learnerRepliesTo(TREE, m.key);
      if (m.mover === 'white') expect(replies).toEqual([]);
    }
  });

  it("a Black tree: trunk White moves → the next band-line move: 1.e4 → ['e5'], 2.Nf3 → ['Nc6']", () => {
    expect(learnerRepliesTo(BLACK_TREE, mk(DEFAULT_POSITION, 'e2e4'))).toEqual(['e5']);
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter(TRUNK.slice(0, 2)), 'g1f3'))).toEqual(['Nc6']);
  });

  it("a Black tree: the last trunk move → each level's distinct first move, in level order: 3.Bc4 → [Nf6, Bc5]", () => {
    const bc4 = mk(fenAfter(TRUNK.slice(0, 4)), 'f1c4');
    expect(learnerRepliesTo(BLACK_TREE, bc4)).toEqual(['Nf6', 'Bc5']);
    expect(learnerRepliesTo(makeTree([BLACK_Y, BLACK_X], 'black'), bc4)).toEqual(['Bc5', 'Nf6']);
    expect(learnerRepliesTo(makeTree([BLACK_Y, BLACK_Z], 'black'), bc4)).toEqual(['Bc5']);
  });

  it("a Black tree: a tree White move → the node's answer: 4.c3 → [Nf6], 4.d3 after 3…Nf6 → [Bc5], 5.d4 → [exd4]", () => {
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter([...TRUNK, 'f8c5']), 'c2c3'))).toEqual(['Nf6']);
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter([...TRUNK, 'f8c5']), 'd2d3'))).toEqual(['Nf6']);
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter([...TRUNK, 'g8f6']), 'd2d3'))).toEqual(['Bc5']);
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter(blackPath('f8c5', BY_A)), 'd2d4'))).toEqual(['exd4']);
  });

  it('a Black tree: a tree White move with no answer → []', () => {
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter([...TRUNK, 'g8f6']), 'f3g5'))).toEqual([]); // 4.Ng5
  });

  it('a Black tree: your own moves → [] (1…e5, 2…Nc6, 3…Bc5, 3…Nf6, 4…Nf6, 5…exd4)', () => {
    expect(learnerRepliesTo(BLACK_TREE, mk(AFTER_E4, 'e7e5'))).toEqual([]);
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter(TRUNK.slice(0, 3)), 'b8c6'))).toEqual([]);
    expect(learnerRepliesTo(BLACK_TREE, mk(ROOT_FEN, 'f8c5'))).toEqual([]);
    expect(learnerRepliesTo(BLACK_TREE, mk(ROOT_FEN, 'g8f6'))).toEqual([]);
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter([...TRUNK, 'f8c5', 'c2c3']), 'g8f6'))).toEqual([]);
    expect(learnerRepliesTo(BLACK_TREE, mk(fenAfter([...blackPath('f8c5', BY_A), 'd2d4']), 'e5d4'))).toEqual([]);
  });

  it('a Black tree: every showable move of yours → [], and every White move but the leaf 4.Ng5 has an answer', () => {
    for (const m of showableMoves(BLACK_TREE)) {
      const replies = learnerRepliesTo(BLACK_TREE, m.key);
      if (m.role === 'learner') expect(replies, m.san).toEqual([]);
      else if (m.uci !== 'f3g5') expect(replies.length, m.san).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Game-over results ({ result }) — spec §4.1
// ---------------------------------------------------------------------------

describe('game-over results', () => {
  const WIN: Evaluation = { result: '1-0' };
  const LOSS: Evaluation = { result: '0-1' };
  const DRAW: Evaluation = { result: '1/2-1/2' };

  it("winningChances: '1-0' → exactly 1, '0-1' → exactly -1, '1/2-1/2' → 0", () => {
    expect(winningChances(WIN)).toBe(1);
    expect(winningChances(LOSS)).toBe(-1);
    expect(Math.abs(winningChances(DRAW))).toBe(0);
  });

  it("whiteShare: '1-0' → 1, '0-1' → 0, '1/2-1/2' → 0.5 exactly", () => {
    expect(whiteShare(WIN)).toBe(1);
    expect(Math.abs(whiteShare(LOSS))).toBe(0);
    expect(whiteShare(DRAW)).toBe(0.5);
  });

  it("formatEval: '1-0', '0-1', and '½-½' (U+00BD) for the draw", () => {
    expect(formatEval(WIN)).toBe('1-0');
    expect(formatEval(LOSS)).toBe('0-1');
    expect(formatEval(DRAW)).toBe('½-½');
    expect(formatEval(DRAW)).toHaveLength(3);
  });

  it("'1-0' is ≥ every mate's winningChances; '0-1' is ≤ every negative mate's", () => {
    for (const m of [1, 2, 3, 5, 10, 11, 50]) {
      expect(winningChances(WIN)).toBeGreaterThanOrEqual(winningChances({ mate: m }));
      expect(winningChances(LOSS)).toBeLessThanOrEqual(winningChances({ mate: -m }));
    }
  });
});

// ---------------------------------------------------------------------------
// evalScore (docs/active/engine-veto.spec.md)
// ---------------------------------------------------------------------------

describe('evalScore', () => {
  it('orders mate 1 > mate 5 > cp 2000 > cp 0 > cp −2000 > mate −5 > mate −1', () => {
    const ordered: Evaluation[] = [
      { mate: 1 },
      { mate: 5 },
      { cp: 2000 },
      { cp: 0 },
      { cp: -2000 },
      { mate: -5 },
      { mate: -1 },
    ];
    const scores = ordered.map((ev) => evalScore(ev));
    for (let i = 1; i < scores.length; i++) {
      expect(scores[i - 1], `${JSON.stringify(ordered[i - 1])} > ${JSON.stringify(ordered[i])}`).toBeGreaterThan(
        scores[i],
      );
    }
  });

  it('cp maps to itself', () => {
    for (const cp of [-2000, -101, -1, 1, 37, 100, 2000, 99999]) expect(evalScore({ cp })).toBe(cp);
    expect(Math.abs(evalScore({ cp: 0 }))).toBe(0);
  });

  it('mate m is 100000 − m when m > 0 and −100000 − m when m < 0, so a faster mate is more extreme', () => {
    expect(evalScore({ mate: 1 })).toBe(99999);
    expect(evalScore({ mate: 5 })).toBe(99995);
    expect(evalScore({ mate: 30 })).toBe(99970);
    expect(evalScore({ mate: -1 })).toBe(-99999);
    expect(evalScore({ mate: -5 })).toBe(-99995);
    expect(evalScore({ mate: -30 })).toBe(-99970);
  });

  it("result '1-0' is 1e6 and '0-1' is −1e6, beyond every mate", () => {
    expect(evalScore({ result: '1-0' })).toBe(1e6);
    expect(evalScore({ result: '0-1' })).toBe(-1e6);
    expect(evalScore({ result: '1-0' })).toBeGreaterThan(evalScore({ mate: 1 }));
    expect(evalScore({ result: '0-1' })).toBeLessThan(evalScore({ mate: -1 }));
  });

  it("a draw result ('1/2-1/2') is exactly 0, the same as cp 0", () => {
    expect(evalScore({ result: '1/2-1/2' }) === 0).toBe(true);
    expect(evalScore({ result: '1/2-1/2' })).toBeLessThan(evalScore({ cp: 1 }));
    expect(evalScore({ result: '1/2-1/2' })).toBeGreaterThan(evalScore({ cp: -1 }));
  });
});

// ---------------------------------------------------------------------------
// povScore: evalScore from your side
// ---------------------------------------------------------------------------

describe('povScore', () => {
  it("White: the same number as evalScore, for cp, mate and result evals", () => {
    expect(povScore({ cp: 35 }, 'white')).toBe(35);
    expect(povScore({ cp: -120 }, 'white')).toBe(-120);
    expect(povScore({ mate: 3 }, 'white')).toBe(99997);
    expect(povScore({ mate: -2 }, 'white')).toBe(-99998);
    expect(povScore({ result: '1-0' }, 'white')).toBe(1e6);
    expect(povScore({ result: '0-1' }, 'white')).toBe(-1e6);
  });

  it("Black: its negation, for cp, mate and result evals (good for Black scores high)", () => {
    expect(povScore({ cp: 35 }, 'black')).toBe(-35);
    expect(povScore({ cp: -120 }, 'black')).toBe(120);
    expect(povScore({ mate: 3 }, 'black')).toBe(-99997);
    expect(povScore({ mate: -2 }, 'black')).toBe(99998);
    expect(povScore({ result: '1-0' }, 'black')).toBe(-1e6);
    expect(povScore({ result: '0-1' }, 'black')).toBe(1e6);
  });

  it('a level position and a draw score 0 for both sides', () => {
    for (const side of ['white', 'black'] as const) {
      expect(povScore({ cp: 0 }, side) === 0, side).toBe(true);
      expect(povScore({ result: '1/2-1/2' }, side) === 0, side).toBe(true);
    }
  });

  it('Black prefers what White fears: the order flips (mate −1 best, mate 1 worst)', () => {
    const ordered: Evaluation[] = [{ mate: -1 }, { mate: -5 }, { cp: -2000 }, { cp: 0 }, { cp: 2000 }, { mate: 5 }, { mate: 1 }];
    const scores = ordered.map((ev) => povScore(ev, 'black'));
    for (let i = 1; i < scores.length; i++) expect(scores[i - 1]).toBeGreaterThan(scores[i]);
  });
});
