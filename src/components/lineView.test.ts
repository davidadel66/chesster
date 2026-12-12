/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { isMainLine, nodeAtPly, nodeCard, noteFor, openingNameAt } from './lineView';
import { lineMoves } from '../tree/format';
import { SPEEDS, TREE_PARAMS } from '../openings';
import { oneTree } from '../tree/types';
import type { BandTree, NoteTable, Opening, OpeningTree, TreeNode } from '../tree/types';

// design-v2 spec §1 "Note card title", §4.2 (Centre, `.note-below`) and §8. The note title is
// `{moveLabel} — {opening name}` where the opening name is that of the node reached at the cursor (the
// root's for trunk plies), with a "Main line" badge when that node is its parent's `children[0]`; at
// cursor −1 the starting-position copy is kept (no node). Every expected value below is derived from the
// tree data or the spec, never from the module under test.

// ---------------------------------------------------------------------------
// Real data: the Italian's one tree
// ---------------------------------------------------------------------------

const italian = JSON.parse(
  readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8'),
) as OpeningTree;
const band = oneTree(italian);
const T = italian.trunk.length;
const root = band.nodes.root;

/** Root-exclusive path from the root's first child down to `id`. */
function pathTo(b: BandTree, id: string): TreeNode[] {
  const path: TreeNode[] = [];
  for (let n = b.nodes[id]; n.parentId !== null; n = b.nodes[n.parentId]) path.unshift(n);
  return path;
}

/**
 * Independent oracle: the node reached at each line index of `id`'s line. The plies up to the root (the trunk,
 * plus your first move when the root carries one) → root; then each path node owns its opponent move and (if
 * present) its learner move, in that order.
 */
function expectedPlyNodes(b: BandTree, id: string): string[] {
  const out: string[] = Array.from({ length: b.nodes.root.ply }, () => 'root');
  for (const n of pathTo(b, id)) {
    if (n.opponentMove) out.push(n.id);
    if (n.learnerMove) out.push(n.id);
  }
  return out;
}

/** Follows `children[0]` from the root to a leaf. */
function mainLineLeaf(b: BandTree): TreeNode {
  let n = b.nodes.root;
  while (n.children.length > 0) n = b.nodes[n.children[0]];
  return n;
}

const leaf = mainLineLeaf(band);

// ---------------------------------------------------------------------------
// Hand-built band: 3-ply trunk (Queen's Gambit), null openings, a leaf with no learner move, and a `nodes`
// key order that disagrees with `children` order.
// ---------------------------------------------------------------------------

const QG_TRUNK = ['d2d4', 'd7d5', 'c2c4'];

function playUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

const QGD: Opening = { eco: 'D30', name: "Queen's Gambit Declined" };
const SEMI_SLAV: Opening = { eco: 'D43', name: 'Semi-Slav Defense' };
const SLAV: Opening = { eco: 'D11', name: 'Slav Defense' };

interface Def {
  id: string;
  opening: Opening | null;
  children: string[];
  games: number;
}

const ROOT_CHILDREN = ['e7e6.b1c3', 'c7c6.g1f3', 'd5c4.e2e4'];

// Insertion order deliberately puts non-first children before first children.
const DEFS: Def[] = [
  { id: 'd5c4.e2e4', opening: null, children: [], games: 100 },
  { id: 'c7c6.g1f3', opening: SLAV, children: ['c7c6.g1f3.g8f6.b1c3'], games: 300 },
  { id: 'c7c6.g1f3.g8f6.b1c3', opening: null, children: [], games: 200 },
  { id: 'e7e6.b1c3', opening: QGD, children: ['e7e6.b1c3.g8f6.c1g5', 'e7e6.b1c3.c7c6.e2e3'], games: 600 },
  { id: 'e7e6.b1c3.c7c6.e2e3', opening: SEMI_SLAV, children: ['e7e6.b1c3.c7c6.e2e3.g8f6'], games: 200 },
  { id: 'e7e6.b1c3.c7c6.e2e3.g8f6', opening: null, children: [], games: 150 }, // opponent move only
  { id: 'e7e6.b1c3.g8f6.c1g5', opening: null, children: ['e7e6.b1c3.g8f6.c1g5.f8e7.e2e3'], games: 350 },
  { id: 'e7e6.b1c3.g8f6.c1g5.f8e7.e2e3', opening: null, children: [], games: 300 },
];

