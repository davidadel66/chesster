import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { Position } from '@xyflow/react';
import { NODE_HEIGHT, NODE_WIDTH, RANK_GAP, SLOT_GAP, layoutBand } from './layout';
import type { BandTree, TreeNode } from './tree/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];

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
 * learner). Defs must be listed parent-first.
 *
 * The returned `nodes` record is inserted in REVERSE build order (root last), so an implementation
 * that walks Object.keys/values instead of `children` from the root gets the order wrong.
 */
function buildBand(rootChildren: string[], defs: Def[]): BandTree {
  const nodes: Record<string, TreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      depth: 0,
      ply: TRUNK.length,
      fen: fenAfter(TRUNK),
      opponentMove: null,
      learnerMove: null,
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
      ply: TRUNK.length + segs.length,
      fen: fenAfter([...TRUNK, ...segs]),
      opponentMove: { san: sanAfter([...TRUNK, ...before], opp), uci: opp, share: d.share, games: d.games },
      learnerMove: learn
        ? { san: sanAfter([...TRUNK, ...before, opp], learn), uci: learn, games: Math.round(d.games * 0.6) }
        : null,
      pathShare: parent.pathShare * d.share,
      games: d.games,
      opening: parent.opening,
      children: d.children,
    };
  }
  const scrambled = Object.fromEntries(Object.entries(nodes).reverse());
  return { bandId: '1400-1800', label: '1400–1800', ratings: [1400, 1600], rootId: 'root', nodes: scrambled };
}

// 3 levels below the root, uneven branching: root 3 children; A 2; A1 2; A2 1 (single child); B 3; C 0.
const A = 'f8c5.c2c3'; //                               3…Bc5 4.c3
const A1 = 'f8c5.c2c3.g8f6.d2d4'; //                    4…Nf6 5.d4
const A1a = 'f8c5.c2c3.g8f6.d2d4.e5d4.c3d4'; //         5…exd4 6.cxd4 (leaf)
const A1b = 'f8c5.c2c3.g8f6.d2d4.c5b6'; //              5…Bb6 (leaf, no learner reply)
const A2 = 'f8c5.c2c3.d7d6.d2d4'; //                    4…d6 5.d4
const A2a = 'f8c5.c2c3.d7d6.d2d4.e5d4.c3d4'; //         5…exd4 6.cxd4 (leaf)
const B = 'g8f6.d2d3'; //                               3…Nf6 4.d3
const B1 = 'g8f6.d2d3.f8c5.c2c3'; //                    4…Bc5 5.c3 (leaf)
const B2 = 'g8f6.d2d3.f8e7.e1g1'; //                    4…Be7 5.O-O (leaf)
const B3 = 'g8f6.d2d3.h7h6'; //                         4…h6 (leaf, no learner reply)
const C = 'h7h6.d2d4'; //                               3…h6 4.d4 (leaf)

const DEFS: Def[] = [
  { id: A, share: 0.45, games: 4500, children: [A1, A2] },
  { id: A1, share: 0.6, games: 2700, children: [A1a, A1b] },
  { id: A1a, share: 0.7, games: 1890, children: [] },
  { id: A1b, share: 0.2, games: 540, children: [] },
  { id: A2, share: 0.3, games: 1350, children: [A2a] },
  { id: A2a, share: 0.9, games: 1215, children: [] },
  { id: B, share: 0.3, games: 3000, children: [B1, B2, B3] },
  { id: B1, share: 0.5, games: 1500, children: [] },
  { id: B2, share: 0.3, games: 900, children: [] },
  { id: B3, share: 0.1, games: 300, children: [] },
  { id: C, share: 0.1, games: 1000, children: [] },
];
const BAND = buildBand([A, B, C], DEFS);

const DFS_ORDER = ['root', A, A1, A1a, A1b, A2, A2a, B, B1, B2, B3, C];

