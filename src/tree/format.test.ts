/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  trunkEnd,
  bandLine,
  bandLineSan,
  formatLine,
  formatPercent,
  lineMoves,
  mainLineLeaf,
  moveLabel,
  replayUcis,
  sanLine,
  uciToSan,
} from './format';
import { AVAILABLE, SPEEDS, TREE_PARAMS } from '../openings';
import { oneTree } from './types';
import type { BandTree, OpeningTree, TreeNode } from './types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
const TRUNK_SAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move. */
const ROOT_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
const ELLIPSIS = '…';

function playUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

/** chess.js replay of standard-UCI moves from the initial position (throws on an illegal move). */
function replay(moves: string[]): Chess {
  const chess = new Chess();
  for (const m of moves) playUci(chess, m);
  return chess;
}
const fenAfter = (moves: string[]): string => replay(moves).fen();
const sanAfter = (before: string[], uci: string): string => playUci(replay(before), uci).san;

interface Def {
  id: string;
  share: number;
  games: number;
  children: string[];
}

/**
 * Builds a self-consistent BandTree from post-trunk UCI ids, with every fen/san computed by chess.js.
 * A def's parent is the already-built node whose `children` lists it; its own moves are the id
 * segments beyond the parent id (1 segment → opponent move only, learnerMove null; 2 → opponent +
 * learner). Defs must be listed parent-first. With `firstMove` (a Black tree), the root carries it as its
 * learnerMove and every id is a path after it (the band line).
 */
function buildBand(rootChildren: string[], defs: Def[], firstMove?: string): BandTree {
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
  return { bandId: 'all', label: 'All ratings', ratings: [1400, 1600], rootId: 'root', nodes };
}

const A = 'f8c5.c2c3'; // 3…Bc5 4.c3
const A1 = 'f8c5.c2c3.g8f6.d2d4'; // 4…Nf6 5.d4
const B = 'g8f6.d2d3'; // 3…Nf6 4.d3
const B1 = 'g8f6.d2d3.f8c5'; // 4…Bc5, no learner reply (leaf)
const C = 'h7h6'; // 3…h6, no learner reply (leaf at depth 1)

const BAND = buildBand(
  [A, B, C],
  [
    { id: A, share: 0.4, games: 4000, children: [A1] },
    { id: A1, share: 0.5, games: 2000, children: [] },
    { id: B, share: 0.3, games: 3000, children: [B1] },
    { id: B1, share: 0.4, games: 1200, children: [] },
    { id: C, share: 0.15, games: 1500, children: [] },
  ],
);

const TREE: OpeningTree = {
  openingId: 'italian',
  name: 'Italian Game',
  learner: 'white',
  trunk: TRUNK,
  trunkSan: TRUNK_SAN,
  speeds: SPEEDS,
  params: TREE_PARAMS,
  generatedAt: '2026-10-03T00:00:00.000Z',
  bands: [BAND],
};

// The Italian as Black: the root carries your first move 3…Bc5 and branches on White's replies.
const BLACK_FIRST = 'f8c5'; // 3…Bc5
const BK_A = 'c2c3.g8f6'; // 4.c3 Nf6
const BK_A1 = 'c2c3.g8f6.d2d4.e5d4'; // 5.d4 exd4
const BK_B = 'e1g1'; // 4.O-O, no answer (leaf)
const BLACK_BAND = buildBand(
  [BK_A, BK_B],
  [
    { id: BK_A, share: 0.5, games: 3000, children: [BK_A1] },
    { id: BK_A1, share: 0.6, games: 1800, children: [] },
    { id: BK_B, share: 0.3, games: 1800, children: [] },
  ],
  BLACK_FIRST,
);
const BLACK_TREE: OpeningTree = { ...TREE, openingId: 'italian-black', learner: 'black', bands: [BLACK_BAND] };

/** Expected lineMoves output: `fen` after each move, by an independent chess.js replay. */
function expectedLine(ucis: string[], sans: string[]) {
  expect(ucis.length).toBe(sans.length);
  return ucis.map((uci, i) => ({ san: sans[i], uci, fen: fenAfter(ucis.slice(0, i + 1)) }));
}

// ---------------------------------------------------------------------------
// moveLabel
// ---------------------------------------------------------------------------

describe('trunkEnd (the mini board of an opening: the strip, the first run)', () => {
  it('is the position after the trunk and its last move\'s squares', () => {
    expect(trunkEnd(['e2e4', 'e7e5', 'g1f3'])).toEqual({
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
      lastMove: ['g1', 'f3'],
    });
    expect(trunkEnd(['e2e4', 'c7c5']).lastMove).toEqual(['c7', 'c5']);
  });
});