function parentOf(id: string): string {
  for (const d of DEFS) if (d.children.includes(id)) return d.id;
  if (ROOT_CHILDREN.includes(id)) return 'root';
  throw new Error(`no parent for ${id}`);
}

function buildQgTree(): OpeningTree {
  const rootChess = new Chess();
  const trunkSan = QG_TRUNK.map((u) => playUci(rootChess, u).san);
  const nodes: Record<string, TreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      depth: 0,
      ply: QG_TRUNK.length,
      fen: rootChess.fen(),
      opponentMove: null,
      learnerMove: null,
      pathShare: 1,
      games: 1000,
      opening: null, // no name anywhere above the named children → fallback
      children: ROOT_CHILDREN,
    },
  };
  for (const d of DEFS) {
    const parentId = parentOf(d.id);
    const parentSegs = parentId === 'root' ? 0 : parentId.split('.').length;
    const segs = d.id.split('.');
    const own = segs.slice(parentSegs);
    const chess = new Chess();
    for (const u of [...QG_TRUNK, ...segs.slice(0, parentSegs)]) playUci(chess, u);
    const parent = nodes[parentId];
    const share = d.games / parent.games;
    const opp = playUci(chess, own[0]);
    const learner = own[1] ? playUci(chess, own[1]) : null;
    nodes[d.id] = {
      id: d.id,
      parentId,
      depth: parent.depth + 1,
      ply: QG_TRUNK.length + segs.length,
      fen: chess.fen(),
      opponentMove: { san: opp.san, uci: own[0], share, games: d.games },
      learnerMove: learner ? { san: learner.san, uci: own[1], games: d.games } : null,
      pathShare: parent.pathShare * share,
      games: d.games,
      opening: d.opening,
      children: d.children,
    };
  }
  const qgBand: BandTree = { bandId: 'all', label: 'All ratings', ratings: [1400, 1600], rootId: 'root', nodes };
  return {
    openingId: 'queens-gambit',
    name: "Queen's Gambit",
    learner: 'white',
    trunk: QG_TRUNK,
    trunkSan,
    speeds: SPEEDS,
    params: TREE_PARAMS,
    generatedAt: '2026-10-04T00:00:00.000Z',
    bands: [qgBand],
  };
}

const qg = buildQgTree();
const qgBand = qg.bands[0];
const QT = QG_TRUNK.length;
const FALLBACK = 'Fallback Opening Name';

// ---------------------------------------------------------------------------
// Hand-built band, the Italian as Black: the root carries your first move 3…Bc5 (so the band line is 6 plies)
// and branches on White's replies; ids are paths after the band line.
// ---------------------------------------------------------------------------

const BLACK_FIRST = 'f8c5'; // 3…Bc5
const BK_A = 'c2c3.g8f6'; // 4.c3 Nf6
const BK_A1 = 'c2c3.g8f6.d2d4.e5d4'; // 5.d4 exd4
const BK_B = 'e1g1'; // 4.O-O, no answer (leaf)

function buildBlackTree(): OpeningTree {
  const line = [...italian.trunk, BLACK_FIRST];
  const fenAfter = (ucis: string[]) => {
    const chess = new Chess();
    for (const u of ucis) playUci(chess, u);
    return chess.fen();
  };
  const sanAfter = (before: string[], uci: string) => {
    const chess = new Chess(fenAfter(before));
    return playUci(chess, uci).san;
  };
  const node = (id: string, parentId: string, own: number, children: string[]): TreeNode => {
    const segs = id.split('.');
    const before = [...line, ...segs.slice(0, segs.length - own)];
    return {
      id,
      parentId,
      depth: parentId === 'root' ? 1 : 2,
      ply: line.length + segs.length,
      fen: fenAfter([...line, ...segs]),
      opponentMove: { san: sanAfter(before, segs[segs.length - own]), uci: segs[segs.length - own], share: 0.5, games: 500 },
      learnerMove: own === 2 ? { san: sanAfter([...line, ...segs.slice(0, -1)], segs.at(-1)!), uci: segs.at(-1)!, games: 300 } : null,
      pathShare: 0.5,
      games: 500,
      opening: null,
      children,
    };
  };
  const nodes: Record<string, TreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      depth: 0,
      ply: line.length,
      fen: fenAfter(line),
      opponentMove: null,
      learnerMove: { san: 'Bc5', uci: BLACK_FIRST, games: 4000 },
      pathShare: 1,
      games: 4000,
      opening: { eco: 'C50', name: 'Italian Game: Giuoco Piano' },
      children: [BK_A, BK_B],
    },
    [BK_A]: node(BK_A, 'root', 2, [BK_A1]),
    [BK_A1]: node(BK_A1, BK_A, 2, []),
    [BK_B]: node(BK_B, 'root', 1, []),
  };
  const blackBand: BandTree = { bandId: 'all', label: 'All ratings', ratings: [1400, 1600], rootId: 'root', nodes };
  return { ...italian, openingId: 'italian-black', learner: 'black', bands: [blackBand] };
}

