/// <reference types="node" />
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  accuracy,
  completeLine,
  leavesOf,
  newSession,
  pickLine,
  recordSlip,
  roundSegments,
  skipLine,
} from './session';
import type { PracticeSession } from './session';
import { expectedMove, mulberry32, playOpponentMove, startDrill, submitMove } from '../drill';
import type { DrillState, Rng } from '../drill';
import type { BandId } from '../openings';
import type { BandTree, OpeningTree, TreeNode } from '../tree/types';

// design-v2 spec §4.3 "Pure logic" + review resolutions §8.3, §8.4, §8.12. Every expected value below is
// hand-derived from the spec, never from the module.

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];

function playUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}
function replay(moves: string[]): Chess {
  const chess = new Chess();
  for (const m of moves) playUci(chess, m);
  return chess;
}

interface Def {
  id: string;
  share: number;
  games: number;
  children: string[];
}

/**
 * A self-consistent BandTree (fen/san via chess.js). Defs are parent-first; a def's own moves are the id
 * segments beyond its parent's id (1 → opponent move only, 2 → opponent + learner). `order` fixes the key
 * insertion order of `nodes`, so an implementation that walks Object.values() instead of `children` is caught.
 */
function buildBand(rootChildren: string[], defs: Def[], order?: string[]): BandTree {
  const built: Record<string, TreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      depth: 0,
      ply: TRUNK.length,
      fen: replay(TRUNK).fen(),
      opponentMove: null,
      learnerMove: null,
      pathShare: 1,
      games: 10000,
      opening: { eco: 'C50', name: 'Italian Game' },
      children: rootChildren,
    },
  };
  for (const d of defs) {
    const parent = Object.values(built).find((n) => n.children.includes(d.id));
    if (!parent) throw new Error(`fixture bug: no built parent lists ${d.id}`);
    const before = parent.id === 'root' ? [] : parent.id.split('.');
    const segs = d.id.split('.');
    const [opp, learn] = segs.slice(before.length);
    const chess = replay([...TRUNK, ...before]);
    const oppSan = playUci(chess, opp).san;
    const learnSan = learn ? playUci(chess, learn).san : null;
    built[d.id] = {
      id: d.id,
      parentId: parent.id,
      depth: parent.depth + 1,
      ply: TRUNK.length + segs.length,
      fen: chess.fen(),
      opponentMove: { san: oppSan, uci: opp, share: d.share, games: d.games },
      learnerMove: learn ? { san: learnSan!, uci: learn, games: Math.round(d.games * 0.6) } : null,
      pathShare: parent.pathShare * d.share,
      games: d.games,
      opening: parent.opening,
      children: d.children,
    };
  }
  const nodes: Record<string, TreeNode> = {};
  for (const id of order ?? Object.keys(built)) nodes[id] = built[id];
  if (Object.keys(nodes).length !== Object.keys(built).length) throw new Error('fixture bug: order');
  return { bandId: '1400-1800', label: '1400–1800', ratings: [1400, 1600], rootId: 'root', nodes };
}

// Root children in `children` order R1, R2, R3 (which is NOT alphabetical: f8c5… < g8f6… < h7h6).
const R1 = 'g8f6.d2d3'; //                3…Nf6 4.d3, share .5
const R1b = 'g8f6.d2d3.f8e7.b1c3'; //     4…Be7 5.Nc3, share .5  → pathShare .25   (R1's first child)
const R1a = 'g8f6.d2d3.f8c5.c2c3'; //     4…Bc5 5.c3,  share .25 → pathShare .125
const R2 = 'f8c5.c2c3'; //                3…Bc5 4.c3, share .25
const R2a = 'f8c5.c2c3.g8f6'; //          4…Nf6 (learnerMove null), share .5 → pathShare .125
const R3 = 'h7h6'; //                     3…h6 (learnerMove null), leaf at depth 1, pathShare .125

const DEFS: Def[] = [
  { id: R1, share: 0.5, games: 5000, children: [R1b, R1a] },
  { id: R1b, share: 0.5, games: 2500, children: [] },
  { id: R1a, share: 0.25, games: 1250, children: [] },
  { id: R2, share: 0.25, games: 2500, children: [R2a] },
  { id: R2a, share: 0.5, games: 1250, children: [] },
  { id: R3, share: 0.125, games: 1250, children: [] },
];
// Insertion order chosen so Object.values() leaf order (R3, R2a, R1a, R1b) differs from DFS order.
const ORDER = ['root', R3, R2, R2a, R1, R1a, R1b];
const mkBand = () => buildBand([R1, R2, R3], DEFS, ORDER);
const BAND = mkBand();

