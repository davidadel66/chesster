/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { openingStats } from '../tree/stats';
import type { Branch, OpeningsStatsFile } from '../tree/stats';
import { NARROW_TREE, TRUNK_LINE, WIDE_TREE, layoutLandingTree } from './treeLayout';
import type { LandingTreeLayout, LandingTreeNode, TreeGeometry } from './treeLayout';

// The landing §01 diagram (design-v2 §8.7, inventory §2.2; ui-ux ticket 06): the trunk's end on a root board, one
// card per reply (a mini board with its labels, no box) and the replies after each answer as text labels on the
// curves. Contract asserted here:
//
//   layoutLandingTree(branches: Branch[], geometry = WIDE_TREE): LandingTreeLayout
//   LandingTreeLayout = { width, height, trunk: { x, y }, nodes: LandingTreeNode[], edges: LandingTreeEdge[] }
//   LandingTreeNode   = { id, kind: 'root' | 'card' | 'reply', branchIndex: number | null,
//                         childIndex: number | null, x, y, w, h, hot }   // top-left box, canvas px
//   LandingTreeEdge   = { from, to, path, hot, strokeWidth }             // node ids; SVG `d` in canvas px
//
// The box is tight (ui-ux 06: the tree centres in its band): its width and height are the extent of the nodes and
// the trunk's line, so nothing leaves an empty band below or beside the drawing.
//
// The worked example below (children 2, 3, 2, 5, as the Italian's one tree has today) gives every number by hand:
//   WIDE: root board 220 at x 0; cards 200×76 (a 76 board, 12 gap, 112 of labels) at x 308, tops 0/100/200/300
//   (cy 38/138/238/338); the root centred on the cards' middles, (38 + 338) / 2 = 188, so top 78; the trunk's line
//   24 above the root (y 54); replies at x 548, 104×20 (an 8px lead, then the text), 26 apart around cy; the last
//   reply's bottom 338 + 52 + 10 = 400 is the height; the replies' right edge 548 + 104 = 652 is the width.
//   NARROW: root board 72; cards 152×56 at x 104, 80 apart; replies at x 280, 94×16, 20 apart; the trunk's line on
//   top (y 0), so everything else sits 24 lower: cards at 24/104/184/264, cy 52/132/212/292, root top 136, the
//   last reply's bottom 292 + 40 + 8 = 340, width 280 + 94 = 374.

const EPS = 1e-6;
const STROKE = { rootCard: 1.5, rootCardHot: 2.5, cardReply: 1.2 };

const STATS = JSON.parse(
  readFileSync(new URL('../data/openings.stats.json', import.meta.url), 'utf8'),
) as OpeningsStatsFile;

function italianBranches(): Branch[] {
  const s = openingStats(STATS, 'italian');
  if (!s) throw new Error('italian missing from openings.stats.json');
  return s.branches;
}

/** What the landing §01 renders (§4.5): the Italian's one tree. */
const LANDING = italianBranches();

/** Branches with these numbers of follow-up replies (shares made up; only the counts shape the layout). */
function branchesWith(counts: number[]): Branch[] {
  return counts.map((n, i) => ({
    san: `m${i}`,
    share: 0.4 - i * 0.05,
    reply: `r${i}`,
    children: Array.from({ length: n }, (_, j) => ({ san: `c${i}${j}`, share: 0.5 - j * 0.1 })),
  }));
}

const EXAMPLE = branchesWith([2, 3, 2, 5]);

const childCount = (branches: Branch[]): number => branches.reduce((s, b) => s + b.children.length, 0);
const ofKind = (l: LandingTreeLayout, kind: LandingTreeNode['kind']): LandingTreeNode[] => l.nodes.filter((n) => n.kind === kind);
const right = (n: LandingTreeNode): number => n.x + n.w;
const bottom = (n: LandingTreeNode): number => n.y + n.h;
const midY = (n: LandingTreeNode): number => n.y + n.h / 2;
const tag = (n: LandingTreeNode): string => `${n.kind} ${n.id} (branch ${n.branchIndex}, child ${n.childIndex})`;
const box = (n: LandingTreeNode) => ({ x: n.x, y: n.y, w: n.w, h: n.h });

function cardOf(l: LandingTreeLayout, i: number): LandingTreeNode {
  const c = ofKind(l, 'card').filter((n) => n.branchIndex === i);
  expect(c, `exactly one card for branch ${i}`).toHaveLength(1);
  return c[0];
}