const black = buildBlackTree();
const blackBand = black.bands[0];

// ---------------------------------------------------------------------------
// nodeAtPly
// ---------------------------------------------------------------------------

describe('nodeAtPly', () => {
  it('fixture sanity: the Italian main-line leaf is at least 3 deep and has a learner move', () => {
    expect(T).toBe(5);
    expect(leaf.depth).toBeGreaterThanOrEqual(3);
    expect(leaf.learnerMove).not.toBeNull();
  });

  it('every trunk ply (0 … trunk.length−1) maps to the root, for a deep node, a depth-1 node and the root', () => {
    for (const id of [leaf.id, root.children[0], root.children[1], 'root']) {
      for (let i = 0; i < T; i++) expect(nodeAtPly(italian, band, id, i)?.id, `${id} @ ${i}`).toBe('root');
    }
  });

  it('cursor −1 (the initial position) returns null, whatever node is selected', () => {
    for (const id of ['root', root.children[0], leaf.id]) expect(nodeAtPly(italian, band, id, -1)).toBeNull();
    expect(nodeAtPly(qg, qgBand, 'e7e6.b1c3.g8f6.c1g5.f8e7.e2e3', -1)).toBeNull();
  });

  it('boundary plies: trunk.length−1 → root, trunk.length and trunk.length+1 → the depth-1 node, +2 and +3 → depth 2', () => {
    const [c1, c2] = pathTo(band, leaf.id);
    expect(nodeAtPly(italian, band, leaf.id, T - 1)?.id).toBe('root');
    expect(nodeAtPly(italian, band, leaf.id, T)?.id).toBe(c1.id); // c1's opponent move
    expect(nodeAtPly(italian, band, leaf.id, T + 1)?.id).toBe(c1.id); // c1's learner move
    expect(nodeAtPly(italian, band, leaf.id, T + 2)?.id).toBe(c2.id); // c2's opponent move
    expect(nodeAtPly(italian, band, leaf.id, T + 3)?.id).toBe(c2.id); // c2's learner move
  });

  it("a depth-1 node's opponent ply and learner ply (its whole line past the trunk) both map to it", () => {
    for (const id of root.children) {
      const n = band.nodes[id];
      expect(n.learnerMove).not.toBeNull();
      expect(nodeAtPly(italian, band, id, T)?.id).toBe(id);
      expect(nodeAtPly(italian, band, id, T + 1)?.id).toBe(id);
    }
  });

  it("follows the selected node's own path, not the main line (a non-first root reply)", () => {
    const second = root.children[1];
    expect(second).toBeDefined();
    const deep = mainLineLeafFrom(band, second);
    expect(nodeAtPly(italian, band, deep.id, T)?.id).toBe(second);
    expect(nodeAtPly(italian, band, deep.id, T + 1)?.id).toBe(second);
    expect(nodeAtPly(italian, band, deep.id, T)?.id).not.toBe(root.children[0]);
  });

  it('the last index of a line is the selected node itself', () => {
    for (const id of Object.keys(band.nodes)) {
      if (id === 'root') continue;
      const last = lineMoves(italian, band, id).length - 1;
      expect(nodeAtPly(italian, band, id, last)?.id, id).toBe(id);
    }
  });

  it('matches the oracle at every index of every line in the band (indices as lineMoves lists them)', () => {
    for (const id of Object.keys(band.nodes)) {
      const expected = expectedPlyNodes(band, id);
      expect(lineMoves(italian, band, id)).toHaveLength(expected.length);
      const actual = expected.map((_, i) => nodeAtPly(italian, band, id, i)?.id);
      expect(actual, id).toEqual(expected);
    }
  });

  it('uses the tree’s trunk length (3-ply Queen’s Gambit trunk): ply 2 → root, ply 3 and 4 → depth 1', () => {
    const id = 'e7e6.b1c3.g8f6.c1g5.f8e7.e2e3';
    expect(nodeAtPly(qg, qgBand, id, QT - 1)?.id).toBe('root');
    expect(nodeAtPly(qg, qgBand, id, QT)?.id).toBe('e7e6.b1c3');
    expect(nodeAtPly(qg, qgBand, id, QT + 1)?.id).toBe('e7e6.b1c3');
    expect(nodeAtPly(qg, qgBand, id, QT + 2)?.id).toBe('e7e6.b1c3.g8f6.c1g5');
    expect(nodeAtPly(qg, qgBand, id, QT + 3)?.id).toBe('e7e6.b1c3.g8f6.c1g5');
    expect(nodeAtPly(qg, qgBand, id, QT + 4)?.id).toBe(id);
    expect(nodeAtPly(qg, qgBand, id, QT + 5)?.id).toBe(id);
  });

  it('a leaf with no learner move: its single opponent ply (the last index) maps to it', () => {
    const id = 'e7e6.b1c3.c7c6.e2e3.g8f6';
    expect(qgBand.nodes[id].learnerMove).toBeNull();
    const len = lineMoves(qg, qgBand, id).length;
    expect(len).toBe(QT + 5); // 2 + 2 + 1 moves past the trunk
    expect(nodeAtPly(qg, qgBand, id, len - 1)?.id).toBe(id);
    expect(nodeAtPly(qg, qgBand, id, len - 2)?.id).toBe('e7e6.b1c3.c7c6.e2e3');
    expect(nodeAtPly(qg, qgBand, id, len - 3)?.id).toBe('e7e6.b1c3.c7c6.e2e3');
  });

  it('a root with your first move: every band-line ply (the trunk and 3…Bc5) maps to the root', () => {
    for (const id of ['root', BK_A, BK_A1, BK_B]) {
      for (let i = 0; i <= T; i++) expect(nodeAtPly(black, blackBand, id, i)?.id, `${id} @ ${i}`).toBe('root');
    }
  });

  it('a root with your first move: White\'s reply and your answer after it map to the depth-1 node', () => {
    expect(nodeAtPly(black, blackBand, BK_A1, T + 1)?.id).toBe(BK_A); // 4.c3
    expect(nodeAtPly(black, blackBand, BK_A1, T + 2)?.id).toBe(BK_A); // 4…Nf6
    expect(nodeAtPly(black, blackBand, BK_A1, T + 3)?.id).toBe(BK_A1); // 5.d4
    expect(nodeAtPly(black, blackBand, BK_A1, T + 4)?.id).toBe(BK_A1); // 5…exd4
    expect(nodeAtPly(black, blackBand, BK_B, T + 1)?.id).toBe(BK_B); // 4.O-O, the leaf's last ply
  });

  it('a root with your first move: matches the oracle at every index of every line', () => {
    for (const id of Object.keys(blackBand.nodes)) {
      const expected = expectedPlyNodes(blackBand, id);
      expect(lineMoves(black, blackBand, id)).toHaveLength(expected.length);
      expect(
        expected.map((_, i) => nodeAtPly(black, blackBand, id, i)?.id),
        id,
      ).toEqual(expected);
    }
  });

  it('matches the oracle at every index of every line in the hand-built band', () => {
    for (const id of Object.keys(qgBand.nodes)) {
      const expected = expectedPlyNodes(qgBand, id);
      expect(lineMoves(qg, qgBand, id)).toHaveLength(expected.length);
      expect(
        expected.map((_, i) => nodeAtPly(qg, qgBand, id, i)?.id),
        id,
      ).toEqual(expected);
    }
  });
});