describe('moveLabel', () => {
  it('spec examples: (0,e4) → 1.e4, (4,Bc4) → 3.Bc4, (5,Nf6) → 3…Nf6', () => {
    expect(moveLabel(0, 'e4')).toBe('1.e4');
    expect(moveLabel(4, 'Bc4')).toBe('3.Bc4');
    expect(moveLabel(5, 'Nf6')).toBe(`3${ELLIPSIS}Nf6`);
  });

  it("Black's separator is the single Unicode ellipsis U+2026, not three dots", () => {
    const label = moveLabel(5, 'Nf6');
    expect(label).toBe('3…Nf6');
    expect(label).not.toContain('...');
    expect(label).toHaveLength(5);
  });

  it('first Black move: (1,e5) → 1…e5', () => {
    expect(moveLabel(1, 'e5')).toBe(`1${ELLIPSIS}e5`);
  });

  it('later moves keep SAN suffixes intact: (10,O-O) → 6.O-O, (11,Bxf2+) → 6…Bxf2+', () => {
    expect(moveLabel(10, 'O-O')).toBe('6.O-O');
    expect(moveLabel(11, 'Bxf2+')).toBe(`6${ELLIPSIS}Bxf2+`);
  });
});

// ---------------------------------------------------------------------------
// formatLine
// ---------------------------------------------------------------------------

describe('formatLine', () => {
  it('spec example: the trunk from ply 0', () => {
    expect(formatLine(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])).toBe('1.e4 e5 2.Nf3 Nc6 3.Bc4');
  });

  it('spec example: starting on a Black move numbers the first move with …', () => {
    expect(formatLine(['Nf6', 'd3'], 5)).toBe(`3${ELLIPSIS}Nf6 4.d3`);
  });

  it('spec example: empty line → empty string', () => {
    expect(formatLine([])).toBe('');
  });

  it('empty line with a startPly is still empty', () => {
    expect(formatLine([], 5)).toBe('');
  });

  it('startPly defaults to 0', () => {
    expect(formatLine(['e4'])).toBe('1.e4');
    expect(formatLine(['e4', 'e5'])).toBe('1.e4 e5');
    expect(formatLine(['e4', 'e5'], 0)).toBe('1.e4 e5');
  });

  it('even non-zero startPly: numbers only before White moves', () => {
    expect(formatLine(['Bc4', 'Nf6', 'd3'], 4)).toBe('3.Bc4 Nf6 4.d3');
  });

  it('odd startPly over several moves: only the first Black move gets a number', () => {
    expect(formatLine(['Nf6', 'd3', 'Be7', 'O-O'], 5)).toBe(`3${ELLIPSIS}Nf6 4.d3 Be7 5.O-O`);
    expect(formatLine(['e5', 'Nf3'], 1)).toBe(`1${ELLIPSIS}e5 2.Nf3`);
  });

  it('a single Black move', () => {
    expect(formatLine(['h6'], 5)).toBe(`3${ELLIPSIS}h6`);
  });
});

// ---------------------------------------------------------------------------
// formatPercent
// ---------------------------------------------------------------------------