/** Root with no children: the only "line" is the trunk itself. */
const BARE = buildBand([], []);

// DFS leaves in children order: R1b .25, R1a .125, R2a .125, R3 .125 → S = .625 (≠ 1, so a missing
// normalisation is detectable). Normalised cumulative: R1b .4, R1a .6, R2a .8, R3 1.0.
// (BFS would give R3 first; alphabetical would give R2a first.)
const LEAVES = [
  { leafId: R1b, rootChildId: R1, weight: 0.25 },
  { leafId: R1a, rootChildId: R1, weight: 0.125 },
  { leafId: R2a, rootChildId: R2, weight: 0.125 },
  { leafId: R3, rootChildId: R3, weight: 0.125 },
];

const BAND_ID: BandId = '1400-1800';

const fixed = (v: number) => vi.fn<Rng>(() => v);
const noRng = () => vi.fn<Rng>(() => 0);

function session(over: Partial<PracticeSession> = {}): PracticeSession {
  return {
    bandId: BAND_ID,
    lineNo: 0,
    done: 0,
    clean: 0,
    roundDone: [],
    retry: [],
    sinceRetry: 0,
    current: null,
    ...over,
  };
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

const sorted = (xs: readonly string[]) => [...xs].sort();

// ---------------------------------------------------------------------------
// newSession
// ---------------------------------------------------------------------------

describe('newSession', () => {
  it('zero counters, empty round and retry queue, no current line', () => {
    const s = newSession('1400-1800');
    expect(s.bandId).toBe('1400-1800');
    expect(s.lineNo).toBe(0);
    expect(s.done).toBe(0);
    expect(s.clean).toBe(0);
    expect(s.roundDone).toEqual([]);
    expect(s.retry).toEqual([]);
    expect(Number.isFinite(s.sinceRetry)).toBe(true);
    expect(s.current).toBeNull();
  });

  it('keeps the band id it was given', () => {
    expect(newSession('u1400').bandId).toBe('u1400');
    expect(newSession('1800plus').bandId).toBe('1800plus');
  });

  it('returns independent objects (no shared arrays between sessions)', () => {
    const a = newSession('u1400');
    const b = newSession('u1400');
    expect(a).not.toBe(b);
    expect(a.roundDone).not.toBe(b.roundDone);
    expect(a.retry).not.toBe(b.retry);
  });
});

// ---------------------------------------------------------------------------
// leavesOf
// ---------------------------------------------------------------------------

describe('leavesOf', () => {
  it('every childless node, depth-first in children order, weight = pathShare, rootChildId = depth-1 ancestor', () => {
    expect(leavesOf(BAND)).toEqual(LEAVES);
  });

  it('a depth-1 leaf is its own root child', () => {
    const r3 = leavesOf(BAND).find((l) => l.leafId === R3);
    expect(r3).toEqual({ leafId: R3, rootChildId: R3, weight: 0.125 });
  });

  it('never lists the root or an inner node when the root has children', () => {
    const ids = leavesOf(BAND).map((l) => l.leafId);
    expect(ids).not.toContain('root');
    expect(ids).not.toContain(R1);
    expect(ids).not.toContain(R2);
  });

  it('does not depend on the key order of band.nodes', () => {
    const insertionOrdered = buildBand([R1, R2, R3], DEFS); // parent-first insertion
    expect(leavesOf(insertionOrdered)).toEqual(LEAVES);
  });

  it("root-only band → [{ leafId: 'root', rootChildId: null, weight: 1 }]", () => {
    expect(leavesOf(BARE)).toEqual([{ leafId: 'root', rootChildId: null, weight: 1 }]);
  });
});

// ---------------------------------------------------------------------------
// pickLine
// ---------------------------------------------------------------------------

describe('pickLine: weighted pick over leaves (one rng() call, cumulative as in drill.ts)', () => {
  // r = rng() * S; first leaf whose cumulative weight is > r. Normalised cumulative: .4 / .6 / .8 / 1.0.
  // 0.3 separates weighted (R1b) from uniform and from un-normalised picks (both R1a); 0.5 → R1a
  // (uniform: R2a; un-normalised: R3); 0.78 → R2a (uniform: R3).
  it.each([
    [0, R1b],
    [0.3, R1b],
    [0.5, R1a],
    [0.7, R2a],
    [0.78, R2a],
    [0.9, R3],
    [0.999, R3],
  ] as const)('rng %s → %s', (v, leaf) => {
    const rng = fixed(v);
    const { session: s, leafId } = pickLine(newSession(BAND_ID), BAND, rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(leafId).toBe(leaf);
    expect(s.current).toEqual({
      leafId: leaf,
      rootChildId: LEAVES.find((l) => l.leafId === leaf)!.rootChildId,
      slips: 0,
    });
  });

  it('lineNo + 1 and sinceRetry + 1; done, clean, retry, roundDone and bandId unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, roundDone: [R3], retry: [R2a], sinceRetry: 0 });
    const { session: s } = pickLine(before, BAND, fixed(0));
    expect(s.lineNo).toBe(5);
    expect(s.sinceRetry).toBe(1);
    expect(s.done).toBe(3);
    expect(s.clean).toBe(2);
    expect(s.retry).toEqual([R2a]);
    expect(s.roundDone).toEqual([R3]);
    expect(s.bandId).toBe(BAND_ID);
  });

  it('replaces any previous current line, with slips reset to 0', () => {
    const before = session({ lineNo: 1, current: { leafId: R3, rootChildId: R3, slips: 4 } });
    const { session: s, leafId } = pickLine(before, BAND, fixed(0));
    expect(leafId).toBe(R1b);
    expect(s.current).toEqual({ leafId: R1b, rootChildId: R1, slips: 0 });
  });

  it('the returned leafId is always session.current.leafId', () => {
    for (const v of [0, 0.25, 0.5, 0.75, 0.99]) {
      const { session: s, leafId } = pickLine(newSession(BAND_ID), BAND, fixed(v));
      expect(s.current?.leafId).toBe(leafId);
    }
  });

  it('with mulberry32 the frequencies follow the weights (≈ .4 / .2 / .2 / .2)', () => {
    const rng = mulberry32(1234);
    const counts: Record<string, number> = { [R1b]: 0, [R1a]: 0, [R2a]: 0, [R3]: 0 };
    const N = 20000;
    for (let i = 0; i < N; i++) counts[pickLine(newSession(BAND_ID), BAND, rng).leafId]++;
    expect(counts[R1b] / N).toBeCloseTo(0.4, 1);
    expect(counts[R1a] / N).toBeCloseTo(0.2, 1);
    expect(counts[R2a] / N).toBeCloseTo(0.2, 1);
    expect(counts[R3] / N).toBeCloseTo(0.2, 1);
  });
});

describe('pickLine: round preference', () => {
  it('never picks a leaf under a root child already done this round', () => {
    for (let i = 0; i < 100; i++) {
      const rng = fixed(i / 100);
      const { leafId, session: s } = pickLine(session({ roundDone: [R1] }), BAND, rng);
      expect([R2a, R3]).toContain(leafId);
      expect(s.current?.rootChildId).not.toBe(R1);
      expect(rng).toHaveBeenCalledTimes(1);
    }
  });

  // roundDone [R3] → candidates R1b .25, R1a .125, R2a .125; S = .5; normalised cumulative .5 / .75 / 1.
  // 0.45 → R1b (uniform: R1a; weighting by the full S = .625 instead of the candidates' .5: R1a).
  it.each([
    [0, R1b],
    [0.45, R1b],
    [0.6, R1a],
    [0.8, R2a],
    [0.999, R2a],
  ] as const)('weights renormalise over the remaining candidates: rng %s → %s', (v, leaf) => {
    const rng = fixed(v);
    const { leafId } = pickLine(session({ roundDone: [R3] }), BAND, rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(leafId).toBe(leaf);
  });

  it('only one root child left → always its leaf', () => {
    for (let i = 0; i < 100; i++) {
      const { leafId, session: s } = pickLine(session({ roundDone: [R3, R1] }), BAND, fixed(i / 100));
      expect(leafId).toBe(R2a);
      expect(s.current).toEqual({ leafId: R2a, rootChildId: R2, slips: 0 });
      expect(s.roundDone).toEqual([R3, R1]); // not all done → no reset
    }
  });

  it('all root children done → roundDone resets to [] and every leaf is a candidate again', () => {
    const rng = fixed(0.5);
    const before = session({ lineNo: 3, done: 3, clean: 3, roundDone: [R3, R1, R2], sinceRetry: 3 });
    const { session: s, leafId } = pickLine(before, BAND, rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(s.roundDone).toEqual([]);
    expect(leafId).toBe(R1a); // rng .5 over all four leaves (see the weighted table)
    expect(s.current).toEqual({ leafId: R1a, rootChildId: R1, slips: 0 });
    expect(s.lineNo).toBe(4);
    expect(s.done).toBe(3);
    expect(s.clean).toBe(3);
  });

  it('reset picks by the full weights (rng 0 → first DFS leaf, rng .999 → last)', () => {
    const all = session({ roundDone: [R1, R2, R3] });
    expect(pickLine(all, BAND, fixed(0)).leafId).toBe(R1b);
    expect(pickLine(all, BAND, fixed(0.999)).leafId).toBe(R3);
  });
});

describe('pickLine: retry queue', () => {
  it('sinceRetry ≥ 2 → serves retry[0] without calling rng; retry itself is not shifted by picking', () => {
    for (const since of [2, 3, 10]) {
      const rng = noRng();
      const before = session({ lineNo: 6, retry: [R2a, R3], sinceRetry: since });
      const { session: s, leafId } = pickLine(before, BAND, rng);
      expect(rng).not.toHaveBeenCalled();
      expect(leafId).toBe(R2a);
      expect(s.current).toEqual({ leafId: R2a, rootChildId: R2, slips: 0 });
      expect(s.retry).toEqual([R2a, R3]);
      expect(s.lineNo).toBe(7);
      expect(s.sinceRetry).toBe(since + 1);
    }
  });

  it('sinceRetry 0 or 1 → the retry waits; a weighted pick is made (one rng call)', () => {
    for (const since of [0, 1]) {
      const rng = fixed(0.999);
      const { session: s, leafId } = pickLine(session({ retry: [R1b], sinceRetry: since }), BAND, rng);
      expect(rng).toHaveBeenCalledTimes(1);
      expect(leafId).toBe(R3);
      expect(s.retry).toEqual([R1b]);
      expect(s.sinceRetry).toBe(since + 1);
    }
  });

  it('FIFO: the oldest queued leaf is served first', () => {
    const { leafId } = pickLine(session({ retry: [R3, R1b, R2a], sinceRetry: 2 }), BAND, noRng());
    expect(leafId).toBe(R3);
  });

  it('a retry is served even when its root child is already done this round (and the round is not reset)', () => {
    const rng = noRng();
    const before = session({ roundDone: [R1, R2, R3], retry: [R1a], sinceRetry: 2 });
    const { session: s, leafId } = pickLine(before, BAND, rng);
    expect(rng).not.toHaveBeenCalled();
    expect(leafId).toBe(R1a);
    expect(s.current).toEqual({ leafId: R1a, rootChildId: R1, slips: 0 });
    expect(sorted(s.roundDone)).toEqual(sorted([R1, R2, R3]));
  });

  it('empty retry queue with a large sinceRetry → weighted pick', () => {
    const rng = fixed(0);
    const { leafId } = pickLine(session({ retry: [], sinceRetry: 50 }), BAND, rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(leafId).toBe(R1b);
  });
});

// ---------------------------------------------------------------------------
// recordSlip
// ---------------------------------------------------------------------------

describe('recordSlip', () => {
  it('current.slips + 1 each call; nothing else changes', () => {
    const s0 = session({ lineNo: 2, done: 1, clean: 1, roundDone: [R3], retry: [R2a], sinceRetry: 1,
      current: { leafId: R1b, rootChildId: R1, slips: 0 } });
    const s1 = recordSlip(s0);
    expect(s1).toEqual({ ...s0, current: { leafId: R1b, rootChildId: R1, slips: 1 } });
    const s2 = recordSlip(s1);
    expect(s2).toEqual({ ...s0, current: { leafId: R1b, rootChildId: R1, slips: 2 } });
    expect(s0.current?.slips).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// completeLine
// ---------------------------------------------------------------------------

describe('completeLine', () => {
  const base = (over: Partial<PracticeSession> = {}) =>
    session({ lineNo: 3, done: 2, clean: 1, roundDone: [R3], retry: [], sinceRetry: 5, ...over });

  it('clean line: done + 1, clean + 1, root child added to roundDone, retry and sinceRetry untouched', () => {
    const s = completeLine(base({ current: { leafId: R1b, rootChildId: R1, slips: 0 } }), BAND);
    expect(s.done).toBe(3);
    expect(s.clean).toBe(2);
    expect(sorted(s.roundDone)).toEqual(sorted([R3, R1]));
    expect(s.retry).toEqual([]);
    expect(s.sinceRetry).toBe(5);
    expect(s.lineNo).toBe(3);
    expect(s.bandId).toBe(BAND_ID);
  });

  it('roundDone is deduplicated', () => {
    const s = completeLine(base({ roundDone: [R1, R3], current: { leafId: R1a, rootChildId: R1, slips: 0 } }), BAND);
    expect(sorted(s.roundDone)).toEqual(sorted([R1, R3]));
    expect(s.roundDone).toHaveLength(2);
  });

  it('1 slip: done + 1, clean unchanged, leaf pushed to retry, sinceRetry = 0', () => {
    const s = completeLine(base({ current: { leafId: R2a, rootChildId: R2, slips: 1 } }), BAND);
    expect(s.done).toBe(3);
    expect(s.clean).toBe(1);
    expect(s.retry).toEqual([R2a]);
    expect(s.sinceRetry).toBe(0);
    expect(sorted(s.roundDone)).toEqual(sorted([R3, R2])); // a slipped line still counts for the round
  });

  it('several slips push the leaf once', () => {
    const s = completeLine(base({ retry: [R3], current: { leafId: R2a, rootChildId: R2, slips: 3 } }), BAND);
    expect(s.retry).toEqual([R3, R2a]);
    expect(s.clean).toBe(1);
    expect(s.sinceRetry).toBe(0);
  });

  it('completing retry[0] clean shifts it off the queue', () => {
    const s = completeLine(base({ retry: [R2a, R3], current: { leafId: R2a, rootChildId: R2, slips: 0 } }), BAND);
    expect(s.retry).toEqual([R3]);
    expect(s.clean).toBe(2);
    expect(s.sinceRetry).toBe(5);
  });

  it('completing retry[0] with slips shifts it and re-queues it at the back', () => {
    const s = completeLine(base({ retry: [R2a, R3], current: { leafId: R2a, rootChildId: R2, slips: 1 } }), BAND);
    expect(s.retry).toEqual([R3, R2a]);
    expect(s.sinceRetry).toBe(0);
  });

  it('completing a leaf that is queued but not retry[0] leaves the queue alone when clean', () => {
    const s = completeLine(base({ retry: [R3, R2a], current: { leafId: R2a, rootChildId: R2, slips: 0 } }), BAND);
    expect(s.retry).toEqual([R3, R2a]);
  });

  it("root-only band (rootChildId null): roundDone unchanged, counters still count", () => {
    const before = session({ lineNo: 1, current: { leafId: 'root', rootChildId: null, slips: 0 } });
    const s = completeLine(before, BARE);
    expect(s.roundDone).toEqual([]);
    expect(s.done).toBe(1);
    expect(s.clean).toBe(1);

    const slipped = completeLine(session({ lineNo: 1, current: { leafId: 'root', rootChildId: null, slips: 2 } }), BARE);
    expect(slipped.roundDone).toEqual([]);
    expect(slipped.done).toBe(1);
    expect(slipped.clean).toBe(0);
    expect(slipped.retry).toEqual(['root']);
    expect(slipped.sinceRetry).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// skipLine
// ---------------------------------------------------------------------------

describe('skipLine', () => {
  it('current → null; every counter, the round and the retry queue are unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, roundDone: [R1], retry: [R3], sinceRetry: 1,
      current: { leafId: R2a, rootChildId: R2, slips: 2 } });
    expect(skipLine(before)).toEqual({ ...before, current: null });
  });

  it('a skipped retry stays queued and is served again by the next pick', () => {
    let s = session({ retry: [R2a], sinceRetry: 2 });
    const first = pickLine(s, BAND, noRng());
    expect(first.leafId).toBe(R2a);
    s = skipLine(first.session);
    expect(s.retry).toEqual([R2a]);
    const rng = noRng();
    const again = pickLine(s, BAND, rng);
    expect(again.leafId).toBe(R2a);
    expect(rng).not.toHaveBeenCalled();
    expect(again.session.lineNo).toBe(2);
    expect(again.session.done).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// accuracy
// ---------------------------------------------------------------------------

describe('accuracy', () => {
  it("'—' (em dash) before the first completed line", () => {
    expect(accuracy(newSession(BAND_ID))).toBe('—');
    expect(accuracy(session({ lineNo: 5, done: 0, clean: 0 }))).toBe('—');
  });

  it.each([
    [1, 1, '100%'],
    [0, 1, '0%'],
    [2, 3, '67%'],
    [1, 3, '33%'],
    [1, 8, '13%'], // 12.5 rounds half up
    [5, 8, '63%'], // 62.5
    [3, 4, '75%'],
    [7, 9, '78%'],
  ] as const)('clean %i / done %i → %s', (clean, done, pct) => {
    expect(accuracy(session({ done, clean }))).toBe(pct);
  });
});

// ---------------------------------------------------------------------------
// roundSegments
// ---------------------------------------------------------------------------

describe('roundSegments', () => {
  it('one pending segment per root child, in children order, for a fresh session', () => {
    expect(roundSegments(newSession(BAND_ID), BAND)).toEqual([
      { id: R1, state: 'pending' },
      { id: R2, state: 'pending' },
      { id: R3, state: 'pending' },
    ]);
  });

  it('done / current / pending', () => {
    const s = session({ roundDone: [R2], current: { leafId: R1a, rootChildId: R1, slips: 1 } });
    expect(roundSegments(s, BAND)).toEqual([
      { id: R1, state: 'current' },
      { id: R2, state: 'done' },
      { id: R3, state: 'pending' },
    ]);
  });

  it("the current line's segment is 'current' even if already done this round", () => {
    const s = session({ roundDone: [R3, R1], current: { leafId: R1b, rootChildId: R1, slips: 0 } });
    expect(roundSegments(s, BAND)).toEqual([
      { id: R1, state: 'current' },
      { id: R2, state: 'pending' },
      { id: R3, state: 'done' },
    ]);
  });

  it('no current line → only done and pending; order follows children, not roundDone', () => {
    const s = session({ roundDone: [R3, R1] });
    expect(roundSegments(s, BAND)).toEqual([
      { id: R1, state: 'done' },
      { id: R2, state: 'pending' },
      { id: R3, state: 'done' },
    ]);
  });

  it('root-only band → []', () => {
    expect(roundSegments(newSession(BAND_ID), BARE)).toEqual([]);
    const s = session({ current: { leafId: 'root', rootChildId: null, slips: 0 } });
    expect(roundSegments(s, BARE)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// A whole session, function by function
// ---------------------------------------------------------------------------

describe('session flow: a slipped line comes back after 2 other lines', () => {
  it('pick → slip → complete, two clean lines, then the retry, then a new round', () => {
    const rng = vi.fn<Rng>(() => 0); // always the first candidate in DFS order
    let s = newSession(BAND_ID);

    // Line 1: R1b, one slip → queued.
    let p = pickLine(s, BAND, rng);
    expect(p.leafId).toBe(R1b);
    s = completeLine(recordSlip(p.session), BAND);
    expect(s).toMatchObject({ lineNo: 1, done: 1, clean: 0, retry: [R1b], sinceRetry: 0 });
    expect(rng).toHaveBeenCalledTimes(1);

    // Line 2: retry waits (sinceRetry 0); R1 is done → R2a.
    p = pickLine(s, BAND, rng);
    expect(p.leafId).toBe(R2a);
    expect(rng).toHaveBeenCalledTimes(2);
    s = completeLine(p.session, BAND);
    expect(s).toMatchObject({ lineNo: 2, done: 2, clean: 1, retry: [R1b], sinceRetry: 1 });

    // Line 3: retry still waits (sinceRetry 1); R1, R2 done → R3.
    p = pickLine(s, BAND, rng);
    expect(p.leafId).toBe(R3);
    expect(rng).toHaveBeenCalledTimes(3);
    s = completeLine(p.session, BAND);
    expect(s).toMatchObject({ lineNo: 3, done: 3, clean: 2, retry: [R1b], sinceRetry: 2 });
    expect(sorted(s.roundDone)).toEqual(sorted([R1, R2, R3]));

    // Line 4: sinceRetry 2 → the retry, no rng.
    p = pickLine(s, BAND, rng);
    expect(p.leafId).toBe(R1b);
    expect(rng).toHaveBeenCalledTimes(3);
    expect(roundSegments(p.session, BAND)).toEqual([
      { id: R1, state: 'current' },
      { id: R2, state: 'done' },
      { id: R3, state: 'done' },
    ]);
    s = completeLine(p.session, BAND);
    expect(s).toMatchObject({ lineNo: 4, done: 4, clean: 3, retry: [] });
    expect(accuracy(s)).toBe('75%');

    // Line 5: every root child done → new round.
    p = pickLine(s, BAND, rng);
    expect(rng).toHaveBeenCalledTimes(4);
    expect(p.leafId).toBe(R1b);
    expect(p.session.roundDone).toEqual([]);
    expect(p.session.lineNo).toBe(5);

    // Skip line 5, pick line 6: line number moves, nothing else.
    s = skipLine(p.session);
    p = pickLine(s, BAND, rng);
    expect(p.session).toMatchObject({ lineNo: 6, done: 4, clean: 3, retry: [] });
  });
});

// ---------------------------------------------------------------------------
// Immutability
// ---------------------------------------------------------------------------

describe('immutability: deep-frozen inputs are never mutated', () => {
  it('every function on frozen sessions and a frozen band', () => {
    const band = deepFreeze(mkBand());
    const bandSnap = structuredClone(band);
    const inputs = [
      session(),
      session({ roundDone: [R1, R2, R3], sinceRetry: 1 }), // reset path
      session({ retry: [R2a, R3], sinceRetry: 2 }), // retry path
      session({ roundDone: [R3], retry: [R2a], current: { leafId: R2a, rootChildId: R2, slips: 0 } }), // shift
      session({ retry: [R3], current: { leafId: R1b, rootChildId: R1, slips: 2 } }), // push
    ].map((s) => deepFreeze(s));
    const snaps = inputs.map((s) => structuredClone(s));

    for (const s of inputs) {
      leavesOf(band);
      const p = pickLine(s, band, () => 0.5);
      expect(p.session).not.toBe(s);
      expect(recordSlip(p.session)).not.toBe(p.session);
      if (s.current) {
        expect(recordSlip(s)).not.toBe(s);
        expect(completeLine(s, band)).not.toBe(s);
      }
      skipLine(s);
      accuracy(s);
      roundSegments(s, band);
    }

    expect(band).toEqual(bandSnap);
    inputs.forEach((s, i) => expect(s).toEqual(snaps[i]));
  });

  it('a frozen root-only band', () => {
    const bare = deepFreeze(buildBand([], []));
    const snap = structuredClone(bare);
    const s = deepFreeze(session());
    const p = pickLine(s, bare, () => 0.3);
    expect(p.leafId).toBe('root');
    expect(p.session.current).toEqual({ leafId: 'root', rootChildId: null, slips: 0 });
    completeLine(deepFreeze(recordSlip(p.session)), bare);
    roundSegments(s, bare);
    leavesOf(bare);
    expect(bare).toEqual(snap);
  });
});

// ---------------------------------------------------------------------------
// Smoke: the real Italian 1400–1800 band
// ---------------------------------------------------------------------------

describe('smoke: real Italian 1400–1800 band', () => {
  const tree = JSON.parse(
    readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8'),
  ) as OpeningTree;
  const band = tree.bands.find((b) => b.bandId === '1400-1800')!;
  const root = band.nodes.root;

  /** Independent DFS over `children`, collecting childless nodes. */
  const dfsLeaves: string[] = [];
  (function dfs(id: string) {
    const n = band.nodes[id];
    if (n.children.length === 0) dfsLeaves.push(id);
    n.children.forEach(dfs);
  })('root');

  const rootChildOf = (id: string): string => {
    let n = band.nodes[id];
    while (n.parentId !== 'root') n = band.nodes[n.parentId!];
    return n.id;
  };

  it('fixture sanity: the band has several root replies and leaves', () => {
    expect(root.children.length).toBeGreaterThanOrEqual(2);
    expect(dfsLeaves.length).toBeGreaterThan(root.children.length);
  });

  it('leavesOf = every childless node in DFS order, weight = pathShare, rootChildId = depth-1 ancestor', () => {
    const leaves = leavesOf(band);
    expect(leaves.map((l) => l.leafId)).toEqual(dfsLeaves);
    for (const l of leaves) {
      expect(l.weight).toBe(band.nodes[l.leafId].pathShare);
      expect(l.rootChildId).toBe(rootChildOf(l.leafId));
      expect(root.children).toContain(l.rootChildId);
    }
  });

  it('a clean round visits every root reply exactly once, then resets', () => {
    const rng = mulberry32(2026);
    let s = newSession('1400-1800');
    expect(roundSegments(s, band).map((g) => g.id)).toEqual(root.children);
    expect(roundSegments(s, band).every((g) => g.state === 'pending')).toBe(true);

    const seen: (string | null)[] = [];
    for (let i = 0; i < root.children.length; i++) {
      const p = pickLine(s, band, rng);
      seen.push(p.session.current!.rootChildId);
      const segs = roundSegments(p.session, band);
      expect(segs.filter((g) => g.state === 'current')).toHaveLength(1);
      expect(segs.filter((g) => g.state === 'done')).toHaveLength(i);
      s = completeLine(p.session, band);
    }
    expect(sorted(seen as string[])).toEqual(sorted(root.children));
    expect(sorted(s.roundDone)).toEqual(sorted(root.children));
    expect(s.done).toBe(root.children.length);
    expect(accuracy(s)).toBe('100%');

    const next = pickLine(s, band, rng);
    expect(next.session.roundDone).toEqual([]);
    expect(next.session.lineNo).toBe(root.children.length + 1);
  });

  it('every leaf from leavesOf is a valid drill target that plays out to that leaf without rng', () => {
    for (const { leafId } of leavesOf(band)) {
      const rng = vi.fn<Rng>(() => 0.999);
      let d: DrillState = startDrill(tree, band, leafId);
      for (let step = 0; step < 80 && d.status !== 'complete'; step++) {
        d = d.status === 'your-move' ? submitMove(d, expectedMove(d)!) : playOpponentMove(d, rng);
      }
      expect(d.status).toBe('complete');
      expect(d.nodeId).toBe(leafId);
      expect(d.fen).toBe(band.nodes[leafId].fen);
      expect(rng).not.toHaveBeenCalled();
    }
  });
});

// ---------------------------------------------------------------------------
// Spec §8.17 edge cases
// ---------------------------------------------------------------------------

describe('§8.17: completeLine clears current; null-current no-ops; retry dedup', () => {
  it('completeLine sets current to null (clean, slipped, and root-only)', () => {
    const clean = completeLine(session({ lineNo: 1, current: { leafId: R1b, rootChildId: R1, slips: 0 } }), BAND);
    expect(clean.current).toBeNull();
    const slipped = completeLine(session({ lineNo: 1, current: { leafId: R2a, rootChildId: R2, slips: 2 } }), BAND);
    expect(slipped.current).toBeNull();
    const bare = completeLine(session({ lineNo: 1, current: { leafId: 'root', rootChildId: null, slips: 0 } }), BARE);
    expect(bare.current).toBeNull();
  });

  it("right after completing, the line's segment reads 'done' (no current overrides it)", () => {
    const p = pickLine(newSession(BAND_ID), BAND, fixed(0.999)); // → R3
    const s = completeLine(p.session, BAND);
    expect(roundSegments(s, BAND)).toEqual([
      { id: R1, state: 'pending' },
      { id: R2, state: 'pending' },
      { id: R3, state: 'done' },
    ]);
  });

  it('recordSlip with no current line returns the same state', () => {
    const s = deepFreeze(session({ lineNo: 2, done: 1, clean: 1, roundDone: [R3], retry: [R2a] }));
    expect(recordSlip(s)).toBe(s);
    const fresh = newSession(BAND_ID);
    expect(recordSlip(fresh)).toBe(fresh);
  });

  it('completeLine with no current line returns the same state (counters untouched)', () => {
    const s = deepFreeze(session({ lineNo: 2, done: 1, clean: 1, roundDone: [R3], retry: [R2a], sinceRetry: 4 }));
    expect(completeLine(s, BAND)).toBe(s);
    const completed = completeLine(session({ lineNo: 1, current: { leafId: R3, rootChildId: R3, slips: 0 } }), BAND);
    expect(completeLine(completed, BAND)).toBe(completed); // a double complete does not count twice
    expect(completed.done).toBe(1);
  });

  it('a slipped leaf already queued (not at retry[0]) is not pushed again', () => {
    const s = completeLine(
      session({ lineNo: 5, done: 4, clean: 2, retry: [R3, R2a], sinceRetry: 1,
        current: { leafId: R2a, rootChildId: R2, slips: 1 } }),
      BAND,
    );
    expect(s.retry).toEqual([R3, R2a]);
    expect(s.done).toBe(5);
    expect(s.clean).toBe(2);
  });

  it('a slipped leaf already queued twice over a session stays queued once', () => {
    let s = session({ retry: [R1b], sinceRetry: 0 });
    // R1b picked by weight (retry not yet due) and slipped again → still one entry...
    s = completeLine(recordSlip(pickLine(s, BAND, fixed(0)).session), BAND);
    expect(s.retry.filter((id) => id === R1b)).toHaveLength(1);
  });
});
