import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { Position } from '@xyflow/react';
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  RANK_GAP,
  SLOT_GAP,
  TB_NODE_HEIGHT,
  TB_NODE_WIDTH,
  expandAll,
  expandPath,
  layoutBand,
} from './layout';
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

// ---------------------------------------------------------------------------
// Progressive disclosure (spec §4.7 visibility rules, expandPath, expandAll; §5.1)
//
// Everything is computed inside `it` blocks so a missing export fails only these tests and the
// original S4 tests above keep running.
// ---------------------------------------------------------------------------

type FlowNode = ReturnType<typeof layoutBand>['nodes'][number];

/** BAND's ids with ≥ 1 child. */
const WITH_CHILDREN = ['root', A, A1, A2, B];

/**
 * Independent oracle for the §4.7 visibility rule, in DFS (`children`) order: the root is always
 * visible; any other node is visible iff its parent is visible and the parent's id is in `expanded`.
 */
function visibleDfs(band: BandTree, expanded: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const walk = (id: string): void => {
    out.push(id);
    if (expanded.has(id)) for (const c of band.nodes[id].children) walk(c);
  };
  walk('root');
  return out;
}

const positions = (nodes: FlowNode[]): Record<string, { x: number; y: number }> =>
  Object.fromEntries(nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }]));

const expandedFlags = (nodes: FlowNode[]): Record<string, boolean> =>
  Object.fromEntries(nodes.map((n) => [n.id, n.data.expanded]));