// x = depth * (168 + 80) = depth * 248; leaf slot pitch = 216 + 24 = 240.
// Leaves in DFS order: A1a k0, A1b k1, A2a k2, B1 k3, B2 k4, B3 k5, C k6.
// A1 = (0+240)/2 = 120; A2 = 480 (single child); A = (120+480)/2 = 300;
// B = (720+1200)/2 = 960; root = (300+1440)/2 = 870.
const EXPECTED_POS: Record<string, { x: number; y: number }> = {
  root: { x: 0, y: 870 },
  [A]: { x: 248, y: 300 },
  [A1]: { x: 496, y: 120 },
  [A1a]: { x: 744, y: 0 },
  [A1b]: { x: 744, y: 240 },
  [A2]: { x: 496, y: 480 },
  [A2a]: { x: 744, y: 480 },
  [B]: { x: 248, y: 960 },
  [B1]: { x: 496, y: 720 },
  [B2]: { x: 496, y: 960 },
  [B3]: { x: 496, y: 1200 },
  [C]: { x: 248, y: 1440 },
};

const LEAVES_DFS = [A1a, A1b, A2a, B1, B2, B3, C];

function byId<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((i) => [i.id, i]));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('layout constants', () => {
  it('NODE_WIDTH 168, NODE_HEIGHT 216, RANK_GAP 80, SLOT_GAP 24', () => {
    expect(NODE_WIDTH).toBe(168);
    expect(NODE_HEIGHT).toBe(216);
    expect(RANK_GAP).toBe(80);
    expect(SLOT_GAP).toBe(24);
  });
});

describe('layoutBand: flow nodes', () => {
  const { nodes } = layoutBand(BAND);

  it('one flow node per tree node, ids unique and equal to the tree-node ids', () => {
    expect(nodes).toHaveLength(Object.keys(BAND.nodes).length);
    expect(nodes).toHaveLength(12);
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
    expect([...nodes.map((n) => n.id)].sort()).toEqual(Object.keys(BAND.nodes).sort());
  });

  it('returned in DFS order following `children` order, root first', () => {
    expect(nodes[0].id).toBe('root');
    expect(nodes.map((n) => n.id)).toEqual(DFS_ORDER);
  });

  it("type 'position', data.treeNode is the tree node, source Right / target Left", () => {
    for (const n of nodes) {
      expect(n.type).toBe('position');
      expect(n.data.treeNode).toStrictEqual(BAND.nodes[n.id]);
      expect(n.sourcePosition).toBe(Position.Right);
      expect(n.targetPosition).toBe(Position.Left);
    }
  });

  it('exact top-left positions for every node', () => {
    const got = Object.fromEntries(nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }]));
    expect(got).toEqual(EXPECTED_POS);
  });

  it('x = depth * (NODE_WIDTH + RANK_GAP)', () => {
    for (const n of nodes) {
      expect(n.position.x).toBe(BAND.nodes[n.id].depth * (NODE_WIDTH + RANK_GAP));
    }
  });

  it('leaves take consecutive slots k = 0,1,2… in DFS order: y = k * (NODE_HEIGHT + SLOT_GAP)', () => {
    const m = byId(nodes);
    LEAVES_DFS.forEach((id, k) => {
      expect(m.get(id)?.position.y).toBe(k * (NODE_HEIGHT + SLOT_GAP));
    });
  });

  it("internal node y = midpoint of its first and last child's y (single child → same y)", () => {
    const m = byId(nodes);
    for (const tn of Object.values(BAND.nodes)) {
      if (tn.children.length === 0) continue;
      const first = m.get(tn.children[0])!.position.y;
      const last = m.get(tn.children[tn.children.length - 1])!.position.y;
      expect(m.get(tn.id)!.position.y).toBe((first + last) / 2);
    }
    expect(m.get(A2)!.position.y).toBe(m.get(A2a)!.position.y);
  });

  it('every child x is greater than its parent x', () => {
    const m = byId(nodes);
    for (const tn of Object.values(BAND.nodes)) {
      for (const c of tn.children) {
        expect(m.get(c)!.position.x).toBeGreaterThan(m.get(tn.id)!.position.x);
      }
    }
  });

  it('siblings have strictly increasing y in `children` order', () => {
    const m = byId(nodes);
    for (const tn of Object.values(BAND.nodes)) {
      const ys = tn.children.map((c) => m.get(c)!.position.y);
      for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThan(ys[i - 1]);
    }
  });

  it('no two NODE_WIDTH × NODE_HEIGHT rectangles overlap', () => {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i].position;
        const b = nodes[j].position;
        const overlap =
          a.x < b.x + NODE_WIDTH && b.x < a.x + NODE_WIDTH && a.y < b.y + NODE_HEIGHT && b.y < a.y + NODE_HEIGHT;
        expect(overlap, `${nodes[i].id} overlaps ${nodes[j].id}`).toBe(false);
      }
    }
  });
});

