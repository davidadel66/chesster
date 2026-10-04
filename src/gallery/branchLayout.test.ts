/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { AVAILABLE, BANDS, OPENINGS } from '../openings';
import type { BandId, OpeningId } from '../openings';
import type { Branch, OpeningsStatsFile } from '../tree/stats';
import { layoutBranches } from './branchLayout';
import type { BranchLayout, LaidEdge, LaidNode, StageSize } from './branchLayout';

// openings-gallery spec §4.4 + §5. Every expected number here comes from the spec's own constants:
//   root 220×244 (board 220) at x 0; level 1 148×190 (board 120) at x 340; level 2 pill 132×26 at x 578;
//   gaps 14 between level-1 subtrees, 6 between pills; span(L1) = max(190, pills) — always 190 with ≤ 5 pills;
//   root centred on the stack; scale = min(1, (W-40)/natW, (H-40)/natH); then centred in the stage (≥ 20px margin).

const ROOT = { w: 220, h: 244, board: 220 };
const L1 = { w: 148, h: 190, board: 120 };
const PILL = { w: 132, h: 26 };
const L1_X = 220 + 120;
const L2_X = L1_X + 148 + 90;
const SUBTREE_GAP = 14;
const PILL_GAP = 6;
const MARGIN = 20;
const TOL = 0.5;

const STAGES: StageSize[] = [
  { width: 1060, height: 844 }, // 1440×900 body minus the 380px stats column and the 56px header
  { width: 700, height: 500 },
];

const STATS = JSON.parse(
  readFileSync(new URL('../data/openings.stats.json', import.meta.url), 'utf8'),
) as OpeningsStatsFile;

function trunkOf(id: OpeningId): string[] {
  const o = OPENINGS.find((x) => x.id === id);
  if (!o) throw new Error(`${id} missing from OPENINGS`);
  return o.trunk;
}

function realBranches(id: OpeningId, band: BandId): Branch[] {
  const s = STATS.openings[id]?.[band];
  if (!s) throw new Error(`${id}/${band} missing from openings.stats.json`);
  return s.branches;
}

// ---------------------------------------------------------------------------
// Independent oracle (chess.js + the spec's arithmetic)
// ---------------------------------------------------------------------------

function trunkFen(trunk: string[]): string {
  const c = new Chess();
  for (const u of trunk) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c.fen();
}

function fenAfterSans(fen: string, sans: string[]): string {
  const c = new Chess(fen);
  for (const s of sans) c.move(s);
  return c.fen();
}

const pillsHeight = (k: number): number => (k === 0 ? 0 : k * PILL.h + (k - 1) * PILL_GAP);

/** Natural (unscaled) bounding box of the tree. Only valid when some level-1 node has pills (always so in the data). */
function naturalSize(branches: Branch[]): { width: number; height: number } {
  if (!branches.some((b) => b.children.length > 0)) throw new Error('oracle: case needs at least one pill');
  const spans = branches.map((b) => Math.max(L1.h, pillsHeight(b.children.length)));
  const stack = spans.reduce((a, s) => a + s, 0) + SUBTREE_GAP * (branches.length - 1);
  return { width: L2_X + PILL.w, height: Math.max(ROOT.h, stack) };
}

function expectedScale(branches: Branch[], stage: StageSize): number {
  const nat = naturalSize(branches);
  return Math.min(1, (stage.width - 40) / nat.width, (stage.height - 40) / nat.height);
}

// ---------------------------------------------------------------------------
// Helpers over the layout under test
// ---------------------------------------------------------------------------

function nodeMap(layout: BranchLayout): Map<string, LaidNode> {
  return new Map(layout.nodes.map((n) => [n.key, n]));
}

function getNode(layout: BranchLayout, key: string): LaidNode {
  const n = layout.nodes.find((x) => x.key === key);
  if (!n) throw new Error(`no node with key ${key}; keys: ${layout.nodes.map((x) => x.key).join(', ')}`);
  return n;
}

