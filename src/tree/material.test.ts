/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { AVAILABLE } from '../openings';
import { PIECE_VALUES, materialDiff } from './material';
import type { MaterialDiff, PieceType } from './material';
import type { OpeningTree } from './types';

// app-shell spec §4.5 (materialDiff) and §5.1 (`src/tree/material.test.ts`).

/** Every AVAILABLE opening's committed tree (multi-opening spec §5). `?? []` keeps the pure tests
 * above runnable if AVAILABLE is missing; the data check below then fails. */
const TREES: OpeningTree[] = (AVAILABLE ?? []).map(
  (id) => JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree,
);

// ---------------------------------------------------------------------------
// Helpers (independent of the module under test)
// ---------------------------------------------------------------------------

/** The FEN after playing `sans` with chess.js from the initial position (throws on an illegal move). */
function fenAfter(sans: string[]): string {
  const chess = new Chess();
  for (const san of sans) chess.move(san);
  return chess.fen();
}

const ORDER: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
const VALUE: Record<PieceType, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };

/** Piece counts per side from chess.js's board — a different parser than the FEN placement string. */
function boardCounts(fen: string): { w: Record<string, number>; b: Record<string, number> } {
  const counts = { w: {} as Record<string, number>, b: {} as Record<string, number> };
  for (const row of new Chess(fen).board()) {
    for (const sq of row) {
      if (sq) counts[sq.color][sq.type] = (counts[sq.color][sq.type] ?? 0) + 1;
    }
  }
  return counts;
}

/** §4.5 recomputed from chess.js's board: per-type net counts in q r b n p order, and Σ value difference. */
function independentDiff(fen: string): MaterialDiff {
  const { w, b } = boardCounts(fen);
  const out: MaterialDiff = { white: [], black: [], score: 0 };
  for (const type of ORDER) {
    const d = (w[type] ?? 0) - (b[type] ?? 0);
    if (d > 0) out.white.push({ type, count: d });
    if (d < 0) out.black.push({ type, count: -d });
    out.score += d * VALUE[type];
  }
  return out;
}

const START_FEN = new Chess().fen();

// ---------------------------------------------------------------------------
// PIECE_VALUES
// ---------------------------------------------------------------------------

describe('PIECE_VALUES', () => {
  it('P1 N3 B3 R5 Q9, and nothing else (no king)', () => {
    expect(PIECE_VALUES).toEqual({ q: 9, r: 5, b: 3, n: 3, p: 1 });
  });
});

// ---------------------------------------------------------------------------
// The three §4.5 examples, from real chess.js-played games
// ---------------------------------------------------------------------------

describe('materialDiff: spec examples', () => {
  it('start position → level: [] / [] / 0', () => {
    expect(materialDiff(START_FEN)).toEqual({ white: [], black: [], score: 0 });
  });

  it('White up a knight (1.e4 Nc6 2.Nf3 Nd4 3.Nxd4) → white [n×1], black [], +3', () => {
    const fen = fenAfter(['e4', 'Nc6', 'Nf3', 'Nd4', 'Nxd4']);
    expect(materialDiff(fen)).toEqual({ white: [{ type: 'n', count: 1 }], black: [], score: 3 });
  });

  it('White knight vs Black bishop + pawn, each side missing the other’s → white [n×1], black [b×1, p×1], −1', () => {
    // White wins the d4 knight; Black wins the b5 bishop (cxb5) and the e4 pawn (dxe4).
    const fen = fenAfter(['e4', 'Nc6', 'Nf3', 'Nd4', 'Nxd4', 'd5', 'Bb5+', 'c6', 'Nc3', 'cxb5', 'a3', 'dxe4']);
    expect(materialDiff(fen)).toEqual({
      white: [{ type: 'n', count: 1 }],
      black: [
        { type: 'b', count: 1 },
        { type: 'p', count: 1 },
      ],
      score: -1,
    });
  });
});

// ---------------------------------------------------------------------------
// Further cases
// ---------------------------------------------------------------------------