describe('layoutBand: edges', () => {
  const { nodes, edges } = layoutBand(BAND);

  const expectedEdges = Object.values(BAND.nodes)
    .filter((n) => n.parentId !== null)
    .map((n) => ({ parent: n.parentId!, child: n.id, share: n.opponentMove!.share }));

  it('edges.length === nodes.length - 1', () => {
    expect(edges).toHaveLength(nodes.length - 1);
    expect(edges).toHaveLength(11);
  });

  it('exactly one edge per parent→child with id `${parent}->${child}`', () => {
    expect(edges.map((e) => e.id).sort()).toEqual(expectedEdges.map((e) => `${e.parent}->${e.child}`).sort());
  });

  it("source/target, type 'smoothstep', data { share } and strokeWidth 1 + 5*share from the child's opponentMove", () => {
    const m = byId(edges);
    for (const { parent, child, share } of expectedEdges) {
      const e = m.get(`${parent}->${child}`);
      expect(e, `${parent}->${child}`).toBeDefined();
      expect(e!.source).toBe(parent);
      expect(e!.target).toBe(child);
      expect(e!.type).toBe('smoothstep');
      expect(e!.data).toEqual({ share });
      expect(e!.style?.strokeWidth).toBe(1 + 5 * share);
    }
  });

  it('spot-check exact values: root->A share 0.45 width 3.25, B->B3 share 0.1 width 1.5', () => {
    const m = byId(edges);
    expect(m.get(`root->${A}`)!.data).toEqual({ share: 0.45 });
    expect(m.get(`root->${A}`)!.style?.strokeWidth).toBeCloseTo(3.25, 12);
    expect(m.get(`${B}->${B3}`)!.data).toEqual({ share: 0.1 });
    expect(m.get(`${B}->${B3}`)!.style?.strokeWidth).toBeCloseTo(1.5, 12);
  });
});

describe('layoutBand: degenerate bands', () => {
  it('root-only band → one node at (0,0), no edges', () => {
    const band = buildBand([], []);
    const { nodes, edges } = layoutBand(band);
    expect(nodes).toHaveLength(1);
    expect(nodes[0].id).toBe('root');
    expect(nodes[0].position).toEqual({ x: 0, y: 0 });
    expect(edges).toEqual([]);
  });

  it('single-child chain: every node at y 0, x stepping by NODE_WIDTH + RANK_GAP', () => {
    const band = buildBand(
      ['g8f6.d2d3'],
      [
        { id: 'g8f6.d2d3', share: 0.3, games: 3000, children: ['g8f6.d2d3.f8e7.e1g1'] },
        { id: 'g8f6.d2d3.f8e7.e1g1', share: 0.2, games: 600, children: [] },
      ],
    );
    const { nodes, edges } = layoutBand(band);
    expect(nodes.map((n) => [n.id, n.position.x, n.position.y])).toEqual([
      ['root', 0, 0],
      ['g8f6.d2d3', 248, 0],
      ['g8f6.d2d3.f8e7.e1g1', 496, 0],
    ]);
    expect(edges).toHaveLength(2);
  });
});