function edgeTo(layout: BranchLayout, key: string): LaidEdge {
  const hits = layout.edges.filter((e) => e.to === key);
  if (hits.length !== 1) throw new Error(`expected exactly 1 edge into ${key}, got ${hits.length}`);
  return hits[0];
}

const l1Key = (b: Branch): string => b.san;
const l2Key = (b: Branch, c: { san: string }): string => `${b.san}>${c.san}`;

function overlaps(a: LaidNode, b: LaidNode, eps = 0.01): boolean {
  return a.x < b.x + b.w - eps && b.x < a.x + a.w - eps && a.y < b.y + b.h - eps && b.y < a.y + a.h - eps;
}

function bbox(nodes: LaidNode[]): { minX: number; minY: number; maxX: number; maxY: number } {
  return {
    minX: Math.min(...nodes.map((n) => n.x)),
    minY: Math.min(...nodes.map((n) => n.y)),
    maxX: Math.max(...nodes.map((n) => n.x + n.w)),
    maxY: Math.max(...nodes.map((n) => n.y + n.h)),
  };
}

interface ParsedPath {
  x1: number;
  y1: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  x2: number;
  y2: number;
}

/** Parses `M x1 y1 C c1x c1y, c2x c2y, x2 y2` (commas/whitespace either way). */
function parsePath(d: string): ParsedPath {
  const m = d.trim().match(/^M([^MC]+)C([^MC]+)$/i);
  if (!m) throw new Error(`edge path is not a single "M … C …" cubic: ${d}`);
  const nums = (s: string): number[] => (s.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
  const a = nums(m[1]);
  const c = nums(m[2]);
  if (a.length !== 2 || c.length !== 6) throw new Error(`edge path needs 2 + 6 numbers: ${d}`);
  return { x1: a[0], y1: a[1], c1x: c[0], c1y: c[1], c2x: c[2], c2y: c[3], x2: c[4], y2: c[5] };
}

const near = (actual: number, expected: number, tol: number, msg: string): void => {
  expect(Math.abs(actual - expected), `${msg}: got ${actual}, expected ${expected} ±${tol}`).toBeLessThanOrEqual(tol);
};

// ---------------------------------------------------------------------------
// Synthetic inputs (Italian trunk; every SAN checked legal with chess.js)
// ---------------------------------------------------------------------------

const ITALIAN_TRUNK = trunkOf('italian');
const KIDS = [0.5, 0.2, 0.15, 0.1, 0.05];
const kids = (sans: string[]) => sans.map((san, i) => ({ san, share: KIDS[i] }));

/** 5 level-1 × 5 level-2: the worst case the stats can produce. */
const WORST_5x5: Branch[] = [
  { san: 'Bc5', share: 0.4, reply: 'c3', children: kids(['Nf6', 'd6', 'h6', 'Qe7', 'Bb6']) },
  { san: 'Nf6', share: 0.3, reply: 'd3', children: kids(['Bc5', 'Be7', 'h6', 'd5', 'd6']) },
  { san: 'h6', share: 0.15, reply: 'O-O', children: kids(['Nf6', 'Bc5', 'd6', 'g5', 'a6']) },
  { san: 'd6', share: 0.1, reply: 'd3', children: kids(['Bg4', 'Nf6', 'Be6', 'h6', 'Be7']) },
  { san: 'Be7', share: 0.05, reply: 'O-O', children: kids(['Nf6', 'd6', 'h6', 'a6', 'Na5']) },
];

/** One level-1 node: the root (244 tall) is taller than the stack (190). */
const SINGLE: Branch[] = [{ san: 'Bc5', share: 0.9, reply: 'c3', children: kids(['Nf6', 'd6']) }];

/** A branch whose reply is null (and so has no children). */
const WITH_NULL_REPLY: Branch[] = [
  { san: 'Bc5', share: 0.5, reply: 'c3', children: kids(['Nf6', 'd6']) },
  { san: 'Nf6', share: 0.3, reply: null, children: [] },
];

interface Case {
  name: string;
  trunk: string[];
  branches: Branch[];
  stage: StageSize;
}

const REAL_CASES: Case[] = AVAILABLE.flatMap((id) =>
  BANDS.flatMap((band) =>
    STAGES.map((stage) => ({
      name: `${id}/${band.id} @ ${stage.width}×${stage.height}`,
      trunk: trunkOf(id),
      branches: realBranches(id, band.id),
      stage,
    })),
  ),
);

const SYNTHETIC_CASES: Case[] = [
  ...STAGES.map((stage) => ({ name: `synthetic 5×5 @ ${stage.width}×${stage.height}`, trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage })),
  { name: 'synthetic 5×5 @ 600×2000 (width-limited)', trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage: { width: 600, height: 2000 } },
  { name: 'synthetic 5×5 @ 2000×1400 (scale capped at 1)', trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage: { width: 2000, height: 1400 } },
  { name: 'synthetic single branch @ 760×200 (root taller than stack)', trunk: ITALIAN_TRUNK, branches: SINGLE, stage: { width: 760, height: 200 } },
  ...STAGES.map((stage) => ({ name: `synthetic null reply @ ${stage.width}×${stage.height}`, trunk: ITALIAN_TRUNK, branches: WITH_NULL_REPLY, stage })),
];

const ALL_CASES = [...REAL_CASES, ...SYNTHETIC_CASES];

const run = (c: Case): BranchLayout => layoutBranches({ trunk: c.trunk, branches: c.branches, stage: c.stage });

// ---------------------------------------------------------------------------

describe('branchLayout fixtures', () => {
  it('cover every AVAILABLE opening × every band × both stages', () => {
    expect(REAL_CASES).toHaveLength(AVAILABLE.length * BANDS.length * STAGES.length);
    for (const c of REAL_CASES) expect(c.branches.length, c.name).toBeGreaterThanOrEqual(1);
  });
});

describe.each(ALL_CASES)('layoutBranches — $name', (c) => {
  const nL1 = c.branches.length;
  const nL2 = c.branches.reduce((a, b) => a + b.children.length, 0);

  it('node count is exactly 1 + Σ level-1 + Σ level-2, with one level-0 node that is layout.root', () => {
    const layout = run(c);
    expect(layout.nodes).toHaveLength(1 + nL1 + nL2);
    expect(layout.nodes.filter((n) => n.level === 0)).toHaveLength(1);
    expect(layout.nodes.filter((n) => n.level === 1)).toHaveLength(nL1);
    expect(layout.nodes.filter((n) => n.level === 2)).toHaveLength(nL2);
    const root = layout.nodes.find((n) => n.level === 0);
    expect(root?.key).toBe('root');
    expect(layout.root).toEqual(root);
  });

  it("keys: 'root', each level-1 san, `${parentSan}>${san}` for level 2 — all unique", () => {
    const layout = run(c);
    const keys = layout.nodes.map((n) => n.key);
    expect(new Set(keys).size).toBe(keys.length);
    const expected = ['root', ...c.branches.map(l1Key), ...c.branches.flatMap((b) => b.children.map((k) => l2Key(b, k)))];
    expect([...keys].sort()).toEqual([...expected].sort());
    for (const b of c.branches) {
      expect(getNode(layout, l1Key(b)).level).toBe(1);
      for (const k of b.children) expect(getNode(layout, l2Key(b, k)).level).toBe(2);
    }
  });

  it('node data: san / share / reply / parentIndex / boardSize per level', () => {
    const layout = run(c);
    const root = getNode(layout, 'root');
    expect({ san: root.san, share: root.share, reply: root.reply, parentIndex: root.parentIndex }).toEqual({
      san: null,
      share: null,
      reply: null,
      parentIndex: null,
    });
    c.branches.forEach((b, i) => {
      const n = getNode(layout, l1Key(b));
      expect({ san: n.san, share: n.share, reply: n.reply }).toEqual({ san: b.san, share: b.share, reply: b.reply });
      for (const k of b.children) {
        const p = getNode(layout, l2Key(b, k));
        expect({ san: p.san, share: p.share, reply: p.reply, parentIndex: p.parentIndex, boardSize: p.boardSize }).toEqual({
          san: k.san,
          share: k.share,
          reply: null,
          parentIndex: i,
          boardSize: null,
        });
      }
    });
  });

  it('scale is ≤ 1 and equals min(1, (W-40)/naturalWidth, (H-40)/naturalHeight)', () => {
    const layout = run(c);
    expect(layout.scale).toBeGreaterThan(0);
    expect(layout.scale).toBeLessThanOrEqual(1);
    expect(layout.scale).toBeCloseTo(expectedScale(c.branches, c.stage), 9);
  });

  it('box sizes and boardSize are the natural sizes × scale', () => {
    const layout = run(c);
    const s = layout.scale;
    for (const n of layout.nodes) {
      const nat = n.level === 0 ? ROOT : n.level === 1 ? L1 : { ...PILL, board: null };
      expect(n.w, `${n.key}.w`).toBeCloseTo(nat.w * s, 3);
      expect(n.h, `${n.key}.h`).toBeCloseTo(nat.h * s, 3);
      if (nat.board === null) expect(n.boardSize, `${n.key}.boardSize`).toBeNull();
      else expect(n.boardSize, `${n.key}.boardSize`).toBeCloseTo(nat.board * s, 3);
    }
  });

  it('no two node boxes (x, y, w, h) overlap', () => {
    const layout = run(c);
    const bad: string[] = [];
    for (let i = 0; i < layout.nodes.length; i++)
      for (let j = i + 1; j < layout.nodes.length; j++)
        if (overlaps(layout.nodes[i], layout.nodes[j])) bad.push(`${layout.nodes[i].key} × ${layout.nodes[j].key}`);
    expect(bad).toEqual([]);
  });

  it('every box lies within the stage with a 20px margin (±0.5)', () => {
    const layout = run(c);
    for (const n of layout.nodes) {
      expect(n.x, `${n.key} left`).toBeGreaterThanOrEqual(MARGIN - TOL);
      expect(n.y, `${n.key} top`).toBeGreaterThanOrEqual(MARGIN - TOL);
      expect(n.x + n.w, `${n.key} right`).toBeLessThanOrEqual(c.stage.width - MARGIN + TOL);
      expect(n.y + n.h, `${n.key} bottom`).toBeLessThanOrEqual(c.stage.height - MARGIN + TOL);
    }
  });

  it('the tree is centred in the stage (bounding box centre = stage centre ±0.5)', () => {
    const layout = run(c);
    const b = bbox(layout.nodes);
    near((b.minX + b.maxX) / 2, c.stage.width / 2, TOL, 'horizontal centre');
    near((b.minY + b.maxY) / 2, c.stage.height / 2, TOL, 'vertical centre');
    near(b.maxX - b.minX, naturalSize(c.branches).width * layout.scale, TOL, 'scaled tree width');
    near(b.maxY - b.minY, naturalSize(c.branches).height * layout.scale, TOL, 'scaled tree height');
  });

  it('columns: level 1 at root.x + 340·scale, level 2 at root.x + 578·scale; levels ordered left to right', () => {
    const layout = run(c);
    const s = layout.scale;
    const root = layout.root;
    const l1 = layout.nodes.filter((n) => n.level === 1);
    const l2 = layout.nodes.filter((n) => n.level === 2);
    for (const n of l1) {
      near(n.x, root.x + L1_X * s, TOL, `${n.key}.x`);
      expect(n.x, `${n.key} right of root`).toBeGreaterThan(root.x + root.w);
    }
    for (const n of l2) {
      near(n.x, root.x + L2_X * s, TOL, `${n.key}.x`);
      for (const p of l1) expect(n.x, `${n.key} right of ${p.key}`).toBeGreaterThan(p.x + p.w);
    }
  });

  it('level-1 subtrees stack in branches order, 204·scale apart (190 span + 14 gap)', () => {
    const layout = run(c);
    const l1 = c.branches.map((b) => getNode(layout, l1Key(b)));
    for (let i = 1; i < l1.length; i++) near(l1[i].y - l1[i - 1].y, (L1.h + SUBTREE_GAP) * layout.scale, TOL, `${l1[i].key}.y step`);
  });

  it('pills stack in children order, 32·scale apart, and each level-1 node is centred on its pills (±1)', () => {
    const layout = run(c);
    const s = layout.scale;
    for (const b of c.branches) {
      if (b.children.length === 0) continue;
      const parent = getNode(layout, l1Key(b));
      const pills = b.children.map((k) => getNode(layout, l2Key(b, k)));
      for (let j = 1; j < pills.length; j++) near(pills[j].y - pills[j - 1].y, (PILL.h + PILL_GAP) * s, TOL, `${pills[j].key}.y step`);
      const top = pills[0].y;
      const bottom = pills[pills.length - 1].y + pills[pills.length - 1].h;
      near(parent.y + parent.h / 2, (top + bottom) / 2, 1, `${parent.key} centred on its pills`);
    }
  });

  it('the root is vertically centred on the whole level-1 stack (±1)', () => {
    const layout = run(c);
    const l1 = c.branches.map((b) => getNode(layout, l1Key(b)));
    const stackTop = l1[0].y;
    const stackBottom = l1[l1.length - 1].y + l1[l1.length - 1].h;
    near(layout.root.y + layout.root.h / 2, (stackTop + stackBottom) / 2, 1, 'root centre');
  });

  it('FENs are legal and equal chess.js replays (root = trunk; L1 = + san + reply; L2 = L1 + san)', () => {
    const layout = run(c);
    const rootFen = trunkFen(c.trunk);
    expect(layout.root.fen).toBe(rootFen);
    for (const b of c.branches) {
      const l1Fen = fenAfterSans(rootFen, b.reply === null ? [b.san] : [b.san, b.reply]);
      expect(getNode(layout, l1Key(b)).fen, l1Key(b)).toBe(l1Fen);
      for (const k of b.children) expect(getNode(layout, l2Key(b, k)).fen, l2Key(b, k)).toBe(fenAfterSans(l1Fen, [k.san]));
    }
    for (const n of layout.nodes) expect(() => new Chess(n.fen), `${n.key} fen loads`).not.toThrow();
  });

  it('edges: one per non-root node, from parent key to child key, at the child level, unique keys', () => {
    const layout = run(c);
    expect(layout.edges).toHaveLength(nL1 + nL2);
    const keys = layout.edges.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const b of c.branches) {
      const e1 = edgeTo(layout, l1Key(b));
      expect({ from: e1.from, level: e1.level }).toEqual({ from: 'root', level: 1 });
      for (const k of b.children) {
        const e2 = edgeTo(layout, l2Key(b, k));
        expect({ from: e2.from, level: e2.level }).toEqual({ from: l1Key(b), level: 2 });
      }
    }
  });

  it('edge width = (1.5 + 6·share)·scale; top is true exactly for the first child of each parent', () => {
    const layout = run(c);
    c.branches.forEach((b, i) => {
      const e1 = edgeTo(layout, l1Key(b));
      expect(e1.width, `${e1.to} width`).toBeCloseTo((1.5 + 6 * b.share) * layout.scale, 6);
      expect(e1.top, `${e1.to} top`).toBe(i === 0);
      b.children.forEach((k, j) => {
        const e2 = edgeTo(layout, l2Key(b, k));
        expect(e2.width, `${e2.to} width`).toBeCloseTo((1.5 + 6 * k.share) * layout.scale, 6);
        expect(e2.top, `${e2.to} top`).toBe(j === 0);
      });
    });
  });

  it("edge paths run from the parent's right-middle to the child's left-middle as a horizontal cubic", () => {
    const layout = run(c);
    const nodes = nodeMap(layout);
    for (const e of layout.edges) {
      const from = nodes.get(e.from);
      const to = nodes.get(e.to);
      if (!from || !to) throw new Error(`edge ${e.key} references a missing node (${e.from} → ${e.to})`);
      const p = parsePath(e.path);
      const x1 = from.x + from.w;
      const y1 = from.y + from.h / 2;
      const x2 = to.x;
      const y2 = to.y + to.h / 2;
      near(p.x1, x1, TOL, `${e.key} start x`);
      near(p.y1, y1, TOL, `${e.key} start y`);
      near(p.x2, x2, TOL, `${e.key} end x`);
      near(p.y2, y2, TOL, `${e.key} end y`);
      near(p.c1x, (x1 + x2) / 2, TOL, `${e.key} control 1 x`);
      near(p.c2x, (x1 + x2) / 2, TOL, `${e.key} control 2 x`);
      near(p.c1y, y1, TOL, `${e.key} control 1 y`);
      near(p.c2y, y2, TOL, `${e.key} control 2 y`);
    }
  });
});

