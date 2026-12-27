/// <reference types="node" />
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  chooseLine,
  finishLine,
  linesOf,
  newSession,
  noteReview,
  pickLine,
  recordSlip,
  reviewAnyway,
  setScope,
  skipLine,
} from './session';
import type { PracticeSession } from './session';
import { completePlanned, nextPlanned, planEnd, planLines, planScore, startPlan } from './plan';
import { expectedMove, mulberry32, playOpponentMove, startDrill, submitMove } from '../drill';
import type { DrillState, Rng } from '../drill';
import { SPEEDS, TREE_PARAMS } from '../openings';
import { emptyProgress, recordReview, setChapter } from '../progress/progress';
import type { Progress } from '../progress/progress';
import { lineMoves } from '../tree/format';
import { oneTree } from '../tree/types';
import type { BandTree, OpeningTree, TreeNode } from '../tree/types';
import { chaptersOf } from './chapters';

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
  return { bandId: 'all', label: 'All ratings', ratings: [1400, 1600], rootId: 'root', nodes };
}

function treeOf(band: BandTree): OpeningTree {
  return {
    openingId: 'italian',
    name: 'Italian Game',
    learner: 'white',
    trunk: TRUNK,
    trunkSan: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
    speeds: SPEEDS,
    params: TREE_PARAMS,
    generatedAt: '2026-10-05T00:00:00.000Z',
    bands: [band],
  };
}

const R1 = 'g8f6.d2d3'; //                3…Nf6 4.d3, share .5
const R1b = 'g8f6.d2d3.f8e7.b1c3'; //     4…Be7 5.Nc3, share .5  → pathShare .25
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
const ORDER = ['root', R3, R2, R2a, R1, R1a, R1b];
const mkBand = () => buildBand([R1, R2, R3], DEFS, ORDER);
const BAND = mkBand();
const TREE = treeOf(BAND);

const BARE = buildBand([], []);
const BARE_TREE = treeOf(BARE);

const keyAfter = (before: string[], uci: string): string =>
  `${replay(before).fen().split(' ').slice(0, 4).join(' ')}|${uci}`;

const E4 = keyAfter([], 'e2e4');
const NF3 = keyAfter(['e2e4', 'e7e5'], 'g1f3');
const BC4 = keyAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'f1c4');
const D3 = keyAfter([...TRUNK, 'g8f6'], 'd2d3');
const NC3 = keyAfter([...TRUNK, 'g8f6', 'd2d3', 'f8e7'], 'b1c3');
const C3_R1A = keyAfter([...TRUNK, 'g8f6', 'd2d3', 'f8c5'], 'c2c3');
const C3_R2 = keyAfter([...TRUNK, 'f8c5'], 'c2c3');
const ALL_KEYS = [E4, NF3, BC4, D3, NC3, C3_R1A, C3_R2];

const LINES = [
  { leafId: R1b, weight: 0.25, keys: [E4, NF3, BC4, D3, NC3], shares: [1, 1, 1, 0.5, 0.25] },
  { leafId: R1a, weight: 0.125, keys: [E4, NF3, BC4, D3, C3_R1A], shares: [1, 1, 1, 0.5, 0.125] },
  { leafId: R2a, weight: 0.125, keys: [E4, NF3, BC4, C3_R2], shares: [1, 1, 1, 0.25] },
  { leafId: R3, weight: 0.125, keys: [E4, NF3, BC4], shares: [1, 1, 1] },
];

const NOW = new Date(2026, 9, 5, 10, 0).getTime();
const TODAY = '2026-10-05';
const YESTERDAY = '2026-10-04';
const TOMORROW = '2026-10-06';
const LATER = '2026-11-01';

function progressWith(moves: Record<string, { due: string; state?: 'learning' | 'known' }>): Progress {
  const p = emptyProgress();
  for (const [key, { due, state = 'known' }] of Object.entries(moves)) {
    p.moves[key] = { state, clean: state === 'known' ? 3 : 1, due, last: NOW - 86_400_000 };
  }
  return p;
}

const allKnown = (...dueKeys: string[]): Progress =>
  progressWith(Object.fromEntries(ALL_KEYS.map((k) => [k, { due: dueKeys.includes(k) ? TODAY : LATER }])));

const introducedElsewhere = (n: number): string[] => Array.from({ length: n }, (_, i) => `elsewhere-${i}`);

const afterR1b = (): Progress =>
  progressWith(Object.fromEntries([E4, NF3, BC4, D3, NC3].map((k) => [k, { due: TOMORROW, state: 'learning' as const }])));

const fixed = (v: number) => vi.fn<Rng>(() => v);
const noRng = () => vi.fn<Rng>(() => 0);