function mainLineLeafFrom(b: BandTree, id: string): TreeNode {
  let n = b.nodes[id];
  while (n.children.length > 0) n = b.nodes[n.children[0]];
  return n;
}

// ---------------------------------------------------------------------------
// openingNameAt
// ---------------------------------------------------------------------------

describe('openingNameAt', () => {
  it("Italian: every node's name is its own opening name; the fallback is never used", () => {
    for (const n of Object.values(band.nodes)) {
      expect(n.opening, n.id).not.toBeNull();
      expect(openingNameAt(band, n, FALLBACK), n.id).toBe(n.opening!.name);
    }
  });

  it("Italian note title: trunk plies show the root's name, the last ply shows the selected node's own name", () => {
    expect(root.opening?.name).toBeTruthy();
    expect(leaf.opening?.name).toBeTruthy();
    expect(leaf.opening!.name).not.toBe(root.opening!.name); // otherwise this test couldn't fail
    for (let i = 0; i < T; i++) {
      const n = nodeAtPly(italian, band, leaf.id, i)!;
      expect(openingNameAt(band, n, FALLBACK)).toBe(root.opening!.name);
    }
    const last = nodeAtPly(italian, band, leaf.id, lineMoves(italian, band, leaf.id).length - 1)!;
    expect(openingNameAt(band, last, FALLBACK)).toBe(leaf.opening!.name);
  });

  it("Italian note title: at the depth-1 plies the name is the depth-1 node's, not the deep leaf's", () => {
    const c1 = band.nodes[root.children[0]];
    expect(c1.opening!.name).not.toBe(leaf.opening!.name);
    expect(openingNameAt(band, nodeAtPly(italian, band, leaf.id, T)!, FALLBACK)).toBe(c1.opening!.name);
    expect(openingNameAt(band, nodeAtPly(italian, band, leaf.id, T + 1)!, FALLBACK)).toBe(c1.opening!.name);
  });

  it("a node's own name wins over a differently named ancestor", () => {
    expect(openingNameAt(qgBand, qgBand.nodes['e7e6.b1c3.c7c6.e2e3'], FALLBACK)).toBe(SEMI_SLAV.name);
    expect(openingNameAt(qgBand, qgBand.nodes['e7e6.b1c3'], FALLBACK)).toBe(QGD.name);
  });

  it("a null opening falls back to the parent's name", () => {
    expect(qgBand.nodes['e7e6.b1c3.g8f6.c1g5'].opening).toBeNull();
    expect(openingNameAt(qgBand, qgBand.nodes['e7e6.b1c3.g8f6.c1g5'], FALLBACK)).toBe(QGD.name);
    expect(openingNameAt(qgBand, qgBand.nodes['c7c6.g1f3.g8f6.b1c3'], FALLBACK)).toBe(SLAV.name);
  });

  it('a null opening under a null parent falls back to the nearest named ancestor (the grandparent)', () => {
    expect(openingNameAt(qgBand, qgBand.nodes['e7e6.b1c3.g8f6.c1g5.f8e7.e2e3'], FALLBACK)).toBe(QGD.name);
  });

  it("a leaf with no learner move and no opening takes its parent's name", () => {
    expect(openingNameAt(qgBand, qgBand.nodes['e7e6.b1c3.c7c6.e2e3.g8f6'], FALLBACK)).toBe(SEMI_SLAV.name);
  });

  it('no name on the node or any ancestor → the fallback, verbatim', () => {
    expect(openingNameAt(qgBand, qgBand.nodes['d5c4.e2e4'], FALLBACK)).toBe(FALLBACK);
    expect(openingNameAt(qgBand, qgBand.nodes['d5c4.e2e4'], 'Other')).toBe('Other');
  });

  it("an unnamed root uses the fallback, never a descendant's name", () => {
    expect(openingNameAt(qgBand, qgBand.nodes.root, FALLBACK)).toBe(FALLBACK);
  });

  it('hand-built note title: trunk plies → fallback (unnamed root), then the reached node’s inherited name', () => {
    const id = 'e7e6.b1c3.g8f6.c1g5.f8e7.e2e3';
    const nameAt = (i: number) => openingNameAt(qgBand, nodeAtPly(qg, qgBand, id, i)!, FALLBACK);
    expect(nameAt(0)).toBe(FALLBACK);
    expect(nameAt(QT - 1)).toBe(FALLBACK);
    expect(nameAt(QT)).toBe(QGD.name);
    expect(nameAt(QT + 5)).toBe(QGD.name);
  });
});

