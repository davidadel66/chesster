/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { AVAILABLE, OPENINGS } from '../openings';
import { positionKey } from '../tree/annotations';
import type { OpeningBandStats, OpeningsStatsFile } from '../tree/stats';
import { oneTree } from '../tree/types';
import type { BandTree, EvalTable, OpeningTree, TreeNode } from '../tree/types';

// Invariants on the REAL committed `src/data/openings.stats.json` (multi-opening spec §4.4, §4.5, §5):
// every AVAILABLE opening has its one entry ('all', ADR 0008), the numbers are sane, and the tree-derived numbers
// agree with that opening's committed `<id>.tree.json` (and the root eval with `<id>.evals.json`).

const EPS = 1e-9;
const MAX_BRANCHES = 5;

const readJson = <T>(name: string): T => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8')) as T;

const STATS = readJson<OpeningsStatsFile>('openings.stats.json');
const loadTree = (id: string): OpeningTree => readJson<OpeningTree>(`${id}.tree.json`);
const loadEvals = (id: string): EvalTable => readJson<EvalTable>(`${id}.evals.json`);

function getNode(band: BandTree, id: string): TreeNode {
  const n = band.nodes[id];
  if (!n) throw new Error(`node ${id} missing from band ${band.bandId}`);
  return n;
}

/** Shape counted independently by walking from the root: nodes, leaves, max depth (root = 0). */
function shapeOf(band: BandTree): { nodes: number; lines: number; maxDepth: number } {
  let nodes = 0;
  let lines = 0;
  let maxDepth = 0;
  const stack: [string, number][] = [[band.rootId, 0]];
  while (stack.length) {
    const [id, depth] = stack.pop() as [string, number];
    const n = getNode(band, id);
    nodes++;
    maxDepth = Math.max(maxDepth, depth);
    if (n.children.length === 0) lines++;
    for (const c of n.children) stack.push([c, depth + 1]);
  }
  return { nodes, lines, maxDepth };
}

const opp = (n: TreeNode): { san: string; share: number } => {
  if (!n.opponentMove) throw new Error(`non-root node ${n.id} has no opponentMove`);
  return { san: n.opponentMove.san, share: n.opponentMove.share };
};

const CASES = AVAILABLE.map((id) => ({ id }));

describe('openings.stats.json — file', () => {
  it('has a generatedAt ISO timestamp and an openings map', () => {
    expect(typeof STATS.generatedAt).toBe('string');
    expect(Number.isNaN(Date.parse(STATS.generatedAt))).toBe(false);
    expect(typeof STATS.openings).toBe('object');
  });

  it("every AVAILABLE opening has its one 'all' entry", () => {
    const missing: string[] = [];
    for (const { id } of CASES) if (!STATS.openings[id]?.all) missing.push(id);
    expect(missing).toEqual([]);
  });

  it("only known opening ids appear, each with the one key 'all'", () => {
    const ids = OPENINGS.map((o) => o.id as string);
    for (const [id, entry] of Object.entries(STATS.openings)) {
      expect(ids).toContain(id);
      expect(Object.keys(entry ?? {}), id).toEqual(['all']);
    }
  });
});

describe.each(CASES)('openings.stats.json — $id', ({ id }) => {
  const entry = (): OpeningBandStats => {
    const s = STATS.openings[id]?.all;
    if (!s) throw new Error(`${id} missing from openings.stats.json`);
    return s;
  };
  const band = (): BandTree => oneTree(loadTree(id));

  it('W/D/L fractions are in [0, 1] and sum to 1 (±1e-9)', () => {
    const s = entry();
    for (const f of [s.white, s.draws, s.black]) {
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(s.white + s.draws + s.black - 1)).toBeLessThanOrEqual(EPS);
  });

  it('reach is in (0, 1); games is a positive integer', () => {
    const s = entry();
    expect(s.reach).toBeGreaterThan(0);
    expect(s.reach).toBeLessThan(1);
    expect(Number.isInteger(s.games)).toBe(true);
    expect(s.games).toBeGreaterThan(0);
  });

  it('punishRate = punishable / opponentMoves, within [0, 1]', () => {
    const s = entry();
    expect(Number.isInteger(s.punishable)).toBe(true);
    expect(s.punishable).toBeGreaterThanOrEqual(0);
    expect(s.punishable).toBeLessThanOrEqual(s.opponentMoves);
    expect(s.punishRate).toBeCloseTo(s.opponentMoves === 0 ? 0 : s.punishable / s.opponentMoves, 12);
    expect(s.punishRate).toBeGreaterThanOrEqual(0);
    expect(s.punishRate).toBeLessThanOrEqual(1);
  });

  it(`lines / nodes / maxDepth / opponentMoves match ${id}.tree.json`, () => {
    const s = entry();
    const shape = shapeOf(band());
    expect({ lines: s.lines, nodes: s.nodes, maxDepth: s.maxDepth }).toEqual(shape);
    expect(s.opponentMoves).toBe(shape.nodes - 1);
  });

  it(`evalAtRoot equals ${id}.evals.json at the root position`, () => {
    const root = getNode(band(), 'root');
    expect(entry().evalAtRoot).toEqual(loadEvals(id).evals[positionKey(root.fen)]);
  });

  it(`rootLearnerUci / rootLearnerSan are ${id}'s root first move, omitted (not null) when the root has none`, () => {
    const s = entry();
    const first = getNode(band(), 'root').learnerMove;
    if (first) {
      expect(s.rootLearnerUci).toBe(first.uci);
      expect(s.rootLearnerSan).toBe(first.san);
    } else {
      expect(s).not.toHaveProperty('rootLearnerUci');
      expect(s).not.toHaveProperty('rootLearnerSan');
    }
  });

  it(`opening equals the tree root's opening`, () => {
    const s = entry();
    expect(s).toHaveProperty('opening');
    expect(s.opening).toEqual(getNode(band(), 'root').opening);
  });

  it(`topReplies are the tree root children's opponent moves, in order, ≤5`, () => {
    const b = band();
    const expected = getNode(b, 'root').children.slice(0, MAX_BRANCHES).map((c) => opp(getNode(b, c)));
    expect(entry().topReplies).toEqual(expected);
  });

  it(`branches san/share equal the tree root children's opponentMove san/share, in order, ≤5`, () => {
    const b = band();
    const rootKids = getNode(b, 'root').children;
    const branches = entry().branches;
    expect(Array.isArray(branches)).toBe(true);
    expect(branches).toHaveLength(Math.min(MAX_BRANCHES, rootKids.length));
    expect(branches.map(({ san, share }) => ({ san, share }))).toEqual(
      rootKids.slice(0, MAX_BRANCHES).map((c) => opp(getNode(b, c))),
    );
  });

  it(`branches reply = child's learnerMove san (or null); children = its children's opponent moves, ≤5`, () => {
    const b = band();
    const branches = entry().branches;
    getNode(b, 'root').children.slice(0, MAX_BRANCHES).forEach((cid, i) => {
      const child = getNode(b, cid);
      expect(branches[i].reply, cid).toBe(child.learnerMove ? child.learnerMove.san : null);
      expect(branches[i].children, cid).toEqual(child.children.slice(0, MAX_BRANCHES).map((g) => opp(getNode(b, g))));
      for (const g of branches[i].children) {
        expect(g.share).toBeGreaterThanOrEqual(0);
        expect(g.share).toBeLessThanOrEqual(1);
      }
    });
  });
});