function repliesOf(l: LandingTreeLayout, i: number): LandingTreeNode[] {
  return ofKind(l, 'reply')
    .filter((n) => n.branchIndex === i)
    .sort((a, b) => (a.childIndex ?? -1) - (b.childIndex ?? -1));
}

function rootOf(l: LandingTreeLayout): LandingTreeNode {
  const r = ofKind(l, 'root');
  expect(r, 'exactly one root').toHaveLength(1);
  return r[0];
}

/** Pairs of boxes whose interiors intersect (touching edges are fine). */
function overlaps(nodes: LandingTreeNode[]): string[] {
  const out: string[] = [];
  for (let a = 0; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      const p = nodes[a];
      const q = nodes[b];
      const hit = p.x < right(q) - EPS && q.x < right(p) - EPS && p.y < bottom(q) - EPS && q.y < bottom(p) - EPS;
      if (hit) out.push(`${tag(p)} ∩ ${tag(q)}`);
    }
  }
  return out;
}

type Pt = { x: number; y: number };
type ParsedPath = { start: Pt; end: Pt; c1?: Pt; c2?: Pt; cmd: 'L' | 'C' };

/** Parses `M x y L x y` or `M x y C x1 y1 x2 y2 x y` (commas or spaces); throws on anything else. */
function parsePath(d: string): ParsedPath {
  const tokens = d.match(/[MLC]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  const nums = (from: number, count: number): number[] => {
    const xs = tokens.slice(from, from + count).map(Number);
    if (xs.length !== count || xs.some(Number.isNaN)) throw new Error(`bad path "${d}"`);
    return xs;
  };
  if (tokens[0]?.toUpperCase() !== 'M') throw new Error(`path "${d}" must start with an absolute M`);
  const [sx, sy] = nums(1, 2);
  const cmd = tokens[3];
  if (cmd === 'L' && tokens.length === 6) {
    const [ex, ey] = nums(4, 2);
    return { cmd: 'L', start: { x: sx, y: sy }, end: { x: ex, y: ey } };
  }
  if (cmd === 'C' && tokens.length === 10) {
    const [x1, y1, x2, y2, ex, ey] = nums(4, 6);
    return { cmd: 'C', start: { x: sx, y: sy }, c1: { x: x1, y: y1 }, c2: { x: x2, y: y2 }, end: { x: ex, y: ey } };
  }
  throw new Error(`path "${d}" is not a single absolute L or C segment`);
}

/**
 * Structural guarantees that hold for any input and either geometry: one node per root / branch / child, unique
 * ids, every box inside the canvas, a tight canvas (something touches each of its four edges), no overlaps, the
 * trunk's line clear of every node, levels left to right, vertical order = branches order (and children order
 * within a card), reply groups apart, one edge per non-root node from its parent's right-middle to its own
 * left-middle as a horizontal-tangent curve.
 */
function expectStructure(l: LandingTreeLayout, branches: Branch[], label: string): void {
  const kids = childCount(branches);

  // Counts: 1 + Σ level 1 + Σ level 2.
  expect(l.nodes, `${label}: node count = 1 + ${branches.length} + ${kids}`).toHaveLength(1 + branches.length + kids);
  expect(ofKind(l, 'root'), `${label}: roots`).toHaveLength(1);
  expect(ofKind(l, 'card'), `${label}: cards`).toHaveLength(branches.length);
  expect(ofKind(l, 'reply'), `${label}: replies`).toHaveLength(kids);
  expect(new Set(l.nodes.map((n) => n.id)).size, `${label}: node ids are unique`).toBe(l.nodes.length);

  // Indices: root (null, null); card i (i, null); reply (i, j) for every child j of branch i.
  const root = rootOf(l);
  expect([root.branchIndex, root.childIndex], `${label}: root indices`).toEqual([null, null]);
  for (const [i, b] of branches.entries()) {
    expect(cardOf(l, i).childIndex, `${label}: card ${i} childIndex`).toBeNull();
    expect(repliesOf(l, i).map((p) => p.childIndex), `${label}: replies of branch ${i}`).toEqual(b.children.map((_, j) => j));
  }

  // Inside the canvas, positive size.
  for (const n of l.nodes) {
    expect(n.w, `${label}: ${tag(n)} width`).toBeGreaterThan(0);
    expect(n.h, `${label}: ${tag(n)} height`).toBeGreaterThan(0);
    expect(n.x, `${label}: ${tag(n)} left`).toBeGreaterThanOrEqual(-EPS);
    expect(n.y, `${label}: ${tag(n)} top`).toBeGreaterThanOrEqual(-EPS);
    expect(right(n), `${label}: ${tag(n)} right`).toBeLessThanOrEqual(l.width + EPS);
    expect(bottom(n), `${label}: ${tag(n)} bottom`).toBeLessThanOrEqual(l.height + EPS);
  }
  expect(l.trunk.x, `${label}: trunk line left`).toBeGreaterThanOrEqual(-EPS);
  expect(l.trunk.y, `${label}: trunk line top`).toBeGreaterThanOrEqual(-EPS);

  // Tight: the canvas is the drawing's extent, with no empty band on any side.
  const tops = [...l.nodes.map((n) => n.y), l.trunk.y];
  expect(Math.min(...tops), `${label}: something touches the top`).toBeCloseTo(0, 6);
  expect(Math.min(...l.nodes.map((n) => n.x)), `${label}: something touches the left`).toBeCloseTo(0, 6);
  expect(Math.max(...l.nodes.map(bottom)), `${label}: the lowest node is the bottom (no empty band below)`).toBeCloseTo(l.height, 6);
  expect(Math.max(...l.nodes.map(right)), `${label}: the rightmost node is the right edge`).toBeCloseTo(l.width, 6);

  // No overlaps; the trunk's line (TRUNK_LINE tall, as wide as the root's column at least) is clear of the nodes
  // below and beside it.
  expect(overlaps(l.nodes), `${label}: overlapping boxes`).toEqual([]);
  for (const n of l.nodes) {
    if (n.kind === 'root') continue;
    const besideTrunk = n.x < root.x + Math.max(root.w, 160) && n.y < l.trunk.y + TRUNK_LINE - EPS && bottom(n) > l.trunk.y + EPS;
    expect(besideTrunk, `${label}: ${tag(n)} is clear of the trunk's line`).toBe(false);
  }
  expect(root.y, `${label}: the root is below the trunk's line`).toBeGreaterThanOrEqual(l.trunk.y + TRUNK_LINE - EPS);

  // Levels run left to right: root | cards | replies.
  const cards = ofKind(l, 'card');
  const replies = ofKind(l, 'reply');
  if (cards.length > 0) {
    expect(right(root), `${label}: root is left of every card`).toBeLessThan(Math.min(...cards.map((c) => c.x)));
  }
  if (replies.length > 0) {
    expect(Math.max(...cards.map(right)), `${label}: every card is left of every reply`).toBeLessThan(Math.min(...replies.map((p) => p.x)));
  }

  // The root is centred on the cards: its middle is level with the middle of the first and last cards' middles.
  if (cards.length > 0) {
    const first = midY(cardOf(l, 0));
    const last = midY(cardOf(l, branches.length - 1));
    expect(midY(root), `${label}: root centred on the cards`).toBeCloseTo((first + last) / 2, 6);
  }

  // Vertical order: cards in branches order; replies in children order; reply groups in branches order, apart.
  for (let i = 1; i < branches.length; i++) {
    expect(cardOf(l, i).y, `${label}: card ${i} is below card ${i - 1}`).toBeGreaterThan(cardOf(l, i - 1).y);
  }
  let prevGroupBottom = -Infinity;
  for (const [i] of branches.entries()) {
    const group = repliesOf(l, i);
    for (let j = 1; j < group.length; j++) {
      expect(group[j].y, `${label}: reply ${i}.${j} is below reply ${i}.${j - 1}`).toBeGreaterThan(group[j - 1].y);
    }
    if (group.length === 0) continue;
    expect(group[0].y, `${label}: branch ${i}'s replies are below the previous branch's replies`).toBeGreaterThan(prevGroupBottom);
    prevGroupBottom = bottom(group[group.length - 1]);
  }

  // Edges: one per non-root node, parent → child, right-middle → left-middle.
  const byId = new Map(l.nodes.map((n) => [n.id, n]));
  expect(l.edges, `${label}: one edge per non-root node`).toHaveLength(l.nodes.length - 1);
  const targets = l.edges.map((e) => e.to).sort();
  expect(targets, `${label}: every non-root node is the target of exactly one edge`).toEqual(
    l.nodes.filter((n) => n.kind !== 'root').map((n) => n.id).sort(),
  );
  for (const e of l.edges) {
    const from = byId.get(e.from);
    const to = byId.get(e.to);
    expect(from, `${label}: edge ${e.from} → ${e.to} source exists`).toBeDefined();
    expect(to, `${label}: edge ${e.from} → ${e.to} target exists`).toBeDefined();
    const parent = to!.kind === 'card' ? root : cardOf(l, to!.branchIndex ?? -1);
    expect(e.from, `${label}: ${tag(to!)} hangs from ${tag(parent)}`).toBe(parent.id);

    const p = parsePath(e.path);
    const at = `${label}: edge ${e.from} → ${e.to} "${e.path}"`;
    expect(p.start.x, `${at} starts at the parent's right edge`).toBeCloseTo(right(from!), 6);
    expect(p.start.y, `${at} starts at the parent's middle`).toBeCloseTo(midY(from!), 6);
    expect(p.end.x, `${at} ends at the child's left edge`).toBeCloseTo(to!.x, 6);
    expect(p.end.y, `${at} ends at the child's middle`).toBeCloseTo(midY(to!), 6);
    if (p.cmd === 'C') {
      // Both control points sit at the horizontal midpoint, level with their ends.
      const mid = (p.start.x + p.end.x) / 2;
      expect(p.c1!.x, `${at} first control x`).toBeCloseTo(mid, 6);
      expect(p.c1!.y, `${at} first control y`).toBeCloseTo(p.start.y, 6);
      expect(p.c2!.x, `${at} second control x`).toBeCloseTo(mid, 6);
      expect(p.c2!.y, `${at} second control y`).toBeCloseTo(p.end.y, 6);
    } else {
      expect(p.start.y, `${at} a straight L only where the ends are level`).toBeCloseTo(p.end.y, 6);
    }
  }
}

const GEOMETRIES: [string, TreeGeometry][] = [
  ['wide', WIDE_TREE],
  ['narrow', NARROW_TREE],
];

describe("layoutLandingTree: the landing §01 diagram (the Italian's one tree)", () => {
  it("data: the landing input is the Italian's one tree with 4 branches, each with ≤ 5 children", () => {
    expect(LANDING.length).toBe(4);
    for (const b of LANDING) expect(b.children.length).toBeLessThanOrEqual(5);
    expect(childCount(LANDING)).toBeGreaterThan(0);
  });

  for (const [name, g] of GEOMETRIES) {
    it(`${name}: counts, ids, a tight canvas, no overlap, levels, order, the root centred, edge endpoints`, () => {
      expectStructure(layoutLandingTree(LANDING, g), LANDING, `italian ${name}`);
      expectStructure(layoutLandingTree(EXAMPLE, g), EXAMPLE, `example ${name}`);
    });
  }

  it('the geometry defaults to WIDE_TREE', () => {
    expect(layoutLandingTree(EXAMPLE)).toEqual(layoutLandingTree(EXAMPLE, WIDE_TREE));
  });
});

describe('layoutLandingTree: the worked example (2, 3, 2, 5 replies), wide', () => {
  const l = layoutLandingTree(EXAMPLE, WIDE_TREE);

  it('the canvas is 652 × 400: the replies’ right edge and the last reply’s bottom', () => {
    expect([l.width, l.height]).toEqual([652, 400]);
  });

  it('root board 220 at (0, 78), centred on the cards; the trunk’s line 24 above it at (0, 54)', () => {
    expect(box(rootOf(l))).toEqual({ x: 0, y: 78, w: 220, h: 220 });
    expect(l.trunk).toEqual({ x: 0, y: 54 });
  });

  it('cards 200×76 at x 308, tops 0, 100, 200, 300', () => {
    expect([0, 1, 2, 3].map((i) => box(cardOf(l, i)))).toEqual([0, 100, 200, 300].map((y) => ({ x: 308, y, w: 200, h: 76 })));
  });

  it('replies 104×20 at x 548, 26 apart around their card’s middle', () => {
    const tops = [0, 1, 2, 3].map((i) => repliesOf(l, i).map((r) => r.y));
    expect(tops).toEqual([
      [15, 41],
      [102, 128, 154],
      [215, 241],
      [276, 302, 328, 354, 380],
    ]);
    for (const r of ofKind(l, 'reply')) expect([r.x, r.w, r.h], tag(r)).toEqual([548, 104, 20]);
  });

  it('edges: root → card from (220, 188) to (308, cy); card → reply from (508, cy) to (548, ry)', () => {
    const p = parsePath(l.edges.find((e) => e.to === 'card-3')!.path);
    expect([p.start.x, p.start.y, p.end.x, p.end.y]).toEqual([220, 188, 308, 338]);
    const q = parsePath(l.edges.find((e) => e.to === 'reply-3-4')!.path);
    expect([q.start.x, q.start.y, q.end.x, q.end.y]).toEqual([508, 338, 548, 390]);
  });
});

describe('layoutLandingTree: the worked example (2, 3, 2, 5 replies), narrow', () => {
  const l = layoutLandingTree(EXAMPLE, NARROW_TREE);

  it('the canvas is 374 × 340, the trunk’s line on top at (0, 0)', () => {
    expect([l.width, l.height]).toEqual([374, 340]);
    expect(l.trunk).toEqual({ x: 0, y: 0 });
  });

  it('root board 72 at (0, 136); cards 152×56 at x 104, tops 24, 104, 184, 264; replies 94×16 at x 280', () => {
    expect(box(rootOf(l))).toEqual({ x: 0, y: 136, w: 72, h: 72 });
    expect([0, 1, 2, 3].map((i) => box(cardOf(l, i)))).toEqual([24, 104, 184, 264].map((y) => ({ x: 104, y, w: 152, h: 56 })));
    expect(repliesOf(l, 3).map((r) => r.y)).toEqual([244, 264, 284, 304, 324]);
    for (const r of ofKind(l, 'reply')) expect([r.x, r.w, r.h], tag(r)).toEqual([280, 94, 16]);
  });

  it("fits a 390px phone: inside its 358px column the scale keeps the 12px reply labels at 11px or more", () => {
    const italian = layoutLandingTree(LANDING, NARROW_TREE);
    expect(Math.min(1, 358 / italian.width) * 12).toBeGreaterThanOrEqual(11);
  });
});

describe('layoutLandingTree: hot path and strokes', () => {
  it('card 0 and its first reply are hot; root→card strokes 2.5 (hot) / 1.5, card→reply 1.2 and never hot', () => {
    const l = layoutLandingTree(LANDING);
    const byId = new Map(l.nodes.map((n) => [n.id, n]));
    for (const n of ofKind(l, 'card')) expect(n.hot, `${tag(n)} hot`).toBe(n.branchIndex === 0);
    for (const n of ofKind(l, 'reply')) expect(n.hot, `${tag(n)} hot`).toBe(n.branchIndex === 0 && n.childIndex === 0);
    for (const e of l.edges) {
      const to = byId.get(e.to)!;
      if (to.kind === 'card') {
        const hot = to.branchIndex === 0;
        expect(e.hot, `root→${tag(to)} hot`).toBe(hot);
        expect(e.strokeWidth, `root→${tag(to)} stroke`).toBe(hot ? STROKE.rootCardHot : STROKE.rootCard);
      } else {
        expect(e.hot, `card→${tag(to)} is grey even when the reply is hot`).toBe(false);
        expect(e.strokeWidth, `card→${tag(to)} stroke`).toBe(STROKE.cardReply);
      }
    }
  });

  it('is pure: the same input gives the same layout, and the input is not mutated', () => {
    const input = structuredClone(LANDING);
    const before = JSON.stringify(input);
    const a = layoutLandingTree(input);
    const b = layoutLandingTree(input);
    expect(JSON.stringify(input), 'input unchanged').toBe(before);
    expect(b).toEqual(a);
  });
});

describe('layoutLandingTree: structural guarantees on edge inputs', () => {
  for (const [name, g] of GEOMETRIES) {
    it(`${name}: a branch with no children gets a card and no replies`, () => {
      const branches: Branch[] = [LANDING[0], { ...LANDING[1], children: [] }];
      const l = layoutLandingTree(branches, g);
      expectStructure(l, branches, 'two branches, the second childless');
      expect(repliesOf(l, 1)).toHaveLength(0);
      expect(repliesOf(l, 0)).toHaveLength(LANDING[0].children.length);
    });

    it(`${name}: a branch without a reply (reply null) is laid out like any other card`, () => {
      const branches: Branch[] = [{ ...LANDING[0], reply: null }, LANDING[1]];
      const l = layoutLandingTree(branches, g);
      expectStructure(l, branches, 'first branch with reply null');
      expect(cardOf(l, 0).w).toBe(cardOf(l, 1).w);
      expect(cardOf(l, 0).h).toBe(cardOf(l, 1).h);
    });

    it(`${name}: full reply groups (5 and 5, and 5 on the first card) stay apart and inside the canvas`, () => {
      for (const counts of [[5, 5], [5, 1], [5, 5, 5, 5, 5], [1]]) {
        const branches = branchesWith(counts);
        expectStructure(layoutLandingTree(branches, g), branches, `${name} ${counts.join(',')}`);
      }
    });
  }
});