// ---------------------------------------------------------------------------
// isMainLine
// ---------------------------------------------------------------------------

describe('isMainLine', () => {
  it('the root is never the main line', () => {
    expect(isMainLine(band, root)).toBe(false);
    expect(isMainLine(qgBand, qgBand.nodes.root)).toBe(false);
  });

  it("the node reached at any trunk ply (the root) is not badged", () => {
    for (let i = 0; i < T; i++) expect(isMainLine(band, nodeAtPly(italian, band, leaf.id, i)!)).toBe(false);
  });

  it("Italian: root.children[0] is the main line, every other root reply is not", () => {
    expect(root.children.length).toBeGreaterThanOrEqual(2);
    expect(isMainLine(band, band.nodes[root.children[0]])).toBe(true);
    for (const id of root.children.slice(1)) expect(isMainLine(band, band.nodes[id]), id).toBe(false);
  });

  it("Italian: true exactly when the node is its parent's children[0], for every node in the band", () => {
    let trues = 0;
    let falses = 0;
    for (const n of Object.values(band.nodes)) {
      const expected = n.parentId !== null && band.nodes[n.parentId].children[0] === n.id;
      expect(isMainLine(band, n), n.id).toBe(expected);
      if (expected) trues++;
      else falses++;
    }
    expect(trues).toBeGreaterThan(0);
    expect(falses).toBeGreaterThan(1); // the root plus at least one sibling
  });

  it('every node on the main line to the leaf is badged', () => {
    for (const n of pathTo(band, leaf.id)) expect(isMainLine(band, n), n.id).toBe(true);
  });

  it('decided by children order, not by the key order of band.nodes', () => {
    expect(Object.keys(qgBand.nodes).indexOf('c7c6.g1f3')).toBeLessThan(Object.keys(qgBand.nodes).indexOf('e7e6.b1c3'));
    expect(isMainLine(qgBand, qgBand.nodes['e7e6.b1c3'])).toBe(true);
    expect(isMainLine(qgBand, qgBand.nodes['c7c6.g1f3'])).toBe(false);
    expect(isMainLine(qgBand, qgBand.nodes['d5c4.e2e4'])).toBe(false);
    expect(isMainLine(qgBand, qgBand.nodes['e7e6.b1c3.g8f6.c1g5'])).toBe(true);
    expect(isMainLine(qgBand, qgBand.nodes['e7e6.b1c3.c7c6.e2e3'])).toBe(false);
  });

  it("is about the parent's children[0] only: the first child of a side line is badged", () => {
    expect(isMainLine(qgBand, qgBand.nodes['c7c6.g1f3.g8f6.b1c3'])).toBe(true); // only child of a non-first reply
    expect(isMainLine(qgBand, qgBand.nodes['e7e6.b1c3.c7c6.e2e3.g8f6'])).toBe(true); // only child, no learner move
  });

  it('the node reached at a ply is badged per that node, not per the selected node', () => {
    const id = 'e7e6.b1c3.c7c6.e2e3.g8f6'; // under a side line (children[1]) of the main reply
    expect(isMainLine(qgBand, nodeAtPly(qg, qgBand, id, QT)!)).toBe(true); // e7e6.b1c3
    expect(isMainLine(qgBand, nodeAtPly(qg, qgBand, id, QT + 2)!)).toBe(false); // e7e6.b1c3.c7c6.e2e3
    expect(isMainLine(qgBand, nodeAtPly(qg, qgBand, id, QT + 4)!)).toBe(true); // the leaf
  });
});