function session(over: Partial<PracticeSession> = {}): PracticeSession {
  return {
    lineNo: 0,
    done: 0,
    clean: 0,
    introduced: [],
    skipped: [],
    reviewAnyway: false,
    stop: null,
    current: null,
    plan: [],
    settled: [],
    played: [],
    lastLine: null,
    scopeNodeId: null,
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

// ---------------------------------------------------------------------------
// newSession & setScope
// ---------------------------------------------------------------------------

describe('newSession and setScope', () => {
  it('starts with zero counters, empty skips/plan/settled, no stop, and optional scopeNodeId', () => {
    const s = newSession();
    expect(s.lineNo).toBe(0);
    expect(s.done).toBe(0);
    expect(s.clean).toBe(0);
    expect(s.introduced).toEqual([]);
    expect(s.skipped).toEqual([]);
    expect(s.reviewAnyway).toBe(false);
    expect(s.stop).toBeNull();
    expect(s.current).toBeNull();
    expect(s.plan).toEqual([]);
    expect(s.settled).toEqual([]);
    expect(s.scopeNodeId).toBeNull();
    expect(newSession(R1).scopeNodeId).toBe(R1);
  });

  it('setScope updates scopeNodeId and turns off reviewAnyway', () => {
    const s = setScope(reviewAnyway(newSession()), R1);
    expect(s.scopeNodeId).toBe(R1);
    expect(s.reviewAnyway).toBe(false);
    expect(setScope(s, null).scopeNodeId).toBeNull();
  });

  it('returns independent objects (no shared arrays between sessions)', () => {
    const a = newSession();
    const b = newSession();
    expect(a).not.toBe(b);
    expect(a.introduced).not.toBe(b.introduced);
    expect(a.skipped).not.toBe(b.skipped);
  });
});

// ---------------------------------------------------------------------------
// linesOf
// ---------------------------------------------------------------------------

describe('linesOf', () => {
  it('every childless node, depth-first in children order, weight = pathShare, with the keys and node shares', () => {
    expect(linesOf(TREE)).toEqual(LINES);
  });

  it('does not depend on the key order of band.nodes', () => {
    const insertionOrdered = buildBand([R1, R2, R3], DEFS);
    expect(linesOf(treeOf(insertionOrdered))).toEqual(LINES);
  });

  it('never lists the root or an inner node when the root has children', () => {
    const ids = linesOf(TREE).map((l) => l.leafId);
    expect(ids).not.toContain('root');
    expect(ids).not.toContain(R1);
    expect(ids).not.toContain(R2);
  });

  it("root-only band → one line, 'root', weight 1, the trunk's moves of yours (share 1 each)", () => {
    expect(linesOf(BARE_TREE)).toEqual([{ leafId: 'root', weight: 1, keys: [E4, NF3, BC4], shares: [1, 1, 1] }]);
  });

  it("a Black tree: your moves are the trunk's odd plies and the learner moves", () => {
    const blackBand = buildBlackBand();
    const black: OpeningTree = { ...treeOf(blackBand), learner: 'black', trunk: ['e2e4', 'e7e5'], trunkSan: ['e4', 'e5'] };
    const e5 = keyAfter(['e2e4'], 'e7e5');
    const nc6 = keyAfter(['e2e4', 'e7e5', 'g1f3'], 'b8c6');
    expect(linesOf(black)).toEqual([
      { leafId: 'g1f3.b8c6', weight: 0.6, keys: [e5, nc6], shares: [1, 0.6] },
      { leafId: 'f1c4', weight: 0.4, keys: [e5], shares: [1] },
    ]);
  });
});

function buildBlackBand(): BandTree {
  const rootFen = replay(['e2e4', 'e7e5']).fen();
  const node = (id: string, moves: string[], share: number, learner: string | null): TreeNode => ({
    id,
    parentId: 'root',
    depth: 1,
    ply: 2 + moves.length,
    fen: replay(['e2e4', 'e7e5', ...moves]).fen(),
    opponentMove: { san: replay(['e2e4', 'e7e5']).move({ from: moves[0].slice(0, 2), to: moves[0].slice(2, 4) }).san, uci: moves[0], share, games: 100 },
    learnerMove: learner ? { san: learner, uci: moves[1], games: 60 } : null,
    pathShare: share,
    games: 100,
    opening: null,
    children: [],
  });
  return {
    bandId: 'all',
    label: 'All ratings',
    ratings: [1400, 1600],
    rootId: 'root',
    nodes: {
      root: { id: 'root', parentId: null, depth: 0, ply: 2, fen: rootFen, opponentMove: null, learnerMove: null, pathShare: 1, games: 1000, opening: null, children: ['g1f3.b8c6', 'f1c4'] },
      'g1f3.b8c6': node('g1f3.b8c6', ['g1f3', 'b8c6'], 0.6, 'Nc6'),
      f1c4: node('f1c4', ['f1c4'], 0.4, null),
    },
  };
}

// ---------------------------------------------------------------------------
// pickLine: New moves
// ---------------------------------------------------------------------------

const pick = (s: PracticeSession, p: Progress, rng: Rng) => pickLine(s, TREE, p, NOW, rng);

describe('pickLine: New moves when nothing is due', () => {
  it('a fresh record picks the main line (R1b) without calling rng, regardless of introduced count (no cap)', () => {
    const rng = noRng();
    const { session: s, leafId } = pick(newSession(), emptyProgress(), rng);
    expect(leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
    expect(s.current).toEqual({ leafId: R1b, slips: 0 });
    expect(s.stop).toBeNull();
    // Even with 50 already introduced, chapter New moves are never capped mid-chapter.
    expect(pick(session({ introduced: introducedElsewhere(50) }), emptyProgress(), noRng()).leafId).toBe(R1b);
  });

  it('one line of the chapter left with New moves → it, without rng', () => {
    const rng = fixed(0.999);
    const s = session({ lineNo: 1, done: 1, clean: 1, introduced: [E4, NF3, BC4, D3, NC3] });
    expect(pick(s, afterR1b(), rng).leafId).toBe(R1a);
    expect(rng).not.toHaveBeenCalled();
  });

  it('a line with no New moves is never a New pick (R3 after R1b)', () => {
    for (let i = 0; i < 20; i++) {
      const s = session({ introduced: [E4, NF3, BC4, D3, NC3] });
      expect(pick(s, afterR1b(), fixed(i / 20)).leafId).not.toBe(R3);
    }
  });
});

describe('pickLine: the main line first (ADR 0012 addendum)', () => {
  const D = 'g8f6.d2d3';
  const M = 'g8f6.d2d3.f8e7.b1c3';
  const A = 'g8f6.d2d3.f8c5.c2c3';
  const C = 'g8f6.d2d3.h7h6.e1g1';
  const C2 = 'g8f6.d2d3.h7h6.e1g1.d7d6.c2c3';
  const B = 'f8c5.c2c3';
  const MAIN = treeOf(
    buildBand([D, B], [
      { id: D, share: 0.6, games: 6000, children: [M, A, C] },
      { id: M, share: 0.5, games: 3000, children: [] },
      { id: A, share: 0.3, games: 1800, children: [] },
      { id: C, share: 0.2, games: 1200, children: [C2] },
      { id: C2, share: 0.9, games: 1080, children: [] },
      { id: B, share: 0.4, games: 4000, children: [] },
    ]),
  );
  const keysOf = (leafId: string) => linesOf(MAIN).find((l) => l.leafId === leafId)!.keys;

  it('a fresh record: the line with the most played reply at every move (M), though C has more New moves', () => {
    expect(keysOf(C2)).toHaveLength(6);
    expect(keysOf(M)).toHaveLength(5);
    const rng = noRng();
    expect(pickLine(newSession(), MAIN, emptyProgress(), NOW, rng).leafId).toBe(M);
    expect(rng).not.toHaveBeenCalled();
  });

  it('M settled: the most played line left (A)', () => {
    const s = session({ settled: keysOf(M), introduced: keysOf(M) });
    const rng = noRng();
    expect(pickLine(s, MAIN, emptyProgress(), NOW, rng).leafId).toBe(A);
    expect(rng).not.toHaveBeenCalled();
  });

  it('the same once M is learned in the record (its moves Learning, not due)', () => {
    const p = progressWith(Object.fromEntries(keysOf(M).map((k) => [k, { due: TOMORROW, state: 'learning' as const }])));
    expect(pickLine(session(), MAIN, p, NOW, noRng()).leafId).toBe(A);
  });
});

describe('pickLine: what a pick changes', () => {
  it('lineNo + 1; done, clean, introduced, and skipped unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, introduced: [E4], skipped: [R3] });
    const { session: s } = pick(before, emptyProgress(), noRng());
    expect(s).toEqual({ ...before, lineNo: 5, current: s.current, lastLine: s.current?.leafId });
  });

  it('replaces any previous current line, with slips reset to 0', () => {
    const before = session({ lineNo: 1, current: { leafId: R3, slips: 4 } });
    const { session: s, leafId } = pick(before, emptyProgress(), noRng());
    expect(leafId).toBe(R1b);
    expect(s.current).toEqual({ leafId: R1b, slips: 0 });
  });

  it('the returned leafId is always session.current.leafId', () => {
    for (const p of [emptyProgress(), allKnown(C3_R2), afterR1b()]) {
      const { session: s, leafId } = pick(newSession(), p, fixed(0.5));
      expect(s.current?.leafId).toBe(leafId);
    }
  });
});

describe('chooseLine (Explore\'s "Practise this line")', () => {
  it('starts the given line as a pick would: line 1 of a fresh session, no slips, whatever the progress says', () => {
    const s = chooseLine(newSession(), R3);
    expect(s).toEqual({ ...newSession(), lineNo: 1, current: { leafId: R3, slips: 0 }, lastLine: R3 });
  });

  it('lineNo + 1, clears a stop and replaces the current line; everything else unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, introduced: [E4], skipped: [R3], stop: 'chapter-done', current: { leafId: R1b, slips: 2 } });
    expect(chooseLine(before, R2a)).toEqual({ ...before, lineNo: 5, stop: null, current: { leafId: R2a, slips: 0 }, lastLine: R2a });
  });
});

describe('pickLine: due moves first', () => {
  it('the line with the most due moves: 4.d3 due today and 5.Nc3 overdue → R1b (2), not R1a (1)', () => {
    const p = progressWith({ ...Object.fromEntries(ALL_KEYS.map((k) => [k, { due: LATER }])), [D3]: { due: TODAY }, [NC3]: { due: YESTERDAY } });
    const rng = noRng();
    const { session: s, leafId } = pick(newSession(), p, rng);
    expect(leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
    expect(s.current).toEqual({ leafId: R1b, slips: 0 });
  });

  it('more due moves beat a heavier line: 1.e4 and 4.c3 due → R2a (2), not R1b (1)', () => {
    expect(pick(newSession(), allKnown(E4, C3_R2), noRng()).leafId).toBe(R2a);
  });

  it('equal due moves → the heavier line: 5.Nc3 and 4.c3 due → R1b (.25), not R2a (.125), without rng', () => {
    const rng = noRng();
    expect(pick(newSession(), allKnown(NC3, C3_R2), rng).leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
  });

  it.each([
    [0, R1a],
    [0.999, R2a],
  ] as const)('equal due moves and weight (5.c3 in R1a, 4.c3 in R2a) → one rng call: rng %s → %s', (v, leaf) => {
    const rng = fixed(v);
    expect(pick(newSession(), allKnown(C3_R1A, C3_R2), rng).leafId).toBe(leaf);
    expect(rng).toHaveBeenCalledTimes(1);
  });

  it('a due move comes before New moves: only 4.c3 remembered (due), the rest New → R2a, not R1b (5 New)', () => {
    expect(pick(newSession(), progressWith({ [C3_R2]: { due: TODAY } }), noRng()).leafId).toBe(R2a);
  });

  it('a move due tomorrow is not due: only 4.c3 due tomorrow, the rest New → a New pick (R1b)', () => {
    expect(pick(newSession(), progressWith({ [C3_R2]: { due: TOMORROW } }), noRng()).leafId).toBe(R1b);
  });

  it('when scopeNodeId is set, due picks stay inside that subtree', () => {
    // Both R1a and R2a are due, but scoping to R2 restricts due picks to R2a only.
    const p = allKnown(NC3, C3_R2);
    expect(pick(newSession(R2), p, noRng()).leafId).toBe(R2a);
    // Scoping to R1 ignores R2a even when only R2a is due.
    const res = pick(newSession(R1), allKnown(C3_R2), noRng());
    expect(res.leafId).toBeNull();
    expect(res.session.stop).toBe('caught-up');
  });
});

describe('pickLine: stopping', () => {
  it("every move Known and none due → no line: leafId null, stop 'caught-up', no current line, lineNo kept, no rng", () => {
    const rng = noRng();
    const before = session({ lineNo: 4, done: 4, clean: 3, current: null });
    const { session: s, leafId } = pick(before, allKnown(), rng);
    expect(leafId).toBeNull();
    expect(rng).not.toHaveBeenCalled();
    expect(s).toEqual({ ...before, stop: 'caught-up' });
  });

  it('a pick that finds a line clears stop', () => {
    for (const stop of ['chapter-done', 'caught-up'] as const) {
      const { session: s, leafId } = pick(session({ stop }), allKnown(C3_R2), noRng());
      expect(leafId).toBe(R2a);
      expect(s.stop).toBeNull();
    }
  });
});

describe('pickLine: chapters and subtree scoping', () => {
  const afterR1 = (): Progress =>
    progressWith(Object.fromEntries([E4, NF3, BC4, D3, NC3, C3_R1A].map((k) => [k, { due: TOMORROW, state: 'learning' as const }])));

  it('new lines come from the current chapter only: after R1b, R1a, never the as-New R2a', () => {
    expect(pickLine(session(), TREE, afterR1b(), NOW, fixed(0.99)).leafId).toBe(R1a);
  });

  it('once a chapter is learned the next most played is current: R2a, not R3', () => {
    expect(pickLine(session(), TREE, afterR1(), NOW, fixed(0.99)).leafId).toBe(R2a);
  });

  it('a picked chapter is where new lines come from', () => {
    const picked = setChapter(emptyProgress(), 'italian', 'f8c5', NOW);
    expect(pickLine(session(), TREE, picked, NOW, noRng()).leafId).toBe(R2a);
  });

  it("the current chapter's New moves all settled this session while other chapters have some: stop 'chapter-done'", () => {
    const { session: s, leafId } = pickLine(session({ settled: [C3_R1A] }), TREE, afterR1b(), NOW, noRng());
    expect(leafId).toBe(null);
    expect(s.stop).toBe('chapter-done');
  });

  it("a picked chapter already learned, nothing due: 'chapter-done'", () => {
    const p = setChapter(afterR1b(), 'italian', 'h7h6', NOW);
    expect(pickLine(session(), TREE, p, NOW, noRng()).session.stop).toBe('chapter-done');
  });

  it('due lines from any chapter, grouped: after a line of R1, a due line of R1 before an equally due line of R2', () => {
    const p = allKnown(NC3, C3_R1A, C3_R2);
    const s = session({ settled: [NC3], lastLine: R1b });
    expect(pickLine(s, TREE, p, NOW, fixed(0.99)).leafId).toBe(R1a);
    expect(pickLine({ ...s, lastLine: R3 }, TREE, p, NOW, fixed(0.99)).leafId).toBe(R2a);
  });

  it('a skipped due line does not hold its chapter’s place: the other chapter’s due line comes first', () => {
    const s = session({ lastLine: R1a, skipped: [R1a] });
    expect(pickLine(s, TREE, allKnown(C3_R1A, C3_R2), NOW, fixed(0)).leafId).toBe(R2a);
  });

  it('a pick no chapter has (the stored "automatic" pick) leaves the first chapter not learned current', () => {
    expect(pickLine(session(), TREE, setChapter(afterR1(), 'italian', '', NOW), NOW, fixed(0.99)).leafId).toBe(R2a);
  });

  it('a pick remembers the line it started (what the grouping goes by)', () => {
    expect(pickLine(session(), TREE, emptyProgress(), NOW, noRng()).session.lastLine).toBe(R1b);
  });
});

describe('reviewAnyway: deterministic full-chapter review, terminating cleanly', () => {
  it('sets reviewAnyway, clears settled, and changes nothing else', () => {
    const before = session({ lineNo: 3, done: 3, clean: 2, stop: 'caught-up', introduced: [E4], settled: [E4, NF3] });
    expect(reviewAnyway(before)).toEqual({ ...before, reviewAnyway: true, settled: [] });
  });

  it('picks every unique line in scope in deterministic main-line order, then returns null once all are in plannedLeaves', () => {
    const s = reviewAnyway(session({ stop: 'caught-up' }));
    const plannedLeaves = new Set<string>();
    const order: string[] = [];
    for (let i = 0; i < 10; i++) {
      const next = pickLine(s, TREE, allKnown(), NOW, noRng(), { plannedLeaves });
      if (next.leafId === null) break;
      order.push(next.leafId);
      plannedLeaves.add(next.leafId);
    }
    expect(order).toEqual([R1b, R1a, R2a, R3]);
  });

  it('restricts reviewAnyway to the picked chapter or active scopeNodeId', () => {
    const p = setChapter(allKnown(), 'italian', 'f8c5', NOW);
    const plannedLeaves = new Set<string>();
    const first = pickLine(reviewAnyway(session()), TREE, p, NOW, noRng(), { plannedLeaves });
    expect(first.leafId).toBe(R2a);
    plannedLeaves.add(R2a);
    expect(pickLine(reviewAnyway(session()), TREE, p, NOW, noRng(), { plannedLeaves }).leafId).toBeNull();
  });

  it('due moves still come first (no rng): 4.c3 due → R2a', () => {
    const rng = noRng();
    expect(pick(reviewAnyway(session()), allKnown(C3_R2), rng).leafId).toBe(R2a);
    expect(rng).not.toHaveBeenCalled();
  });

  it('New moves still come before reviewAnyway', () => {
    const rng = noRng();
    expect(pick(reviewAnyway(session()), emptyProgress(), rng).leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
  });
});

describe('pickLine: settled moves count as neither due nor New (ADR 0011)', () => {
  it('a due move settled this session is not due', () => {
    expect(pick(session({ settled: [NC3] }), allKnown(D3, NC3, C3_R2), noRng()).leafId).toBe(R1b);
    expect(pick(session({ settled: [NC3, D3] }), allKnown(D3, NC3, C3_R2), noRng()).leafId).toBe(R2a);
  });

  it("a New move settled this session is not New: R1b's five settled → R1a", () => {
    expect(pick(session({ settled: [E4, NF3, BC4, D3, NC3] }), emptyProgress(), fixed(0.99)).leafId).toBe(R1a);
  });

  it('every move settled → no line, whatever the record says', () => {
    const { leafId, session: s } = pick(session({ settled: ALL_KEYS }), allKnown(...ALL_KEYS), noRng());
    expect(leafId).toBeNull();
    expect(s.stop).toBe('caught-up');
  });
});

describe('skipLine: a skipped line goes to the back of the line-up', () => {
  it('current → null and its leaf at the end of skipped; counters unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, introduced: [E4], skipped: [R1b], current: { leafId: R2a, slips: 2 } });
    expect(skipLine(before)).toEqual({ ...before, skipped: [R1b, R2a], current: null });
  });

  it('skipping a line again moves it to the end', () => {
    const before = session({ skipped: [R1b, R2a], current: { leafId: R1b, slips: 0 } });
    expect(skipLine(before).skipped).toEqual([R2a, R1b]);
  });

  it('no current line → the same state', () => {
    const s = deepFreeze(session({ lineNo: 2, skipped: [R3] }));
    expect(skipLine(s)).toBe(s);
  });

  it('the next pick passes over it: a fresh record, R1b skipped → R1a', () => {
    const first = pick(newSession(), emptyProgress(), noRng());
    expect(first.leafId).toBe(R1b);
    const again = pick(skipLine(first.session), emptyProgress(), noRng());
    expect(again.leafId).toBe(R1a);
    expect(again.session.lineNo).toBe(2);
  });

  it('skipping every line of the chapter cycles through them, the oldest skip first', () => {
    const p = emptyProgress();
    let s = newSession();
    const seen: (string | null)[] = [];
    for (let i = 0; i < 6; i++) {
      const next = pick(s, p, noRng());
      seen.push(next.leafId);
      s = skipLine(next.session);
    }
    expect(seen).toEqual([R1b, R1a, R1b, R1a, R1b, R1a]);
  });

  it('within its tier only: a skipped line with a due move still comes before New lines', () => {
    const p = progressWith({ [C3_R2]: { due: TODAY } });
    expect(pick(session({ skipped: [R2a] }), p, noRng()).leafId).toBe(R2a);
  });
});

// ---------------------------------------------------------------------------
// noteReview, recordSlip, finishLine
// ---------------------------------------------------------------------------

describe('noteReview', () => {
  it('a New move is added to introduced, once, clean or not', () => {
    const s0 = session({ introduced: [E4] });
    const s1 = noteReview(s0, emptyProgress(), NF3, false);
    expect(s1).toEqual({ ...s0, introduced: [E4, NF3] });
    expect(noteReview(s1, emptyProgress(), NF3, false)).toBe(s1);
  });

  it('a clean review adds the key to settled, once', () => {
    const s0 = session({ settled: [E4] });
    const s1 = noteReview(s0, allKnown(), NF3, true);
    expect(s1).toEqual({ ...s0, settled: [E4, NF3] });
    expect(noteReview(s1, allKnown(), NF3, true)).toBe(s1);
  });

  it('a slip removes the key from settled', () => {
    const s0 = session({ settled: [E4, NF3, BC4] });
    expect(noteReview(s0, allKnown(), NF3, false)).toEqual({ ...s0, settled: [E4, BC4] });
  });

  it('a slip on a remembered move that was not settled changes nothing', () => {
    const s = deepFreeze(session({ introduced: [E4] }));
    expect(noteReview(s, afterR1b(), D3, false)).toBe(s);
    expect(noteReview(s, allKnown(), C3_R2, false)).toBe(s);
  });
});

describe('recordSlip', () => {
  it('current.slips + 1 each call; nothing else changes', () => {
    const s0 = session({ lineNo: 2, done: 1, clean: 1, introduced: [E4], current: { leafId: R1b, slips: 0 } });
    const s1 = recordSlip(s0);
    expect(s1).toEqual({ ...s0, current: { leafId: R1b, slips: 1 } });
    const s2 = recordSlip(s1);
    expect(s2).toEqual({ ...s0, current: { leafId: R1b, slips: 2 } });
    expect(s0.current?.slips).toBe(0);
  });

  it('recordSlip with no current line returns the same state', () => {
    const s = deepFreeze(session({ lineNo: 2, done: 1, clean: 1 }));
    expect(recordSlip(s)).toBe(s);
    const fresh = newSession();
    expect(recordSlip(fresh)).toBe(fresh);
  });
});

describe('finishLine', () => {
  it('a slipped line: done + 1, clean unchanged, off the skipped list, current cleared', () => {
    const before = session({ lineNo: 3, done: 2, clean: 1, skipped: [R1b, R3], current: { leafId: R1b, slips: 2 } });
    expect(finishLine(before)).toEqual({ ...before, done: 3, skipped: [R3], current: null });
  });

  it('a clean line: clean + 1 too; no current line → the same state', () => {
    expect(finishLine(session({ current: { leafId: R1b, slips: 0 } }))).toMatchObject({ done: 1, clean: 1 });
    const s = session();
    expect(finishLine(s)).toBe(s);
  });
});

// ---------------------------------------------------------------------------
// End-to-end session flow
// ---------------------------------------------------------------------------

function play(s: PracticeSession, p: Progress, keys: string[], slipOn?: string): { s: PracticeSession; p: Progress } {
  for (const key of keys) {
    const clean = key !== slipOn;
    if (!clean) s = recordSlip(s);
    s = noteReview(s, p, key, clean);
    p = recordReview(p, key, clean, NOW);
  }
  return { s: completePlanned(s), p };
}
const keysOf = (leafId: string): string[] => LINES.find((l) => l.leafId === leafId)!.keys;
const states = (s: PracticeSession) => s.plan.map((e) => `${e.leafId === R1b ? 'R1b' : e.leafId === R1a ? 'R1a' : e.leafId === R2a ? 'R2a' : 'R3'} ${e.state}`);

describe('session flow: a planned session, a slipped line back after 2 others, then caught up', () => {
  it('plan → slip → complete, the chapter’s other line, the retry, Keep going into the next chapter, caught up, then Review anyway', () => {
    const rng = vi.fn<Rng>(() => 0);
    let p = emptyProgress();

    let s = startPlan(newSession(), TREE, p, NOW, rng);
    expect(states(s)).toEqual(['R1b now', 'R1a next']);
    expect(rng).not.toHaveBeenCalled();

    ({ s, p } = play(s, p, keysOf(R1b), NC3));
    expect(s).toMatchObject({ lineNo: 1, done: 1, clean: 0, current: null });
    expect(s.introduced).toEqual([E4, NF3, BC4, D3, NC3]);
    expect(s.settled).toEqual([E4, NF3, BC4, D3]);
    expect(states(s)).toEqual(['R1b slipped', 'R1a next', 'R1b next']);
    expect(planEnd(s, TREE, p, NOW)).toBeNull();

    s = nextPlanned(s, TREE);
    expect(s.current?.leafId).toBe(R1a);
    ({ s, p } = play(s, p, keysOf(R1a)));
    s = nextPlanned(s, TREE);
    expect(s.current?.leafId).toBe(R1b);
    ({ s, p } = play(s, p, keysOf(R1b)));
    expect(states(s)).toEqual(['R1b slipped', 'R1a clean', 'R1b clean']);
    expect(s).toMatchObject({ lineNo: 3, done: 3, clean: 2 });
    expect(planScore(s.plan)).toEqual({ clean: 2, lines: 2 });

    s = nextPlanned(s, TREE);
    expect(s.current).toBeNull();
    expect(planEnd(s, TREE, p, NOW)).toBe('more');
    s = startPlan(s, TREE, p, NOW, rng);
    expect(states(s)).toEqual(['R2a now']);
    ({ s, p } = play(s, p, keysOf(R2a)));
    expect(s.introduced).toHaveLength(7);

    s = nextPlanned(s, TREE);
    expect(s.current).toBeNull();
    expect(planEnd(s, TREE, p, NOW)).toBe('caught-up');
    expect(rng).not.toHaveBeenCalled();

    // Review anyway, every chapter learned and none picked: every playable line once in deterministic main-line order
    // (R3 has no moves beyond the trunk, which R1b settles).
    s = startPlan(reviewAnyway(s), TREE, p, NOW, rng);
    expect(s.plan.map((e) => e.leafId)).toEqual([R1b, R1a, R2a]);
    expect(s).toMatchObject({ lineNo: 5, reviewAnyway: true, settled: [], current: { leafId: R1b, slips: 0 } });

    const tomorrow = NOW + 86_400_000;
    expect(planLines(newSession(), TREE, p, tomorrow, rng).map((e) => e.leafId)).toEqual([R1b, R1a, R2a]);
  });
});

// ---------------------------------------------------------------------------
// Immutability
// ---------------------------------------------------------------------------

describe('immutability: deep-frozen inputs are never mutated', () => {
  it('every function on frozen sessions, a frozen tree and band and a frozen record', () => {
    const band = deepFreeze(mkBand());
    const tree = deepFreeze(treeOf(band));
    const bandSnap = structuredClone(band);
    const records = [emptyProgress(), allKnown(), allKnown(C3_R2), afterR1b()].map((p) => deepFreeze(p));
    const recordSnaps = records.map((p) => structuredClone(p));
    const inputs = [
      session(),
      session({ skipped: [R1a] }),
      session({ reviewAnyway: true, stop: 'caught-up' }),
      session({ scopeNodeId: R1 }),
      session({ skipped: [R1b], current: { leafId: R1b, slips: 2 } }),
    ].map((s) => deepFreeze(s));
    const snaps = inputs.map((s) => structuredClone(s));

    for (const s of inputs) {
      for (const p of records) {
        linesOf(tree);
        const next = pickLine(s, tree, p, NOW, () => 0.5);
        expect(next.session).not.toBe(s);
        noteReview(s, p, C3_R2, true);
        noteReview(s, p, C3_R2, false);
      }
      if (s.current) {
        expect(recordSlip(s)).not.toBe(s);
        expect(finishLine(s)).not.toBe(s);
        expect(skipLine(s)).not.toBe(s);
      }
      reviewAnyway(s);
      setScope(s, R2);
    }

    expect(band).toEqual(bandSnap);
    inputs.forEach((s, i) => expect(s).toEqual(snaps[i]));
    records.forEach((p, i) => expect(p).toEqual(recordSnaps[i]));
  });

  it('a frozen root-only band: its one line is the trunk', () => {
    const bare = deepFreeze(buildBand([], []));
    const snap = structuredClone(bare);
    const s = deepFreeze(session());
    const p = pickLine(s, deepFreeze(treeOf(bare)), deepFreeze(emptyProgress()), NOW, () => 0.3);
    expect(p.leafId).toBe('root');
    expect(p.session.current).toEqual({ leafId: 'root', slips: 0 });
    finishLine(deepFreeze(recordSlip(p.session)));
    expect(bare).toEqual(snap);
  });
});

// ---------------------------------------------------------------------------
// Smoke: the real Italian's one tree
// ---------------------------------------------------------------------------

describe("smoke: the real Italian's one tree", () => {
  const tree = JSON.parse(
    readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8'),
  ) as OpeningTree;
  const band = oneTree(tree);

  const dfsLeaves: string[] = [];
  (function dfs(id: string) {
    const n = band.nodes[id];
    if (n.children.length === 0) dfsLeaves.push(id);
    n.children.forEach(dfs);
  })('root');

  const yourKeys = (leafId: string): string[] =>
    lineMoves(tree, band, leafId).flatMap((m, i, all) => {
      if (i % 2 !== 0) return [];
      const before = i === 0 ? new Chess().fen() : all[i - 1].fen;
      return [`${before.split(' ').slice(0, 4).join(' ')}|${m.uci}`];
    });

  it('linesOf = every childless node in DFS order, weight = pathShare, keys = your moves on its line', () => {
    const lines = linesOf(tree);
    expect(lines.map((l) => l.leafId)).toEqual(dfsLeaves);
    for (const l of lines) {
      expect(l.weight).toBe(band.nodes[l.leafId].pathShare);
      expect(l.keys).toEqual(yourKeys(l.leafId));
    }
  });

  it('a fresh session plans and plays ALL 13 lines of Two Knights Defense in one uninterrupted session, opening on its main line', () => {
    const playedMore = (a: string, b: string) => {
      const [x, y] = [band.nodes[a].opponentMove!, band.nodes[b].opponentMove!];
      return y.share > x.share || (y.share === x.share && y.games > x.games) ? b : a;
    };
    let mainLeaf = 'root';
    while (band.nodes[mainLeaf].children.length > 0) mainLeaf = band.nodes[mainLeaf].children.reduce(playedMore);

    const rng = mulberry32(2026);
    let p = emptyProgress();
    let s = startPlan(newSession(), tree, p, NOW, rng);
    const [twoKnights] = chaptersOf(tree);

    expect(s.plan).toHaveLength(13);
    expect(s.plan[0].leafId).toBe(mainLeaf);
    expect(new Set(s.plan.map((e) => e.leafId))).toEqual(new Set(twoKnights.leafIds));

    while (s.current !== null) {
      for (const key of yourKeys(s.current.leafId)) {
        s = noteReview(s, p, key, true);
        p = recordReview(p, key, true, NOW);
      }
      s = nextPlanned(completePlanned(s), tree);
    }

    expect(s.done).toBe(13);
    expect(s.clean).toBe(13);
    expect(s.introduced).toHaveLength(23); // 3 trunk + 20 chapter-unique moves
    expect(planEnd(s, tree, p, NOW)).toBe('more'); // ready for Classical Variation
  });

  it('every line from linesOf is a valid drill target that plays out to that leaf without rng', () => {
    for (const { leafId } of linesOf(tree)) {
      const rng = vi.fn<Rng>(() => 0.999);
      let d: DrillState = startDrill(tree, leafId);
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