describe('materialDiff: sides, order, kings, promotion', () => {
  it('Black up a rook (1.a4 e5 2.Ra3 Bxa3) → white [], black [r×1], −5 (score is White minus Black)', () => {
    const fen = fenAfter(['a4', 'e5', 'Ra3', 'Bxa3']);
    expect(materialDiff(fen)).toEqual({ white: [], black: [{ type: 'r', count: 1 }], score: -5 });
  });

  it('order is q r b n p — White holds every piece type, Black only the king', () => {
    const fen = '4k3/8/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1';
    expect(materialDiff(fen)).toEqual({
      white: [
        { type: 'q', count: 1 },
        { type: 'r', count: 2 },
        { type: 'b', count: 2 },
        { type: 'n', count: 2 },
        { type: 'p', count: 8 },
      ],
      black: [],
      score: 39,
    });
  });

  it('order is q r b n p — Black holds every piece type, White only the king', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/8/4K3 w kq - 0 1';
    expect(materialDiff(fen)).toEqual({
      white: [],
      black: [
        { type: 'q', count: 1 },
        { type: 'r', count: 2 },
        { type: 'b', count: 2 },
        { type: 'n', count: 2 },
        { type: 'p', count: 8 },
      ],
      score: -39,
    });
  });

  it('order is q r b n p within each side when the types interleave between sides', () => {
    // White: R2 B1 N2 P8 (no queen). Black: Q1 R1 B2 N1 P6.
    const fen = 'r1bqkb2/pppppp1n/8/8/8/2N5/PPPPPPPP/R1B1K1NR w KQq - 0 1';
    expect(materialDiff(fen)).toEqual({
      white: [
        { type: 'r', count: 1 },
        { type: 'n', count: 1 },
        { type: 'p', count: 2 },
      ],
      black: [
        { type: 'q', count: 1 },
        { type: 'b', count: 1 },
      ],
      score: 27 - 29,
    });
  });

  it('kings are ignored: bare kings → level, and a king never appears as a type or adds value', () => {
    expect(materialDiff('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toEqual({ white: [], black: [], score: 0 });
    expect(materialDiff('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1')).toEqual({
      white: [{ type: 'p', count: 1 }],
      black: [],
      score: 1,
    });
    expect(materialDiff('4k3/4p3/8/8/8/8/8/4K3 w - - 0 1')).toEqual({
      white: [],
      black: [{ type: 'p', count: 1 }],
      score: -1,
    });
  });

  it('promotion: an extra white queen and one fewer white pawn → white [q×1], black [p×1], +8', () => {
    // The a-pawn has become a queen on a3; every other piece is at home.
    const fen = 'rnbqkbnr/pppppppp/8/8/8/Q7/1PPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(materialDiff(fen)).toEqual({
      white: [{ type: 'q', count: 1 }],
      black: [{ type: 'p', count: 1 }],
      score: 8,
    });
  });

  it('promotion played with chess.js (1.a4 Nf6 2.a5 Ng8 3.a6 Nf6 4.axb7 Ng8 5.bxa8=Q) → white [q×1, r×1], +14', () => {
    const fen = fenAfter(['a4', 'Nf6', 'a5', 'Ng8', 'a6', 'Nf6', 'axb7', 'Ng8', 'bxa8=Q']);
    expect(materialDiff(fen)).toEqual({
      white: [
        { type: 'q', count: 1 },
        { type: 'r', count: 1 },
      ],
      black: [],
      score: 14,
    });
  });

  it('only the placement field counts: side to move, castling, en passant and clocks change nothing', () => {
    const placement = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPP2PPP/RNBQKBNR'; // White 7 pawns, Black 8
    const want = { white: [], black: [{ type: 'p', count: 1 }], score: -1 };
    expect(materialDiff(`${placement} w KQkq - 0 3`)).toEqual(want);
    expect(materialDiff(`${placement} b - - 12 40`)).toEqual(want);
  });

  it('agrees with the independent recount on every example above', () => {
    for (const fen of [
      START_FEN,
      fenAfter(['e4', 'Nc6', 'Nf3', 'Nd4', 'Nxd4']),
      fenAfter(['e4', 'Nc6', 'Nf3', 'Nd4', 'Nxd4', 'd5', 'Bb5+', 'c6', 'Nc3', 'cxb5', 'a3', 'dxe4']),
      fenAfter(['a4', 'Nf6', 'a5', 'Ng8', 'a6', 'Nf6', 'axb7', 'Ng8', 'bxa8=Q']),
      'r1bqkb2/pppppp1n/8/8/8/2N5/PPPPPPPP/R1B1K1NR w KQq - 0 1',
    ]) {
      expect(materialDiff(fen), fen).toEqual(independentDiff(fen));
    }
  });
});

// ---------------------------------------------------------------------------
// Every node of the real tree
// ---------------------------------------------------------------------------

describe('materialDiff over every node fen of every AVAILABLE opening tree', () => {
  const nodes = TREES.flatMap((tree) =>
    tree.bands.flatMap((b) => Object.values(b.nodes).map((node) => ({ band: `${tree.openingId}/${b.bandId}`, node }))),
  );

  it('data: every AVAILABLE tree is loaded, including italian', () => {
    expect(TREES.map((t) => t.openingId)).toEqual([...AVAILABLE]);
    expect(TREES.map((t) => t.openingId)).toContain('italian');
  });

  it('data: there are nodes, and some of them (across all openings combined) are not level (so the check below bites)', () => {
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.filter(({ node }) => independentDiff(node.fen).score !== 0).length).toBeGreaterThan(0);
  });

  it('score equals Σ value(White) − Σ value(Black) recomputed independently, and the per-type lists match', () => {
    const mismatches: string[] = [];
    for (const { band, node } of nodes) {
      const got = materialDiff(node.fen);
      const want = independentDiff(node.fen);
      if (got.score !== want.score) mismatches.push(`${band} ${node.id}: score ${got.score}, want ${want.score}`);
      if (JSON.stringify(got.white) !== JSON.stringify(want.white) || JSON.stringify(got.black) !== JSON.stringify(want.black)) {
        mismatches.push(`${band} ${node.id}: lists ${JSON.stringify([got.white, got.black])}, want ${JSON.stringify([want.white, want.black])}`);
      }
    }
    expect(mismatches).toEqual([]);
  });
});