// ---------------------------------------------------------------------------
// nodeCard (the study tree's cards: `{move} {aside}`, then `{reply}`; `lastUci` is the highlighted move)
// ---------------------------------------------------------------------------

describe('nodeCard', () => {
  it('a White root card is the last trunk move with "Start", no reply, and highlights that move', () => {
    expect(nodeCard(italian, root)).toEqual({ move: '3.Bc4', aside: 'Start', reply: '', lastUci: 'f1c4' });
    expect(nodeCard(qg, qgBand.nodes.root)).toEqual({ move: '2.c4', aside: 'Start', reply: '', lastUci: 'c2c4' });
  });

  it('a root with your first move: the last trunk move with "Start", your first move as the reply, highlighted', () => {
    expect(nodeCard(black, blackBand.nodes.root)).toEqual({
      move: '3.Bc4',
      aside: 'Start',
      reply: '→ 3…Bc5',
      lastUci: 'f8c5',
    });
  });

  it('a reply card: the opponent move with its share, then your answer, highlighting your answer', () => {
    expect(nodeCard(qg, qgBand.nodes['e7e6.b1c3'])).toEqual({ move: '2…e6', aside: '60%', reply: '→ 3.Nc3', lastUci: 'b1c3' });
    expect(nodeCard(black, blackBand.nodes[BK_A])).toEqual({ move: '4.c3', aside: '50%', reply: '→ 4…Nf6', lastUci: 'g8f6' });
    expect(nodeCard(black, blackBand.nodes[BK_A1])).toEqual({ move: '5.d4', aside: '50%', reply: '→ 5…exd4', lastUci: 'e5d4' });
  });

  it('a reply card with no answer: no reply row, highlighting the opponent move', () => {
    expect(nodeCard(qg, qgBand.nodes['e7e6.b1c3.c7c6.e2e3.g8f6'])).toEqual({ move: '4…Nf6', aside: '75%', reply: '', lastUci: 'g8f6' });
    expect(nodeCard(black, blackBand.nodes[BK_B])).toEqual({ move: '4.O-O', aside: '50%', reply: '', lastUci: 'e1g1' });
  });
});