describe('layoutBranches — exact geometry for known inputs', () => {
  it('5×5 @ 1060×844: scale = 804 / 1006 (height-limited), tree centred', () => {
    const layout = layoutBranches({ trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage: { width: 1060, height: 844 } });
    const s = 804 / 1006;
    expect(layout.scale).toBeCloseTo(s, 9);
    near(layout.root.x, (1060 - 710 * s) / 2, TOL, 'root.x');
    near(layout.root.y, 20 + ((1006 - 244) / 2) * s, TOL, 'root.y');
    near(getNode(layout, 'Bc5').y, 20, TOL, 'first level-1 top');
    near(getNode(layout, 'Be7').y + getNode(layout, 'Be7').h, 844 - 20, TOL, 'last level-1 bottom');
  });

  it('5×5 @ 700×500: scale = 460 / 1006', () => {
    const layout = layoutBranches({ trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage: { width: 700, height: 500 } });
    expect(layout.scale).toBeCloseTo(460 / 1006, 9);
  });

  it('5×5 @ 600×2000: scale = 560 / 710 (width-limited); root flush with the 20px left margin', () => {
    const layout = layoutBranches({ trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage: { width: 600, height: 2000 } });
    expect(layout.scale).toBeCloseTo(560 / 710, 9);
    near(layout.root.x, 20, TOL, 'root.x');
  });

  it('5×5 @ 2000×1400: scale capped at 1, natural sizes untouched', () => {
    const layout = layoutBranches({ trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage: { width: 2000, height: 1400 } });
    expect(layout.scale).toBe(1);
    expect({ w: layout.root.w, h: layout.root.h, boardSize: layout.root.boardSize }).toEqual({ w: 220, h: 244, boardSize: 220 });
    near(layout.root.x, (2000 - 710) / 2, TOL, 'root.x');
    near(layout.root.y, (1400 - 1006) / 2 + (1006 - 244) / 2, TOL, 'root.y');
  });

  it('a null reply keeps the 190-tall card and its FEN is root + san only (White to move)', () => {
    const layout = layoutBranches({ trunk: ITALIAN_TRUNK, branches: WITH_NULL_REPLY, stage: { width: 2000, height: 1400 } });
    const n = getNode(layout, 'Nf6');
    expect(n.reply).toBeNull();
    expect(n.h).toBe(190);
    expect(n.boardSize).toBe(120);
    expect(n.fen).toBe('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4');
    expect(layout.edges.filter((e) => e.from === 'Nf6')).toHaveLength(0);
  });

  it('known Italian branch 3…Bc5 4.c3 4…Nf6: exact FENs', () => {
    const layout = layoutBranches({ trunk: ITALIAN_TRUNK, branches: WORST_5x5, stage: { width: 1060, height: 844 } });
    expect(layout.root.fen).toBe('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3');
    expect(getNode(layout, 'Bc5').fen).toBe('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R b KQkq - 0 4');
    expect(getNode(layout, 'Bc5>Nf6').fen).toBe('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R w KQkq - 1 5');
    // Same root FEN as an independent chess.js replay of the config trunk.
    expect(layout.root.fen).toBe(trunkFen(ITALIAN_TRUNK));
  });
});