describe('layoutBand(band, expanded): progressive disclosure', () => {
  it('default (expanded omitted) equals layoutBand(band, expandAll(band)) in node ids, positions and edges', () => {
    const def = layoutBand(BAND);
    const all = layoutBand(BAND, expandAll(BAND));
    expect(all.nodes.map((n) => n.id)).toEqual(def.nodes.map((n) => n.id));
    expect(all.nodes.map((n) => n.id)).toEqual(DFS_ORDER);
    expect(positions(all.nodes)).toEqual(positions(def.nodes));
    expect(positions(all.nodes)).toEqual(EXPECTED_POS);
    expect(all.edges).toEqual(def.edges);
  });

  it('default: data.expanded is true exactly for the nodes with children (with or without expandAll)', () => {
    const want = Object.fromEntries(DFS_ORDER.map((id) => [id, WITH_CHILDREN.includes(id)]));
    expect(expandedFlags(layoutBand(BAND).nodes)).toEqual(want);
    expect(expandedFlags(layoutBand(BAND, expandAll(BAND)).nodes)).toEqual(want);
  });

  it("root only: Set(['root']) → root + its children, children in slots 0…n−1, root at their midpoint", () => {
    const { nodes, edges } = layoutBand(BAND, new Set(['root']));
    expect(nodes.map((n) => n.id)).toEqual(['root', A, B, C]);
    // slot pitch 240; children at k = 0,1,2; root = (0 + 480) / 2.
    expect(positions(nodes)).toEqual({
      root: { x: 0, y: 240 },
      [A]: { x: 248, y: 0 },
      [B]: { x: 248, y: 240 },
      [C]: { x: 248, y: 480 },
    });
    expect(edges).toHaveLength(BAND.nodes.root.children.length);
    expect(edges.map((e) => e.id)).toEqual([`root->${A}`, `root->${B}`, `root->${C}`]);
    expect(expandedFlags(nodes)).toEqual({ root: true, [A]: false, [B]: false, [C]: false });
  });

  it('empty set → only the root at (0,0), data.expanded false, no edges', () => {
    const { nodes, edges } = layoutBand(BAND, new Set());
    expect(nodes).toHaveLength(1);
    expect(nodes[0].id).toBe('root');
    expect(nodes[0].position).toEqual({ x: 0, y: 0 });
    expect(nodes[0].data.expanded).toBe(false);
    expect(edges).toEqual([]);
  });

  it("childless root: Set(['root']) on a root-only band → root.data.expanded is false (no children to show)", () => {
    const band = buildBand([], []);
    const { nodes, edges } = layoutBand(band, new Set(['root']));
    expect(nodes.map((n) => n.id)).toEqual(['root']);
    expect(nodes[0].position).toEqual({ x: 0, y: 0 });
    expect(nodes[0].data.expanded).toBe(false);
    expect(edges).toEqual([]);
  });

  it('hidden ancestor: expanded ids under a collapsed ancestor have no effect and their children are not rendered', () => {
    const rootOnly = layoutBand(BAND, new Set(['root']));
    const withHidden = layoutBand(BAND, new Set(['root', A1, A2]));
    expect(withHidden).toEqual(rootOnly);
    const ids = withHidden.nodes.map((n) => n.id);
    for (const hidden of [A1, A2, A1a, A1b, A2a]) expect(ids).not.toContain(hidden);

    // Root collapsed: nothing below it shows, whatever else is in the set.
    const rootCollapsed = layoutBand(BAND, new Set([A, A1, B]));
    expect(rootCollapsed.nodes.map((n) => n.id)).toEqual(['root']);
    expect(rootCollapsed.nodes[0].position).toEqual({ x: 0, y: 0 });
    expect(rootCollapsed.nodes[0].data.expanded).toBe(false);
    expect(rootCollapsed.edges).toEqual([]);
  });

  it('ids of childless nodes in expanded have no effect', () => {
    expect(layoutBand(BAND, new Set(['root', C]))).toEqual(layoutBand(BAND, new Set(['root'])));
    expect(layoutBand(BAND, new Set(['root', B, B1, B3]))).toEqual(layoutBand(BAND, new Set(['root', B])));
    const flags = expandedFlags(layoutBand(BAND, new Set(['root', B, B1, B3])).nodes);
    expect(flags[B1]).toBe(false);
    expect(flags[B3]).toBe(false);
    expect(flags[C]).toBe(false);
  });

  it('collapsed internal node takes exactly one slot, like a leaf: {root, B} (A collapsed)', () => {
    const { nodes, edges } = layoutBand(BAND, new Set(['root', B]));
    expect(nodes.map((n) => n.id)).toEqual(['root', A, B, B1, B2, B3, C]);
    // Slots: A k0, B1 k1, B2 k2, B3 k3, C k4. B = (240+720)/2 = 480; root = (0+960)/2 = 480.
    expect(positions(nodes)).toEqual({
      root: { x: 0, y: 480 },
      [A]: { x: 248, y: 0 },
      [B]: { x: 248, y: 480 },
      [B1]: { x: 496, y: 240 },
      [B2]: { x: 496, y: 480 },
      [B3]: { x: 496, y: 720 },
      [C]: { x: 248, y: 960 },
    });
    expect(edges.map((e) => e.id).sort()).toEqual(
      [`root->${A}`, `root->${B}`, `root->${C}`, `${B}->${B1}`, `${B}->${B2}`, `${B}->${B3}`].sort(),
    );
    expect(expandedFlags(nodes)).toEqual({
      root: true,
      [A]: false,
      [B]: true,
      [B1]: false,
      [B2]: false,
      [B3]: false,
      [C]: false,
    });
  });

  it('collapsed internal nodes one level down each take one slot: {root, A} (A1, A2 collapsed)', () => {
    const { nodes } = layoutBand(BAND, new Set(['root', A]));
    expect(nodes.map((n) => n.id)).toEqual(['root', A, A1, A2, B, C]);
    // Slots: A1 k0, A2 k1, B k2, C k3. A = (0+240)/2 = 120; root = (120+720)/2 = 420.
    expect(positions(nodes)).toEqual({
      root: { x: 0, y: 420 },
      [A]: { x: 248, y: 120 },
      [A1]: { x: 496, y: 0 },
      [A2]: { x: 496, y: 240 },
      [B]: { x: 248, y: 480 },
      [C]: { x: 248, y: 720 },
    });
    expect(expandedFlags(nodes)).toEqual({ root: true, [A]: true, [A1]: false, [A2]: false, [B]: false, [C]: false });
  });

  it('partial expansion {root, A, A1}: exact positions', () => {
    const { nodes } = layoutBand(BAND, new Set(['root', A, A1]));
    expect(nodes.map((n) => n.id)).toEqual(['root', A, A1, A1a, A1b, A2, B, C]);
    // Slots: A1a k0, A1b k1, A2 k2 (collapsed), B k3 (collapsed), C k4.
    // A1 = 120; A = (120+480)/2 = 300; root = (300+960)/2 = 630.
    expect(positions(nodes)).toEqual({
      root: { x: 0, y: 630 },
      [A]: { x: 248, y: 300 },
      [A1]: { x: 496, y: 120 },
      [A1a]: { x: 744, y: 0 },
      [A1b]: { x: 744, y: 240 },
      [A2]: { x: 496, y: 480 },
      [B]: { x: 248, y: 720 },
      [C]: { x: 248, y: 960 },
    });
  });

  it('data.treeNode is the unmodified tree node even when its children are hidden', () => {
    const { nodes } = layoutBand(BAND, new Set(['root']));
    const m = byId(nodes);
    expect(m.get(A)!.data.treeNode).toStrictEqual(BAND.nodes[A]);
    expect(m.get(A)!.data.treeNode.children).toEqual([A1, A2]);
    expect(m.get(B)!.data.treeNode.children).toEqual([B1, B2, B3]);
  });

  it('size fields: every flow node has width === NODE_WIDTH and height === NODE_HEIGHT', () => {
    const cases: (ReadonlySet<string> | undefined)[] = [
      undefined,
      expandAll(BAND),
      new Set(),
      new Set(['root']),
      new Set(['root', B]),
      new Set(['root', A, A1]),
    ];
    for (const expanded of cases) {
      const { nodes } = layoutBand(BAND, expanded);
      for (const n of nodes) {
        expect(n.width, n.id).toBe(NODE_WIDTH);
        expect(n.height, n.id).toBe(NODE_HEIGHT);
      }
    }
    for (const n of layoutBand(buildBand([], [])).nodes) {
      expect(n.width).toBe(NODE_WIDTH);
      expect(n.height).toBe(NODE_HEIGHT);
    }
  });

  it('does not mutate the expanded set it is given', () => {
    const expanded = new Set(['root', A, A1b]);
    layoutBand(BAND, expanded);
    expect([...expanded]).toEqual(['root', A, A1b]);
  });
});

