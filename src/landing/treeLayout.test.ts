/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { LANDING_BAND } from '../openings';
import type { BandId } from '../openings';
import type { Branch, OpeningsStatsFile } from '../tree/stats';
import { layoutLandingTree } from './treeLayout';
import type { LandingTreeLayout, LandingTreeNode } from './treeLayout';

// design-v2 spec §8.7 (+ §4.5 §01): a pure `src/landing/treeLayout.ts` lays out the landing §01 diagram
// with the design's horizontal geometry, inventory §2.2. Contract asserted here:
//
//   layoutLandingTree(branches: Branch[]): LandingTreeLayout
//   LandingTreeLayout = { width, height, nodes: LandingTreeNode[], edges: LandingTreeEdge[] }
//   LandingTreeNode   = { id, kind: 'root' | 'card' | 'pill', branchIndex: number | null,
//                         childIndex: number | null, x, y, w, h, hot }   // top-left box, canvas px
//   LandingTreeEdge   = { from, to, path, hot, strokeWidth }             // node ids; SVG `d` in canvas px
//
// Every expected number comes from inventory §2.2 / §1.6 / §1.7:
//   canvas 880×560; root card at (0, 164), 232 wide, padding 6 around a 220 board → 232×232, centre y 280;
//   branch cards at left 320, top i*117, 236×92 (cy = top + 46); card 0 is "hot";
//   pills at left 600, height 24, centred on py = cy + (j − (n−1)/2)·30 (top = py − 12); the hot card's
//   first pill is hot;
//   root→card `M232 280 C276 280 276 cy 320 cy` (straight `L` for the middle card), stroke 1.5, hot 2.5;
//   card→pill `M556 cy C578 cy 578 py 600 py`, stroke 1.2 — even the hot pill's connector is grey (not hot).

const CANVAS = { width: 880, height: 560 };
const ROOT = { x: 0, y: 164, w: 232, h: 232 };
const CARD = { x: 320, w: 236, h: 92, pitch: 117 };
const PILL = { x: 600, h: 24, pitch: 30 };
const STROKE = { rootCard: 1.5, rootCardHot: 2.5, cardPill: 1.2 };
const EPS = 1e-6;

const STATS = JSON.parse(
  readFileSync(new URL('../data/openings.stats.json', import.meta.url), 'utf8'),
) as OpeningsStatsFile;

function italianBranches(band: BandId): Branch[] {
  const s = STATS.openings.italian?.[band];
  if (!s) throw new Error(`italian/${band} missing from openings.stats.json`);
  return s.branches;
}

/** What the landing §01 renders (§4.5): the Italian at LANDING_BAND. */
const LANDING = italianBranches(LANDING_BAND);

const childCount = (branches: Branch[]): number => branches.reduce((s, b) => s + b.children.length, 0);
const ofKind = (l: LandingTreeLayout, kind: LandingTreeNode['kind']): LandingTreeNode[] => l.nodes.filter((n) => n.kind === kind);
const right = (n: LandingTreeNode): number => n.x + n.w;
const bottom = (n: LandingTreeNode): number => n.y + n.h;
const midY = (n: LandingTreeNode): number => n.y + n.h / 2;
const tag = (n: LandingTreeNode): string => `${n.kind} ${n.id} (branch ${n.branchIndex}, child ${n.childIndex})`;

function cardOf(l: LandingTreeLayout, i: number): LandingTreeNode {
  const c = ofKind(l, 'card').filter((n) => n.branchIndex === i);
  expect(c, `exactly one card for branch ${i}`).toHaveLength(1);
  return c[0];
}