describe('formatPercent', () => {
  it('spec examples: 0.4249 → 42%, 1 → 100%, 0.004 → <1%', () => {
    expect(formatPercent(0.4249)).toBe('42%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(0.004)).toBe('<1%');
  });

  it('rounds to nearest (Math.round), not truncation', () => {
    expect(formatPercent(0.4251)).toBe('43%');
    expect(formatPercent(0.5)).toBe('50%');
    expect(formatPercent(0.995)).toBe('100%');
  });

  it('<1% exactly when the rounded value is 0, including share 0', () => {
    expect(formatPercent(0)).toBe('<1%');
    expect(formatPercent(0.0049)).toBe('<1%');
  });

  it('0.005 rounds up to 1% (not <1%)', () => {
    expect(formatPercent(0.005)).toBe('1%');
  });
});

// ---------------------------------------------------------------------------
// uciToSan
// ---------------------------------------------------------------------------

describe('uciToSan', () => {
  it("spec example: start fen + g1f3 → 'Nf3'", () => {
    expect(uciToSan(START_FEN, 'g1f3')).toBe('Nf3');
  });

  it('pawn push, Black move, capture, check, castling, promotion', () => {
    expect(uciToSan(START_FEN, 'e2e4')).toBe('e4');
    expect(uciToSan(ROOT_FEN, 'g8f6')).toBe('Nf6');
    expect(uciToSan(fenAfter(['e2e4', 'd7d5']), 'e4d5')).toBe('exd5');
    expect(uciToSan(fenAfter([...TRUNK, 'g8f6']), 'c4f7')).toBe('Bxf7+');
    expect(uciToSan(fenAfter([...TRUNK, 'g8f6', 'd2d3', 'f8e7']), 'e1g1')).toBe('O-O');
    const promo = fenAfter(['g1f3', 'a7a5', 'f3g1', 'a5a4', 'g1f3', 'a4a3', 'f3g1', 'a3b2', 'g1f3']);
    expect(uciToSan(promo, 'b2a1q')).toBe('bxa1=Q');
  });

  it('throws on an illegal move', () => {
    expect(() => uciToSan(START_FEN, 'e2e5')).toThrow();
  });

  it("throws on a move for the side not to move (Black's e7e5 with White to move)", () => {
    expect(() => uciToSan(START_FEN, 'e7e5')).toThrow();
  });

  it('throws on a move from an empty square', () => {
    expect(() => uciToSan(ROOT_FEN, 'd5d4')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// sanLine
// ---------------------------------------------------------------------------

describe('sanLine', () => {
  it("spec example: ['e2e4','e7e5'] → ['e4','e5']", () => {
    expect(sanLine(['e2e4', 'e7e5'])).toEqual(['e4', 'e5']);
  });

  it('empty → empty', () => {
    expect(sanLine([])).toEqual([]);
  });

  it('replays the trunk from the initial position', () => {
    expect(sanLine(TRUNK)).toEqual(TRUNK_SAN);
  });

  it('castling given as standard UCI (e1g1) comes back as O-O', () => {
    expect(sanLine([...TRUNK, 'g8f6', 'd2d3', 'f8e7', 'e1g1'])).toEqual([...TRUNK_SAN, 'Nf6', 'd3', 'Be7', 'O-O']);
  });
});

// ---------------------------------------------------------------------------
// bandLine / bandLineSan
// ---------------------------------------------------------------------------

describe('bandLine / bandLineSan', () => {
  it('a root without a first move (every White tree): exactly the trunk', () => {
    expect(bandLine(TREE, BAND)).toEqual(TRUNK);
    expect(bandLineSan(TREE, BAND)).toEqual(TRUNK_SAN);
  });

  it("a root with your first move: the trunk, then that move (1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5)", () => {
    expect(bandLine(BLACK_TREE, BLACK_BAND)).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']);
    expect(bandLineSan(BLACK_TREE, BLACK_BAND)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
  });

  it("ends at the root's position and ply", () => {
    for (const [tree, band] of [[TREE, BAND], [BLACK_TREE, BLACK_BAND]] as const) {
      const line = bandLine(tree, band);
      expect(line).toHaveLength(band.nodes.root.ply);
      expect(fenAfter(line)).toBe(band.nodes.root.fen);
    }
  });

  it("doesn't alias the tree's trunk", () => {
    bandLine(TREE, BAND).push('g8f6');
    bandLineSan(TREE, BAND).push('Nf6');
    expect(TREE.trunk).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']);
    expect(TREE.trunkSan).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
  });
});

// ---------------------------------------------------------------------------
// lineMoves
// ---------------------------------------------------------------------------

describe('lineMoves', () => {
  it("'root' → exactly the 5 trunk moves with correct san/uci/fen", () => {
    const line = lineMoves(TREE, BAND, 'root');
    expect(line).toHaveLength(5);
    expect(line).toEqual(expectedLine(TRUNK, TRUNK_SAN));
    expect(line[0].fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    expect(line[4].fen).toBe(ROOT_FEN);
  });

  it('depth-1 node with a learnerMove: trunk, then opponentMove, then learnerMove', () => {
    const line = lineMoves(TREE, BAND, A);
    expect(line).toEqual(expectedLine([...TRUNK, 'f8c5', 'c2c3'], [...TRUNK_SAN, 'Bc5', 'c3']));
    expect(line[line.length - 1].fen).toBe(BAND.nodes[A].fen);
  });

  it('depth-2 node: every node on the path from the root child down contributes opponent + learner moves', () => {
    const line = lineMoves(TREE, BAND, A1);
    expect(line).toHaveLength(9);
    expect(line).toEqual(
      expectedLine([...TRUNK, 'f8c5', 'c2c3', 'g8f6', 'd2d4'], [...TRUNK_SAN, 'Bc5', 'c3', 'Nf6', 'd4']),
    );
    // fen after each node's last move matches that node's stored fen
    expect(line[6].fen).toBe(BAND.nodes[A].fen);
    expect(line[8].fen).toBe(BAND.nodes[A1].fen);
  });

  it('node without a learnerMove ends on its opponentMove', () => {
    const line = lineMoves(TREE, BAND, B1);
    expect(line).toHaveLength(8);
    expect(line).toEqual(
      expectedLine([...TRUNK, 'g8f6', 'd2d3', 'f8c5'], [...TRUNK_SAN, 'Nf6', 'd3', 'Bc5']),
    );
    expect(line[7].fen).toBe(BAND.nodes[B1].fen);
  });

  it('depth-1 leaf without a learnerMove: trunk + one opponent move', () => {
    const line = lineMoves(TREE, BAND, C);
    expect(line).toEqual(expectedLine([...TRUNK, 'h7h6'], [...TRUNK_SAN, 'h6']));
  });

  it("a root with your first move: 'root' → the band line (trunk + 3…Bc5)", () => {
    expect(lineMoves(BLACK_TREE, BLACK_BAND, 'root')).toEqual(
      expectedLine([...TRUNK, 'f8c5'], [...TRUNK_SAN, 'Bc5']),
    );
  });

  it('a root with your first move: a node line is the band line, then each node\'s opponent (+ your) move', () => {
    const line = lineMoves(BLACK_TREE, BLACK_BAND, BK_A1);
    expect(line).toEqual(
      expectedLine([...TRUNK, 'f8c5', 'c2c3', 'g8f6', 'd2d4', 'e5d4'], [...TRUNK_SAN, 'Bc5', 'c3', 'Nf6', 'd4', 'exd4']),
    );
    expect(line.at(-1)?.fen).toBe(BLACK_BAND.nodes[BK_A1].fen);
    expect(lineMoves(BLACK_TREE, BLACK_BAND, BK_B)).toEqual(
      expectedLine([...TRUNK, 'f8c5', 'e1g1'], [...TRUNK_SAN, 'Bc5', 'O-O']),
    );
  });

  it('throws Error on an unknown nodeId', () => {
    expect(() => lineMoves(TREE, BAND, 'nope')).toThrow(Error);
  });

  it('throws on an id that is only a prefix of a real node id (not itself a node)', () => {
    expect(() => lineMoves(TREE, BAND, 'f8c5')).toThrow(Error);
  });

  it('throws on the empty id', () => {
    expect(() => lineMoves(TREE, BAND, '')).toThrow(Error);
  });
});

// ---------------------------------------------------------------------------
// replayUcis
// ---------------------------------------------------------------------------

describe('replayUcis', () => {
  it("spec example: ['e2e4','e7e5'] → sans ['e4','e5'] with the correct fens", () => {
    expect(replayUcis(['e2e4', 'e7e5'])).toEqual([
      { san: 'e4', uci: 'e2e4', fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' },
      { san: 'e5', uci: 'e7e5', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' },
    ]);
  });

  it('empty → empty', () => {
    expect(replayUcis([])).toEqual([]);
  });

  it('replays the trunk from the initial position', () => {
    const line = replayUcis(TRUNK);
    expect(line).toEqual(expectedLine(TRUNK, TRUNK_SAN));
    expect(line[4].fen).toBe(ROOT_FEN);
  });

  it('castling given as standard UCI (e1g1) comes back as O-O, uci unchanged', () => {
    const ucis = [...TRUNK, 'g8f6', 'd2d3', 'f8e7', 'e1g1'];
    const line = replayUcis(ucis);
    expect(line).toEqual(expectedLine(ucis, [...TRUNK_SAN, 'Nf6', 'd3', 'Be7', 'O-O']));
    expect(line.at(-1)).toEqual({
      san: 'O-O',
      uci: 'e1g1',
      fen: 'r1bqk2r/ppppbppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 b kq - 2 5',
    });
  });

  it('agrees with lineMoves for a tree node (trunk + node id moves)', () => {
    expect(replayUcis([...TRUNK, ...A1.split('.')])).toEqual(lineMoves(TREE, BAND, A1));
  });

  it('each call starts from the initial position (no shared state between calls)', () => {
    const first = replayUcis(['e2e4']);
    expect(replayUcis(['e2e4'])).toEqual(first);
    expect(replayUcis(['d2d4'])[0].fen).toBe('rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1');
  });

  it('throws on an illegal move', () => {
    expect(replayUcis(['e2e4'])).toHaveLength(1); // the function exists and replays legal input
    expect(() => replayUcis(['e2e5'])).toThrow();
  });

  it('throws on an illegal move later in the line', () => {
    expect(replayUcis(['e2e4', 'e7e5'])).toHaveLength(2);
    expect(() => replayUcis(['e2e4', 'e7e5', 'e4e5'])).toThrow();
  });

  it('throws on a move for the side not to move, and on a move from an empty square', () => {
    expect(replayUcis(['e2e4', 'e7e5'])[1].san).toBe('e5');
    expect(() => replayUcis(['e7e5'])).toThrow();
    expect(() => replayUcis(['e2e4', 'e6e5'])).toThrow(); // e6 is empty
  });
});

// ---------------------------------------------------------------------------
// mainLineLeaf (app-shell §4.4, §5.1)
// ---------------------------------------------------------------------------

describe('mainLineLeaf', () => {
  // The fixture band's defs, reusable in any root-children order.
  const DEFS: Def[] = [
    { id: A, share: 0.4, games: 4000, children: [A1] },
    { id: A1, share: 0.5, games: 2000, children: [] },
    { id: B, share: 0.3, games: 3000, children: [B1] },
    { id: B1, share: 0.4, games: 1200, children: [] },
    { id: C, share: 0.15, games: 1500, children: [] },
  ];

  it('hand-built band: follows children[0] from root down to the leaf (root → A → A1)', () => {
    expect(mainLineLeaf(BAND)).toBe(A1);
  });

  it('follows the children order, not games: with B listed first (fewer games than A) → B1', () => {
    expect(mainLineLeaf(buildBand([B, A, C], DEFS))).toBe(B1);
  });

  it('stops at the first leaf on the chain, even when it is shallow and siblings go deeper (C first → C)', () => {
    expect(mainLineLeaf(buildBand([C, A, B], DEFS))).toBe(C);
  });

  it('walks a deeper chain to its end and ignores later children at every level', () => {
    const A1x = `${A1}.e5d4.c3d4`; // 5…exd4 6.cxd4
    const A1x1 = `${A1x}.c5b4`; // 6…Bb4+, no learner reply (leaf at depth 4)
    const A1y = `${A1}.f6e4`; // 5…Nxe4 (leaf, second child)
    const band = buildBand(
      [A, B, C],
      [
        { id: A, share: 0.4, games: 4000, children: [A1] },
        { id: A1, share: 0.5, games: 2000, children: [A1x, A1y] },
        { id: A1x, share: 0.6, games: 1200, children: [A1x1] },
        { id: A1x1, share: 0.7, games: 800, children: [] },
        { id: A1y, share: 0.2, games: 400, children: [] },
        { id: B, share: 0.3, games: 3000, children: [B1] },
        { id: B1, share: 0.4, games: 1200, children: [] },
        { id: C, share: 0.15, games: 1500, children: [] },
      ],
    );
    expect(band.nodes[A1x1].depth).toBe(4);
    expect(mainLineLeaf(band)).toBe(A1x1);
  });

  it("root-only band (root has no children) → 'root'", () => {
    const band = buildBand([], []);
    expect(Object.keys(band.nodes)).toEqual(['root']);
    expect(mainLineLeaf(band)).toBe('root');
  });

  it('the real one tree of every AVAILABLE opening: the result is a leaf, and every step on its path is its parent’s children[0]', () => {
    // `?? []` keeps the rest of this file runnable if AVAILABLE is missing; this test then fails.
    const ids: readonly string[] = AVAILABLE ?? [];
    expect(ids, 'data: AVAILABLE includes italian').toContain('italian');
    for (const id of ids) {
      const tree = JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;
      const band = oneTree(tree);
      const nodes = band!.nodes;
      expect(nodes.root.children.length, `data: the real ${id} root has children`).toBeGreaterThan(0);

      const leaf = mainLineLeaf(band!);
      expect(nodes[leaf], `${id}: mainLineLeaf returned ${leaf}, which is not a node`).toBeDefined();
      expect(leaf, id).not.toBe('root');
      expect(nodes[leaf].children, id).toEqual([]);

      let steps = 0;
      for (let nodeId = leaf; nodeId !== 'root'; steps++) {
        const parentId = nodes[nodeId].parentId;
        expect(parentId, `${id}: ${nodeId} has a parent`).not.toBeNull();
        expect(nodes[parentId!].children[0], `${id}: ${nodeId} is children[0] of ${parentId}`).toBe(nodeId);
        nodeId = parentId!;
        expect(steps).toBeLessThan(1000); // cycle guard
      }
      expect(steps, id).toBe(nodes[leaf].depth);
    }
  });
});