const PARTIALS: [string, string[]][] = [
  ['{}', []],
  ["{'root'}", ['root']],
  ['{root, A}', ['root', A]],
  ['{root, B}', ['root', B]],
  ['{root, A, A1}', ['root', A, A1]],
  ['{root, A, A2, B}', ['root', A, A2, B]],
  ['{root, A1, B} (A1 hidden under collapsed A)', ['root', A1, B]],
  ['{root, C, B3} (childless ids only)', ['root', C, B3]],
  ['all ids with children', WITH_CHILDREN],
];

describe.each(PARTIALS)('layoutBand guarantees on partial expansion %s', (_name, ids) => {
  const expanded: ReadonlySet<string> = new Set(ids);
  const vis = (): string[] => visibleDfs(BAND, expanded);
  const lay = () => layoutBand(BAND, expanded);

  it('one flow node per visible tree node, returned in DFS order (root first)', () => {
    const { nodes } = lay();
    expect(nodes.map((n) => n.id)).toEqual(vis());
    expect(nodes[0].id).toBe('root');
  });

  it('edges.length === nodes.length - 1, one per visible parent→child, connecting only visible nodes', () => {
    const { nodes, edges } = lay();
    const visible = new Set(vis());
    expect(edges).toHaveLength(nodes.length - 1);
    for (const e of edges) {
      expect(visible.has(e.source), e.id).toBe(true);
      expect(visible.has(e.target), e.id).toBe(true);
    }
    const want = vis()
      .filter((id) => id !== 'root')
      .map((id) => `${BAND.nodes[id].parentId}->${id}`);
    expect(edges.map((e) => e.id).sort()).toEqual(want.sort());
  });

  it("edge fields: source/target, 'smoothstep', data { share } and strokeWidth from the child's share", () => {
    for (const e of lay().edges) {
      const child = BAND.nodes[e.target];
      expect(e.id).toBe(`${e.source}->${e.target}`);
      expect(e.source).toBe(child.parentId);
      expect(e.type).toBe('smoothstep');
      expect(e.data).toEqual({ share: child.opponentMove!.share });
      expect(e.style?.strokeWidth).toBe(1 + 5 * child.opponentMove!.share);
    }
  });

  it('x = depth * (NODE_WIDTH + RANK_GAP); every visible child x > its parent x', () => {
    const { nodes } = lay();
    const m = byId(nodes);
    for (const n of nodes) {
      expect(n.position.x, n.id).toBe(BAND.nodes[n.id].depth * (NODE_WIDTH + RANK_GAP));
      for (const c of BAND.nodes[n.id].children) {
        if (m.has(c)) expect(m.get(c)!.position.x).toBeGreaterThan(n.position.x);
      }
    }
  });

  it('visible siblings have strictly increasing y in `children` order', () => {
    const m = byId(lay().nodes);
    for (const id of vis()) {
      const ys = BAND.nodes[id].children.filter((c) => m.has(c)).map((c) => m.get(c)!.position.y);
      for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThan(ys[i - 1]);
    }
  });

  it('visible leaves (incl. collapsed internal nodes) take consecutive slots; parents sit at the midpoint', () => {
    const { nodes } = lay();
    const m = byId(nodes);
    const shown = (id: string) => BAND.nodes[id].children.filter((c) => m.has(c));
    const slotted = nodes.filter((n) => shown(n.id).length === 0).map((n) => n.id);
    slotted.forEach((id, k) => expect(m.get(id)!.position.y, id).toBe(k * (NODE_HEIGHT + SLOT_GAP)));
    for (const n of nodes) {
      const kids = shown(n.id);
      if (kids.length === 0) continue;
      const first = m.get(kids[0])!.position.y;
      const last = m.get(kids[kids.length - 1])!.position.y;
      expect(n.position.y, n.id).toBe((first + last) / 2);
    }
  });

  it('no two NODE_WIDTH × NODE_HEIGHT rectangles overlap', () => {
    const { nodes } = lay();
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

  it('data is { treeNode, expanded }, expanded true iff the node has children and they are visible', () => {
    for (const n of lay().nodes) {
      const tn = BAND.nodes[n.id];
      expect(n.type).toBe('position');
      expect(n.sourcePosition).toBe(Position.Right);
      expect(n.targetPosition).toBe(Position.Left);
      expect(n.data).toEqual({ treeNode: tn, expanded: tn.children.length > 0 && expanded.has(n.id) });
      expect(n.data.treeNode).toStrictEqual(tn);
    }
  });

  it('width/height are NODE_WIDTH/NODE_HEIGHT on every node', () => {
    for (const n of lay().nodes) {
      expect(n.width).toBe(NODE_WIDTH);
      expect(n.height).toBe(NODE_HEIGHT);
    }
  });
});

describe('expandPath', () => {
  it('adds exactly the ancestor chain of nodeId, from its parent up to root — never nodeId itself', () => {
    expect(expandPath(BAND, new Set(), A1a)).toEqual(new Set([A1, A, 'root']));
    expect(expandPath(BAND, new Set(), A2a)).toEqual(new Set([A2, A, 'root']));
    expect(expandPath(BAND, new Set(), B3)).toEqual(new Set([B, 'root']));
    expect(expandPath(BAND, new Set(), C)).toEqual(new Set(['root']));
    expect(expandPath(BAND, new Set(), A)).toEqual(new Set(['root']));
    // An internal node is not added either.
    expect(expandPath(BAND, new Set(), A1)).toEqual(new Set([A, 'root']));
  });

  it('keeps every id already in expanded (union), including unrelated and childless ids', () => {
    expect(expandPath(BAND, new Set([B, C]), A1b)).toEqual(new Set([B, C, A1, A, 'root']));
    expect(expandPath(BAND, new Set([A, 'root']), A1a)).toEqual(new Set([A1, A, 'root']));
  });

  it('returns a new Set and never mutates its input', () => {
    const input = new Set([B]);
    const out = expandPath(BAND, input, A1a);
    expect(out).toBeInstanceOf(Set);
    expect(out).not.toBe(input);
    expect([...input]).toEqual([B]);
    out.add(C);
    expect(input.has(C)).toBe(false);

    // Even when nothing new is added, the result is a fresh Set.
    const already = new Set([A1, A, 'root']);
    const same = expandPath(BAND, already, A1a);
    expect(same).toEqual(already);
    expect(same).not.toBe(already);
    expect([...already]).toEqual([A1, A, 'root']);
  });

  it("'root' returns an equal-but-new Set (a copy of expanded)", () => {
    const input = new Set([A, B]);
    const out = expandPath(BAND, input, 'root');
    expect(out).toBeInstanceOf(Set);
    expect(out).toEqual(input);
    expect(out).not.toBe(input);
    out.add(C);
    expect(input.has(C)).toBe(false);
    expect([...input]).toEqual([A, B]);

    const empty = new Set<string>();
    const emptyOut = expandPath(BAND, empty, 'root');
    expect(emptyOut).toEqual(new Set());
    expect(emptyOut).not.toBe(empty);
  });

  it('throws an Error on an unknown nodeId', () => {
    // Guard: a missing export would also "throw" (TypeError: not a function) and pass vacuously.
    expect(typeof expandPath).toBe('function');
    expect(() => expandPath(BAND, new Set(), A1a)).not.toThrow();
    expect(() => expandPath(BAND, new Set(), 'nope')).toThrow(Error);
    expect(() => expandPath(BAND, new Set(['root']), `${A}.a7a6`)).toThrow(Error);
    expect(() => expandPath(BAND, new Set(), '')).toThrow(Error);
    expect(() => expandPath(BAND, new Set(), 'constructor')).toThrow(Error);
  });

  it('the target becomes visible (but not expanded): layoutBand(band, expandPath(band, ∅, id)) renders id', () => {
    for (const id of DFS_ORDER) {
      const { nodes } = layoutBand(BAND, expandPath(BAND, new Set(), id));
      const n = nodes.find((x) => x.id === id);
      expect(n, id).toBeDefined();
      expect(n!.data.expanded, id).toBe(false);
    }
  });
});

describe('expandAll', () => {
  it('returns exactly the ids with ≥ 1 child', () => {
    const all = expandAll(BAND);
    expect(all).toBeInstanceOf(Set);
    expect(all).toEqual(new Set(WITH_CHILDREN));
    expect(all).toEqual(new Set(Object.values(BAND.nodes).filter((n) => n.children.length > 0).map((n) => n.id)));
  });

  it('root-only band → empty Set; single-child chain → every non-leaf', () => {
    expect(expandAll(buildBand([], []))).toEqual(new Set());
    const chain = buildBand(
      ['g8f6.d2d3'],
      [
        { id: 'g8f6.d2d3', share: 0.3, games: 3000, children: ['g8f6.d2d3.f8e7.e1g1'] },
        { id: 'g8f6.d2d3.f8e7.e1g1', share: 0.2, games: 600, children: [] },
      ],
    );
    expect(expandAll(chain)).toEqual(new Set(['root', 'g8f6.d2d3']));
  });

  it('returns a new Set on every call', () => {
    const a = expandAll(BAND);
    const b = expandAll(BAND);
    expect(a).not.toBe(b);
    a.delete('root');
    expect(b.has('root')).toBe(true);
    expect(expandAll(BAND).has('root')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Top-to-bottom direction (design-v2 spec §4.2): layoutBand(band, expanded?, direction?)
//
// TB is the same tidy tree with the axes swapped: y = depth * (TB_NODE_HEIGHT + 56); visible leaves
// (incl. collapsed internal nodes) take consecutive x slots in DFS order with a 12px gap (pitch
// TB_NODE_WIDTH + 12); each parent is centred over its first and last visible child (±1 allowed for
// rounding). Handles: source Bottom, target Top. Visibility follows `expanded` exactly as LR does.
// The direction defaults to 'LR', so everything above is unchanged.
//
// Everything is computed inside `it` blocks so missing TB exports fail only these tests.
// ---------------------------------------------------------------------------

/** Literal TB pitches (deliberately not derived from the exports, so a wrong constant can't self-agree). */
const TB_RANK_PITCH = 124 + 56; // 180
const TB_SLOT_PITCH = 96 + 12; // 108

// Leaves in DFS order: A1a k0, A1b k1, A2a k2, B1 k3, B2 k4, B3 k5, C k6 → x = k * 108.
// A1 = (0+108)/2 = 54; A2 = 216 (single child); A = (54+216)/2 = 135;
// B = (324+540)/2 = 432; root = (135+648)/2 = 391.5 (±1 allowed).
const EXPECTED_TB_POS: Record<string, { x: number; y: number }> = {
  root: { x: 391.5, y: 0 },
  [A]: { x: 135, y: 180 },
  [A1]: { x: 54, y: 360 },
  [A1a]: { x: 0, y: 540 },
  [A1b]: { x: 108, y: 540 },
  [A2]: { x: 216, y: 360 },
  [A2a]: { x: 216, y: 540 },
  [B]: { x: 432, y: 180 },
  [B1]: { x: 324, y: 360 },
  [B2]: { x: 432, y: 360 },
  [B3]: { x: 540, y: 360 },
  [C]: { x: 648, y: 180 },
};

/** |got − want| ≤ 1 (parents may be rounded); NaN/undefined fails. */
function expectNear(got: number, want: number, what: string): void {
  expect(Math.abs(got - want), `${what}: got ${got}, want ${want} ±1`).toBeLessThanOrEqual(1);
}

/** Exact y, x within ±1, same id set. */
function expectTbPositions(nodes: FlowNode[], want: Record<string, { x: number; y: number }>): void {
  expect(nodes.map((n) => n.id).sort()).toEqual(Object.keys(want).sort());
  for (const n of nodes) {
    expect(n.position.y, `${n.id} y`).toBe(want[n.id].y);
    expectNear(n.position.x, want[n.id].x, `${n.id} x`);
  }
}

/**
 * layoutBand(…, 'TB'), guarded: first checks every node has the TB handles (Bottom/Top), so a
 * guarantee that LR output happens to satisfy (e.g. no overlap, edge count) can't pass vacuously.
 */
function layTB(band: BandTree, expanded?: ReadonlySet<string>) {
  const out = layoutBand(band, expanded, 'TB');
  for (const n of out.nodes) {
    expect(n.sourcePosition, `${n.id} sourcePosition`).toBe(Position.Bottom);
    expect(n.targetPosition, `${n.id} targetPosition`).toBe(Position.Top);
  }
  return out;
}

function expectNoTbOverlap(nodes: FlowNode[]): void {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i].position;
      const b = nodes[j].position;
      const overlap =
        a.x < b.x + TB_NODE_WIDTH &&
        b.x < a.x + TB_NODE_WIDTH &&
        a.y < b.y + TB_NODE_HEIGHT &&
        b.y < a.y + TB_NODE_HEIGHT;
      expect(overlap, `${nodes[i].id} overlaps ${nodes[j].id}`).toBe(false);
    }
  }
}

describe('layoutBand TB: constants and default direction', () => {
  it('TB_NODE_WIDTH 96, TB_NODE_HEIGHT 124', () => {
    expect(TB_NODE_WIDTH).toBe(96);
    expect(TB_NODE_HEIGHT).toBe(124);
  });

  it("direction omitted === explicit 'LR': identical output, LR positions and Right/Left handles unchanged", () => {
    const cases: (ReadonlySet<string> | undefined)[] = [
      undefined,
      expandAll(BAND),
      new Set(),
      new Set(['root']),
      new Set(['root', B]),
      new Set(['root', A, A1]),
    ];
    for (const expanded of cases) {
      expect(layoutBand(BAND, expanded, 'LR')).toEqual(layoutBand(BAND, expanded));
    }
    const def = layoutBand(BAND);
    expect(positions(def.nodes)).toEqual(EXPECTED_POS);
    for (const n of def.nodes) {
      expect(n.sourcePosition).toBe(Position.Right);
      expect(n.targetPosition).toBe(Position.Left);
      expect(n.width).toBe(NODE_WIDTH);
      expect(n.height).toBe(NODE_HEIGHT);
    }
  });
});

describe("layoutBand(band, undefined, 'TB'): full band", () => {
  it('source Bottom / target Top on every node', () => {
    for (const n of layoutBand(BAND, undefined, 'TB').nodes) {
      expect(n.sourcePosition, n.id).toBe(Position.Bottom);
      expect(n.targetPosition, n.id).toBe(Position.Top);
    }
  });

  it('exact positions: y = depth * 180, leaves at x = k * 108, parents centred (x ±1)', () => {
    expectTbPositions(layoutBand(BAND, undefined, 'TB').nodes, EXPECTED_TB_POS);
  });

  it("one flow node per tree node in DFS order, root first; type 'position', data { treeNode, expanded }", () => {
    const { nodes } = layTB(BAND);
    expect(nodes.map((n) => n.id)).toEqual(DFS_ORDER);
    for (const n of nodes) {
      const tn = BAND.nodes[n.id];
      expect(n.type).toBe('position');
      expect(n.data).toEqual({ treeNode: tn, expanded: tn.children.length > 0 });
      expect(n.data.treeNode).toStrictEqual(tn);
    }
  });

  it('expanded omitted equals expandAll(band) (TB): ids, positions, data and edges', () => {
    expect(layTB(BAND, expandAll(BAND))).toEqual(layTB(BAND));
  });

  it('y = depth * (TB_NODE_HEIGHT + 56)', () => {
    for (const n of layTB(BAND).nodes) {
      expect(n.position.y, n.id).toBe(BAND.nodes[n.id].depth * TB_RANK_PITCH);
      expect(n.position.y, n.id).toBe(BAND.nodes[n.id].depth * (TB_NODE_HEIGHT + 56));
    }
  });

  it('leaves take consecutive x slots k = 0,1,2… in DFS order: x = k * (TB_NODE_WIDTH + 12)', () => {
    const m = byId(layTB(BAND).nodes);
    LEAVES_DFS.forEach((id, k) => {
      expect(m.get(id)?.position.x, id).toBe(k * TB_SLOT_PITCH);
      expect(m.get(id)?.position.x, id).toBe(k * (TB_NODE_WIDTH + 12));
    });
  });

  it('each parent x is centred over its first and last child (±1); single child → same x', () => {
    const m = byId(layTB(BAND).nodes);
    for (const tn of Object.values(BAND.nodes)) {
      if (tn.children.length === 0) continue;
      const first = m.get(tn.children[0])!.position.x;
      const last = m.get(tn.children[tn.children.length - 1])!.position.x;
      expectNear(m.get(tn.id)!.position.x, (first + last) / 2, `${tn.id} centred`);
    }
    expectNear(m.get(A2)!.position.x, m.get(A2a)!.position.x, 'A2 over its single child');
  });

  it('every child y is greater than its parent y', () => {
    const m = byId(layTB(BAND).nodes);
    for (const tn of Object.values(BAND.nodes)) {
      for (const c of tn.children) {
        expect(m.get(c)!.position.y, `${c} below ${tn.id}`).toBeGreaterThan(m.get(tn.id)!.position.y);
      }
    }
  });

  it('siblings have strictly increasing x in `children` order', () => {
    const m = byId(layTB(BAND).nodes);
    for (const tn of Object.values(BAND.nodes)) {
      const xs = tn.children.map((c) => m.get(c)!.position.x);
      for (let i = 1; i < xs.length; i++) expect(xs[i], `${tn.children[i]}`).toBeGreaterThan(xs[i - 1]);
    }
  });

  it('no two TB_NODE_WIDTH × TB_NODE_HEIGHT rectangles overlap', () => {
    expectNoTbOverlap(layTB(BAND).nodes);
  });

  it('width/height are TB_NODE_WIDTH/TB_NODE_HEIGHT on every node', () => {
    for (const n of layTB(BAND).nodes) {
      expect(n.width, n.id).toBe(96);
      expect(n.height, n.id).toBe(124);
    }
  });

  it('edges.length === nodes.length - 1, exactly one per parent→child', () => {
    const { nodes, edges } = layTB(BAND);
    expect(edges).toHaveLength(nodes.length - 1);
    expect(edges).toHaveLength(11);
    const want = Object.values(BAND.nodes)
      .filter((n) => n.parentId !== null)
      .map((n) => `${n.parentId}->${n.id}`)
      .sort();
    expect(edges.map((e) => `${e.source}->${e.target}`).sort()).toEqual(want);
  });
});

describe("layoutBand(band, expanded, 'TB'): exact partial and degenerate cases", () => {
  it("Set(['root']) → root centred over A, B, C in slots 0…2", () => {
    const { nodes, edges } = layTB(BAND, new Set(['root']));
    expect(nodes.map((n) => n.id)).toEqual(['root', A, B, C]);
    expectTbPositions(nodes, {
      root: { x: 108, y: 0 },
      [A]: { x: 0, y: 180 },
      [B]: { x: 108, y: 180 },
      [C]: { x: 216, y: 180 },
    });
    expect(edges).toHaveLength(3);
    expect(expandedFlags(nodes)).toEqual({ root: true, [A]: false, [B]: false, [C]: false });
  });

  it('{root, B} (A collapsed takes one slot): exact positions', () => {
    const { nodes } = layTB(BAND, new Set(['root', B]));
    expect(nodes.map((n) => n.id)).toEqual(['root', A, B, B1, B2, B3, C]);
    // Slots: A k0, B1 k1, B2 k2, B3 k3, C k4. B = (108+324)/2 = 216; root = (0+432)/2 = 216.
    expectTbPositions(nodes, {
      root: { x: 216, y: 0 },
      [A]: { x: 0, y: 180 },
      [B]: { x: 216, y: 180 },
      [B1]: { x: 108, y: 360 },
      [B2]: { x: 216, y: 360 },
      [B3]: { x: 324, y: 360 },
      [C]: { x: 432, y: 180 },
    });
  });

  it('{root, A, A1}: exact positions', () => {
    const { nodes } = layTB(BAND, new Set(['root', A, A1]));
    expect(nodes.map((n) => n.id)).toEqual(['root', A, A1, A1a, A1b, A2, B, C]);
    // Slots: A1a k0, A1b k1, A2 k2, B k3, C k4. A1 = 54; A = (54+216)/2 = 135; root = (135+432)/2 = 283.5.
    expectTbPositions(nodes, {
      root: { x: 283.5, y: 0 },
      [A]: { x: 135, y: 180 },
      [A1]: { x: 54, y: 360 },
      [A1a]: { x: 0, y: 540 },
      [A1b]: { x: 108, y: 540 },
      [A2]: { x: 216, y: 360 },
      [B]: { x: 324, y: 180 },
      [C]: { x: 432, y: 180 },
    });
  });

  it('empty set → only the root at (0,0), data.expanded false, no edges', () => {
    const { nodes, edges } = layTB(BAND, new Set());
    expect(nodes.map((n) => n.id)).toEqual(['root']);
    expect(nodes[0].position).toEqual({ x: 0, y: 0 });
    expect(nodes[0].data.expanded).toBe(false);
    expect(edges).toEqual([]);
  });

  it('root-only band → one node at (0,0), no edges', () => {
    const { nodes, edges } = layTB(buildBand([], []));
    expect(nodes.map((n) => n.id)).toEqual(['root']);
    expect(nodes[0].position).toEqual({ x: 0, y: 0 });
    expect(edges).toEqual([]);
  });

  it('single-child chain: every node at x 0, y stepping by TB_NODE_HEIGHT + 56', () => {
    const band = buildBand(
      ['g8f6.d2d3'],
      [
        { id: 'g8f6.d2d3', share: 0.3, games: 3000, children: ['g8f6.d2d3.f8e7.e1g1'] },
        { id: 'g8f6.d2d3.f8e7.e1g1', share: 0.2, games: 600, children: [] },
      ],
    );
    const { nodes, edges } = layTB(band);
    expect(nodes.map((n) => [n.id, n.position.x, n.position.y])).toEqual([
      ['root', 0, 0],
      ['g8f6.d2d3', 0, 180],
      ['g8f6.d2d3.f8e7.e1g1', 0, 360],
    ]);
    expect(edges).toHaveLength(2);
  });

  it('does not mutate the expanded set it is given', () => {
    const expanded = new Set(['root', A, A1b]);
    layTB(BAND, expanded);
    expect([...expanded]).toEqual(['root', A, A1b]);
  });
});

describe.each(PARTIALS)("layoutBand TB guarantees on partial expansion %s", (_name, ids) => {
  const expanded: ReadonlySet<string> = new Set(ids);
  const vis = (): string[] => visibleDfs(BAND, expanded);
  const lay = () => layTB(BAND, expanded);

  it('one flow node per visible tree node, returned in DFS order (root first)', () => {
    const { nodes } = lay();
    expect(nodes.map((n) => n.id)).toEqual(vis());
    expect(nodes[0].id).toBe('root');
  });

  it('edges.length === nodes.length - 1, one per visible parent→child, connecting only visible nodes', () => {
    const { nodes, edges } = lay();
    expect(edges).toHaveLength(nodes.length - 1);
    const want = vis()
      .filter((id) => id !== 'root')
      .map((id) => `${BAND.nodes[id].parentId}->${id}`)
      .sort();
    expect(edges.map((e) => `${e.source}->${e.target}`).sort()).toEqual(want);
  });

  it('y = depth * (TB_NODE_HEIGHT + 56); every visible child y > its parent y', () => {
    const { nodes } = lay();
    const m = byId(nodes);
    for (const n of nodes) {
      expect(n.position.y, n.id).toBe(BAND.nodes[n.id].depth * TB_RANK_PITCH);
      for (const c of BAND.nodes[n.id].children) {
        if (m.has(c)) expect(m.get(c)!.position.y, c).toBeGreaterThan(n.position.y);
      }
    }
  });

  it('visible siblings have strictly increasing x in `children` order', () => {
    const m = byId(lay().nodes);
    for (const id of vis()) {
      const xs = BAND.nodes[id].children.filter((c) => m.has(c)).map((c) => m.get(c)!.position.x);
      for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
    }
  });

  it('visible leaves (incl. collapsed internal nodes) take consecutive x slots; parents centred (±1)', () => {
    const { nodes } = lay();
    const m = byId(nodes);
    const shown = (id: string) => BAND.nodes[id].children.filter((c) => m.has(c));
    const slotted = nodes.filter((n) => shown(n.id).length === 0).map((n) => n.id);
    slotted.forEach((id, k) => expect(m.get(id)!.position.x, id).toBe(k * TB_SLOT_PITCH));
    for (const n of nodes) {
      const kids = shown(n.id);
      if (kids.length === 0) continue;
      const first = m.get(kids[0])!.position.x;
      const last = m.get(kids[kids.length - 1])!.position.x;
      expectNear(n.position.x, (first + last) / 2, `${n.id} centred`);
    }
  });

  it('no two TB_NODE_WIDTH × TB_NODE_HEIGHT rectangles overlap', () => {
    expectNoTbOverlap(lay().nodes);
  });

  it("type 'position', data { treeNode, expanded } as in LR, width/height TB_NODE_WIDTH/TB_NODE_HEIGHT", () => {
    for (const n of lay().nodes) {
      const tn = BAND.nodes[n.id];
      expect(n.type).toBe('position');
      expect(n.data).toEqual({ treeNode: tn, expanded: tn.children.length > 0 && expanded.has(n.id) });
      expect(n.width, n.id).toBe(96);
      expect(n.height, n.id).toBe(124);
    }
  });

  it('TB keeps the same visible set, data and edges as LR for the same expanded set', () => {
    const tb = lay();
    const lr = layoutBand(BAND, expanded);
    expect(tb.nodes.map((n) => [n.id, n.data])).toEqual(lr.nodes.map((n) => [n.id, n.data]));
    expect(tb.edges.map((e) => `${e.source}->${e.target}`)).toEqual(lr.edges.map((e) => `${e.source}->${e.target}`));
  });
});