// ---------------------------------------------------------------------------
// noteFor: the why-note of one move of a line, shared by Explore's note card and Practice's Why
// (easier-learning 04). The expected notes are the Italian notes file's own text, quoted.
// ---------------------------------------------------------------------------

describe('noteFor', () => {
  const italianNotes = JSON.parse(
    readFileSync(new URL('../data/italian.notes.json', import.meta.url), 'utf8'),
  ) as NoteTable;

  /** A line as Explore and Practice hold it: each move's SAN, UCI and the position after it. */
  function lineOf(ucis: string[]): { san: string; uci: string; fen: string }[] {
    const chess = new Chess();
    return ucis.map((uci) => ({ san: playUci(chess, uci).san, uci, fen: chess.fen() }));
  }

  it('a move with a note: the first move is read from the initial position, a later one from the position before it', () => {
    const line = lineOf(['e2e4', 'e7e5']);
    expect(noteFor(italianNotes, line, 0)).toBe(
      'White grabs space in the centre and opens lines for the queen and the light-squared bishop, the most popular way to start the game.',
    );
    expect(noteFor(italianNotes, line, 1)).toBe(
      'Black matches White in the centre, claiming space of its own and opening lines for the dark-squared bishop and the queen.',
    );
  });

  it('a move without a note, or no move at that index: undefined', () => {
    const line = lineOf(['a2a3', 'e7e5']);
    expect(noteFor(italianNotes, line, 0)).toBeUndefined();
    expect(noteFor(italianNotes, line, -1)).toBeUndefined();
    expect(noteFor(italianNotes, line, 2)).toBeUndefined();
    expect(noteFor(italianNotes, [], 0)).toBeUndefined();
  });

  it('a punish: the mistake and the punish after the trunk are read from the positions they are played in', () => {
    const line = lineOf([...italian.trunk, 'c6d4', 'f3d4']); // 3…Nd4?, 4.Nxd4
    expect(noteFor(italianNotes, line, line.length - 2)).toBe(
      "A cheeky trap: if White grabs the e5 pawn, Black's queen jumps to g5 with a crushing attack, but the move is objectively dubious.",
    );
    expect(noteFor(italianNotes, line, line.length - 1)).toBe(
      'White simply trades off the knight, sidestepping the trap and leaving Black with doubled d-pawns and slower development.',
    );
  });
});