function pillsOf(l: LandingTreeLayout, i: number): LandingTreeNode[] {
  return ofKind(l, 'pill')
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
 * Structural guarantees that hold for any input (§8.7 "counts, no overlap, ordering"): one node per root /
 * branch / child, unique ids, every box inside the canvas, no overlaps, levels left to right, vertical order
 * = branches order (and children order within a card), one edge per non-root node from its parent's
 * right-middle to its own left-middle as a horizontal-tangent curve.
 */
function expectStructure(l: LandingTreeLayout, branches: Branch[], label: string): void {
  const kids = childCount(branches);
  expect(l.width, `${label}: canvas width`).toBe(CANVAS.width);
  expect(l.height, `${label}: canvas height`).toBe(CANVAS.height);

  // Counts: 1 + Σ level 1 + Σ level 2.
  expect(l.nodes, `${label}: node count = 1 + ${branches.length} + ${kids}`).toHaveLength(1 + branches.length + kids);
  expect(ofKind(l, 'root'), `${label}: roots`).toHaveLength(1);
  expect(ofKind(l, 'card'), `${label}: cards`).toHaveLength(branches.length);
  expect(ofKind(l, 'pill'), `${label}: pills`).toHaveLength(kids);
  expect(new Set(l.nodes.map((n) => n.id)).size, `${label}: node ids are unique`).toBe(l.nodes.length);

  // Indices: root (null, null); card i (i, null); pill (i, j) for every child j of branch i.
  const root = rootOf(l);
  expect([root.branchIndex, root.childIndex], `${label}: root indices`).toEqual([null, null]);
  for (const [i, b] of branches.entries()) {
    expect(cardOf(l, i).childIndex, `${label}: card ${i} childIndex`).toBeNull();
    expect(pillsOf(l, i).map((p) => p.childIndex), `${label}: pills of branch ${i}`).toEqual(b.children.map((_, j) => j));
  }

  // Inside the canvas, positive size, no overlaps.
  for (const n of l.nodes) {
    expect(n.w, `${label}: ${tag(n)} width`).toBeGreaterThan(0);
    expect(n.h, `${label}: ${tag(n)} height`).toBeGreaterThan(0);
    expect(n.x, `${label}: ${tag(n)} left`).toBeGreaterThanOrEqual(-EPS);
    expect(n.y, `${label}: ${tag(n)} top`).toBeGreaterThanOrEqual(-EPS);
    expect(right(n), `${label}: ${tag(n)} right`).toBeLessThanOrEqual(CANVAS.width + EPS);
    expect(bottom(n), `${label}: ${tag(n)} bottom`).toBeLessThanOrEqual(CANVAS.height + EPS);
  }
  expect(overlaps(l.nodes), `${label}: overlapping boxes`).toEqual([]);

  // Levels run left to right: root | cards | pills.
  const cards = ofKind(l, 'card');
  const pills = ofKind(l, 'pill');
  if (cards.length > 0) {
    expect(right(root), `${label}: root is left of every card`).toBeLessThan(Math.min(...cards.map((c) => c.x)));
  }
  if (pills.length > 0) {
    expect(Math.max(...cards.map(right)), `${label}: every card is left of every pill`).toBeLessThan(Math.min(...pills.map((p) => p.x)));
  }

  // Vertical order: cards in branches order; pills in children order; pill groups in branches order.
  for (let i = 1; i < branches.length; i++) {
    expect(cardOf(l, i).y, `${label}: card ${i} is below card ${i - 1}`).toBeGreaterThan(cardOf(l, i - 1).y);
  }
  let prevGroupBottom = -Infinity;
  for (const [i] of branches.entries()) {
    const group = pillsOf(l, i);
    for (let j = 1; j < group.length; j++) {
      expect(group[j].y, `${label}: pill ${i}.${j} is below pill ${i}.${j - 1}`).toBeGreaterThan(group[j - 1].y);
    }
    if (group.length === 0) continue;
    expect(group[0].y, `${label}: branch ${i}'s pills are below the previous branch's pills`).toBeGreaterThanOrEqual(prevGroupBottom - EPS);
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
      // Inventory §2.2: both control points sit at the horizontal midpoint (276 / 578), level with their ends.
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

describe('layoutLandingTree: the landing §01 diagram (Italian, LANDING_BAND) per inventory §2.2', () => {
  it('data: the landing input is the Italian default band with 5 branches, each with ≤ 5 children', () => {
    expect(LANDING.length).toBe(5);
    for (const b of LANDING) expect(b.children.length).toBeLessThanOrEqual(5);
    expect(childCount(LANDING)).toBeGreaterThan(0);
  });

  it('counts, unique ids, inside 880×560, no overlap, left-to-right levels, branches order, edge endpoints', () => {
    expectStructure(layoutLandingTree(LANDING), LANDING, `italian/${LANDING_BAND}`);
  });

  it('root card: 232×232 at (0, 164), so its right-middle is (232, 280)', () => {
    const root = rootOf(layoutLandingTree(LANDING));
    expect({ x: root.x, y: root.y, w: root.w, h: root.h }).toEqual(ROOT);
  });

  it('branch cards: 236×92 at left 320, top i*117, in branches order', () => {
    const l = layoutLandingTree(LANDING);
    for (const [i] of LANDING.entries()) {
      const c = cardOf(l, i);
      expect({ x: c.x, y: c.y, w: c.w, h: c.h }, `card ${i}`).toEqual({ x: CARD.x, y: i * CARD.pitch, w: CARD.w, h: CARD.h });
    }
  });

  it('pills: height 24 at left 600, centred on cy + (j − (n−1)/2)·30, within the canvas', () => {
    const l = layoutLandingTree(LANDING);
    for (const [i, b] of LANDING.entries()) {
      const cy = i * CARD.pitch + CARD.h / 2;
      const n = b.children.length;
      for (const [j, p] of pillsOf(l, i).entries()) {
        const py = cy + (j - (n - 1) / 2) * PILL.pitch;
        expect(p.x, `pill ${i}.${j} left`).toBe(PILL.x);
        expect(p.h, `pill ${i}.${j} height`).toBe(PILL.h);
        expect(p.y, `pill ${i}.${j} top = py − 12 (py ${py})`).toBeCloseTo(py - PILL.h / 2, 6);
        expect(p.w, `pill ${i}.${j} width`).toBeGreaterThan(0);
        expect(p.x + p.w, `pill ${i}.${j} right edge`).toBeLessThanOrEqual(CANVAS.width);
      }
    }
  });

  it('edges: root→card from (232, 280) to (320, cy); card→pill from (556, cy) to (600, py)', () => {
    const l = layoutLandingTree(LANDING);
    const root = rootOf(l);
    for (const [i, b] of LANDING.entries()) {
      const card = cardOf(l, i);
      const cy = i * CARD.pitch + CARD.h / 2;
      const e = l.edges.filter((x) => x.to === card.id);
      expect(e, `one edge into card ${i}`).toHaveLength(1);
      expect(e[0].from).toBe(root.id);
      const p = parsePath(e[0].path);
      expect([p.start.x, p.start.y, p.end.x, p.end.y], `root→card ${i} "${e[0].path}"`).toEqual([232, 280, 320, cy]);
      const n = b.children.length;
      for (const [j, pill] of pillsOf(l, i).entries()) {
        const py = cy + (j - (n - 1) / 2) * PILL.pitch;
        const pe = l.edges.filter((x) => x.to === pill.id);
        expect(pe, `one edge into pill ${i}.${j}`).toHaveLength(1);
        expect(pe[0].from, `pill ${i}.${j} hangs from card ${i}`).toBe(card.id);
        const q = parsePath(pe[0].path);
        expect([q.start.x, q.start.y, q.end.x, q.end.y], `card ${i}→pill ${j} "${pe[0].path}"`).toEqual([556, cy, 600, py]);
      }
    }
  });

  it('hot path and fixed strokes: card 0 and its first pill are hot; root→card strokes 2.5 (hot) / 1.5, card→pill 1.2 and never hot', () => {
    const l = layoutLandingTree(LANDING);
    const byId = new Map(l.nodes.map((n) => [n.id, n]));
    for (const n of ofKind(l, 'card')) expect(n.hot, `${tag(n)} hot`).toBe(n.branchIndex === 0);
    for (const n of ofKind(l, 'pill')) expect(n.hot, `${tag(n)} hot`).toBe(n.branchIndex === 0 && n.childIndex === 0);
    for (const e of l.edges) {
      const to = byId.get(e.to)!;
      if (to.kind === 'card') {
        const hot = to.branchIndex === 0;
        expect(e.hot, `root→${tag(to)} hot`).toBe(hot);
        expect(e.strokeWidth, `root→${tag(to)} stroke`).toBe(hot ? STROKE.rootCardHot : STROKE.rootCard);
      } else {
        expect(e.hot, `card→${tag(to)} is grey even when the pill is hot`).toBe(false);
        expect(e.strokeWidth, `card→${tag(to)} stroke`).toBe(STROKE.cardPill);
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

// Only the Italian at LANDING_BAND is ever laid out (§4.5), so other bands aren't tested: the inventory's
// fixed geometry (pills 30px apart around cy) would put the Italian's first pill at some other levels above the canvas.
describe('layoutLandingTree: structural guarantees on edge inputs', () => {
  it('a branch with no children gets a card and no pills', () => {
    const branches: Branch[] = [LANDING[0], { ...LANDING[1], children: [] }];
    const l = layoutLandingTree(branches);
    expectStructure(l, branches, 'two branches, the second childless');
    expect(pillsOf(l, 1)).toHaveLength(0);
    expect(pillsOf(l, 0)).toHaveLength(LANDING[0].children.length);
  });

  it('a branch without a reply (reply null) is laid out like any other card', () => {
    const branches: Branch[] = [{ ...LANDING[0], reply: null }, LANDING[1]];
    const l = layoutLandingTree(branches);
    expectStructure(l, branches, 'first branch with reply null');
    expect(cardOf(l, 0).w).toBe(CARD.w);
    expect(cardOf(l, 0).h).toBe(CARD.h);
  });
});
