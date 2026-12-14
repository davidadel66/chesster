/// <reference types="node" />
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  chooseLine,
  completeLine,
  finishLine,
  linesOf,
  newSession,
  learnMore,
  noteReview,
  pickLine,
  recordSlip,
  reviewAnyway,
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

// design-v2 spec §4.3 "Pure logic" + review resolutions §8.3, §8.4, §8.12, and the progress spec's "Practice line
// picking" (.scratch/progress/spec.md). Every expected value below is hand-derived from the specs, never from the
// module.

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
  return { bandId: 'all', label: 'All ratings', ratings: [1400, 1600], rootId: 'root', nodes };
}

/** The Italian as White around one band (you play e4, Nf3, Bc4 in the trunk). */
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
const TREE = treeOf(BAND);

/** Root with no children: the only "line" is the trunk itself. */
const BARE = buildBand([], []);
const BARE_TREE = treeOf(BARE);

/** The progress key of your move `uci` after `before`: the first 4 FEN fields | UCI (progress spec "Keys"). */
const keyAfter = (before: string[], uci: string): string =>
  `${replay(before).fen().split(' ').slice(0, 4).join(' ')}|${uci}`;

// Your moves: the trunk's three, then the learner moves of R1, R1b, R1a and R2 (R2a and R3 have none).
const E4 = keyAfter([], 'e2e4');
const NF3 = keyAfter(['e2e4', 'e7e5'], 'g1f3');
const BC4 = keyAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'f1c4');
const D3 = keyAfter([...TRUNK, 'g8f6'], 'd2d3'); //                     4.d3 (R1, so R1b and R1a)
const NC3 = keyAfter([...TRUNK, 'g8f6', 'd2d3', 'f8e7'], 'b1c3'); //    5.Nc3 (R1b only)
const C3_R1A = keyAfter([...TRUNK, 'g8f6', 'd2d3', 'f8c5'], 'c2c3'); // 5.c3 (R1a only)
const C3_R2 = keyAfter([...TRUNK, 'f8c5'], 'c2c3'); //                  4.c3 (R2a only)
const ALL_KEYS = [E4, NF3, BC4, D3, NC3, C3_R1A, C3_R2];

// DFS lines in children order: R1b .25, R1a .125, R2a .125, R3 .125 → S = .625 (≠ 1, so a missing
// normalisation is detectable). Normalised cumulative: R1b .4, R1a .6, R2a .8, R3 1.0.
// (BFS would give R3 first; alphabetical would give R2a first.) New moves on a fresh record: 5, 5, 4, 3.
// Beside each key, its node's pathShare (the trunk's are 1): 4.d3 is played at R1 (.5), 5.Nc3 at R1b (.25), 5.c3
// at R1a (.125), 4.c3 at R2 (.25).
const LINES = [
  { leafId: R1b, weight: 0.25, keys: [E4, NF3, BC4, D3, NC3], shares: [1, 1, 1, 0.5, 0.25] },
  { leafId: R1a, weight: 0.125, keys: [E4, NF3, BC4, D3, C3_R1A], shares: [1, 1, 1, 0.5, 0.125] },
  { leafId: R2a, weight: 0.125, keys: [E4, NF3, BC4, C3_R2], shares: [1, 1, 1, 0.25] },
  { leafId: R3, weight: 0.125, keys: [E4, NF3, BC4], shares: [1, 1, 1] },
];


/** "Now" in every pick: 5 Oct 2026, 10:00 local. */
const NOW = new Date(2026, 9, 5, 10, 0).getTime();
const TODAY = '2026-10-05';
const YESTERDAY = '2026-10-04';
const TOMORROW = '2026-10-06';
const LATER = '2026-11-01';

/** A record holding `moves` (state Known unless given), each last reviewed a day ago. */
function progressWith(moves: Record<string, { due: string; state?: 'learning' | 'known' }>): Progress {
  const p = emptyProgress();
  for (const [key, { due, state = 'known' }] of Object.entries(moves)) {
    p.moves[key] = { state, clean: state === 'known' ? 3 : 1, due, last: NOW - 86_400_000 };
  }
  return p;
}

/** Every move of the fixture Known: `dueKeys` due today, the rest not until LATER. */
const allKnown = (...dueKeys: string[]): Progress =>
  progressWith(Object.fromEntries(ALL_KEYS.map((k) => [k, { due: dueKeys.includes(k) ? TODAY : LATER }])));

/** `n` keys introduced earlier this session (moves of another level, so in none of the fixture's lines). */
const introducedElsewhere = (n: number): string[] => Array.from({ length: n }, (_, i) => `elsewhere-${i}`);

/** R1b played clean once: its five moves Learning, due tomorrow. */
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
    retry: [],
    sinceRetry: 0,
    skipped: [],
    newAllowance: 10,
    reviewAnyway: false,
    stop: null,
    current: null,
    plan: [],
    settled: [],
    played: [],
    lastLine: null,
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
// newSession
// ---------------------------------------------------------------------------

describe('newSession', () => {
  it('zero counters, nothing introduced of the allowance given (the goal), empty retry queue and skips, not stopped, no current line', () => {
    const s = newSession(10);
    expect(s.lineNo).toBe(0);
    expect(s.done).toBe(0);
    expect(s.clean).toBe(0);
    expect(s.introduced).toEqual([]);
    expect(s.newAllowance).toBe(10);
    expect(s.retry).toEqual([]);
    expect(Number.isFinite(s.sinceRetry)).toBe(true);
    expect(s.skipped).toEqual([]);
    expect(s.reviewAnyway).toBe(false);
    expect(s.stop).toBeNull();
    expect(s.current).toBeNull();
    expect(s.plan).toEqual([]);
    expect(s.settled).toEqual([]);
  });

  it('returns independent objects (no shared arrays between sessions)', () => {
    const a = newSession(10);
    const b = newSession(10);
    expect(a).not.toBe(b);
    expect(a.introduced).not.toBe(b.introduced);
    expect(a.retry).not.toBe(b.retry);
    expect(a.skipped).not.toBe(b.skipped);
  });
});

// ---------------------------------------------------------------------------
// linesOf
// ---------------------------------------------------------------------------

describe('linesOf', () => {
  it('every childless node, depth-first in children order, weight = pathShare, with the keys of your moves along it (trunk included) and the share of each one’s node', () => {
    expect(linesOf(TREE)).toEqual(LINES);
  });

  it('does not depend on the key order of band.nodes', () => {
    const insertionOrdered = buildBand([R1, R2, R3], DEFS); // parent-first insertion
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

/** 1.e4 e5 as Black: 2.Nf3 Nc6 (share .6) or 2.Bc4 with no move of yours (share .4). */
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
// pickLine: New moves (progress spec "Practice line picking")
// ---------------------------------------------------------------------------

/** pickLine on the fixture band at NOW. */
const pick = (s: PracticeSession, p: Progress, rng: Rng) => pickLine(s, TREE, p, NOW, rng);

describe('pickLine: New moves when nothing is due', () => {
  it('a fresh record: the line with the most New moves (R1b and R1a have 5; R1b weighs more), without calling rng', () => {
    const rng = noRng();
    const { session: s, leafId } = pick(newSession(10), emptyProgress(), rng);
    expect(leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
    expect(s.current).toEqual({ leafId: R1b, slips: 0 });
    expect(s.stop).toBeNull();
  });
});

describe('pickLine: the main line first (easier-learning 01; ADR 0012 addendum)', () => {
  // One chapter, 3…Nf6 4.d3 (share .6), and 3…Bc5 4.c3 (.4). After 4.d3 the replies are, most played first:
  //   M:  4…Be7 5.Nc3              share .5 → pathShare .3   (the main line: 5 moves of yours)
  //   A:  4…Bc5 5.c3               share .3 → pathShare .18  (5 moves of yours)
  //   C:  4…h6 5.O-O, then 5…d6 6.c3  share .2 → .12, then .9 → .108  (6 moves of yours: the most)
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

  it('a fresh record: the line with the most played reply at every move (M), though C has more New moves that fit', () => {
    expect(keysOf(C2)).toHaveLength(6);
    expect(keysOf(M)).toHaveLength(5);
    const rng = noRng();
    expect(pickLine(newSession(10), MAIN, emptyProgress(), NOW, rng).leafId).toBe(M);
    expect(rng).not.toHaveBeenCalled();
  });

  it('M settled: the most played line left (A, 4…Bc5 at .18), though C has more New moves (5.O-O .12, 6.c3 .108)', () => {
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
  it('lineNo + 1 and sinceRetry + 1; done, clean, introduced, retry, and skipped unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, introduced: [E4], retry: [R2a], sinceRetry: 0, skipped: [R3] });
    const { session: s } = pick(before, emptyProgress(), noRng());
    expect(s).toEqual({ ...before, lineNo: 5, sinceRetry: 1, current: s.current, lastLine: s.current?.leafId });
  });

  it('replaces any previous current line, with slips reset to 0', () => {
    const before = session({ lineNo: 1, current: { leafId: R3, slips: 4 } });
    const { session: s, leafId } = pick(before, emptyProgress(), noRng());
    expect(leafId).toBe(R1b);
    expect(s.current).toEqual({ leafId: R1b, slips: 0 });
  });

  it('the returned leafId is always session.current.leafId', () => {
    for (const p of [emptyProgress(), allKnown(C3_R2), afterR1b()]) {
      const { session: s, leafId } = pick(newSession(10), p, fixed(0.5));
      expect(s.current?.leafId).toBe(leafId);
    }
  });
});

describe('chooseLine (Explore\'s "Practise this line")', () => {
  it('starts the given line as a pick would: line 1 of a fresh session, no slips, whatever the progress says', () => {
    const s = chooseLine(newSession(10), R3);
    expect(s).toEqual({ ...newSession(10), lineNo: 1, sinceRetry: 1, current: { leafId: R3, slips: 0 }, lastLine: R3 });
  });

  it('lineNo + 1 and sinceRetry + 1, clears a stop and replaces the current line; everything else unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, introduced: [E4], retry: [R2a], sinceRetry: 0, skipped: [R3], stop: 'cap', current: { leafId: R1b, slips: 2 } });
    expect(chooseLine(before, R2a)).toEqual({ ...before, lineNo: 5, sinceRetry: 1, stop: null, current: { leafId: R2a, slips: 0 }, lastLine: R2a });
  });
});

describe('newSession(goal): the New allowance is the daily goal (ADR 0012 addendum)', () => {
  it.each([10, 20, 30, 50])('goal %s: New lines until %s New moves are introduced, then the cap', (goal) => {
    const start = newSession(goal);
    expect(start.newAllowance).toBe(goal);
    const oneLeft = pick({ ...start, introduced: introducedElsewhere(goal - 1) }, emptyProgress(), noRng());
    expect(oneLeft.leafId).not.toBeNull();
    const reached = pick({ ...start, introduced: introducedElsewhere(goal) }, emptyProgress(), noRng());
    expect(reached.leafId).toBeNull();
    expect(reached.session.stop).toBe('cap');
  });

  it('a first session at the default goal (20) is not capped after 10 New moves', () => {
    const { leafId, session: s } = pick({ ...newSession(20), introduced: introducedElsewhere(10) }, emptyProgress(), noRng());
    expect(leafId).toBe(R1b);
    expect(s.stop).toBeNull();
  });
});

describe('pickLine: New moves within the allowance (a session of goal 10)', () => {
  /** Only 5.c3 of R1a remembered: R1a has 4 New moves, R1b 5 (both in the current chapter, R1). */
  const c3Seen = () => progressWith({ [C3_R1A]: { due: LATER, state: 'learning' } });

  it('prefers the most New moves that fit the room left: 6 introduced → room 4 → R1a (4), not the heavier R1b (5)', () => {
    const rng = noRng();
    const { leafId } = pick(session({ introduced: introducedElsewhere(6) }), c3Seen(), rng);
    expect(leafId).toBe(R1a);
    expect(rng).not.toHaveBeenCalled();
  });

  it('only lines of the current chapter: room 4 on a fresh record → R1b (R1’s lines have 5 each; R2a’s 4 would fit)', () => {
    expect(pick(session({ introduced: introducedElsewhere(6) }), emptyProgress(), noRng()).leafId).toBe(R1b);
  });

  it('one line of the chapter left with New moves → it, without rng (R1a after R1b, though R2a has as many)', () => {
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

  it('no line fits the room left (9 introduced → room 1; R1a has 4 New, R1b 5) → the fewest New: R1a', () => {
    const rng = noRng();
    expect(pick(session({ introduced: introducedElsewhere(9) }), c3Seen(), rng).leafId).toBe(R1a);
    expect(rng).not.toHaveBeenCalled();
  });
});

describe('pickLine: due moves first', () => {
  it('the line with the most due moves: 4.d3 due today and 5.Nc3 overdue → R1b (2), not R1a (1)', () => {
    const p = progressWith({ ...Object.fromEntries(ALL_KEYS.map((k) => [k, { due: LATER }])), [D3]: { due: TODAY }, [NC3]: { due: YESTERDAY } });
    const rng = noRng();
    const { session: s, leafId } = pick(newSession(10), p, rng);
    expect(leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
    expect(s.current).toEqual({ leafId: R1b, slips: 0 });
  });

  it('more due moves beat a heavier line: 1.e4 and 4.c3 due → R2a (2), not R1b (1)', () => {
    expect(pick(newSession(10), allKnown(E4, C3_R2), noRng()).leafId).toBe(R2a);
  });

  it('equal due moves → the heavier line: 5.Nc3 and 4.c3 due → R1b (.25), not R2a (.125), without rng', () => {
    const rng = noRng();
    expect(pick(newSession(10), allKnown(NC3, C3_R2), rng).leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
  });

  it.each([
    [0, R1a],
    [0.999, R2a],
  ] as const)('equal due moves and weight (5.c3 in R1a, 4.c3 in R2a) → one rng call: rng %s → %s', (v, leaf) => {
    const rng = fixed(v);
    expect(pick(newSession(10), allKnown(C3_R1A, C3_R2), rng).leafId).toBe(leaf);
    expect(rng).toHaveBeenCalledTimes(1);
  });

  it('a due move comes before New moves: only 4.c3 remembered (due), the rest New → R2a, not R1b (5 New)', () => {
    expect(pick(newSession(10), progressWith({ [C3_R2]: { due: TODAY } }), noRng()).leafId).toBe(R2a);
  });

  it('due moves are served whatever the New allowance: 10 introduced, 4.c3 due → R2a', () => {
    const s = session({ introduced: introducedElsewhere(10) });
    expect(pick(s, allKnown(C3_R2), noRng()).leafId).toBe(R2a);
  });

  it('a move due tomorrow is not due: only 4.c3 due tomorrow, the rest New → a New pick (R1b)', () => {
    expect(pick(newSession(10), progressWith({ [C3_R2]: { due: TOMORROW } }), noRng()).leafId).toBe(R1b);
  });
});

describe('pickLine: stopping — caught up, or the New allowance used up', () => {
  it("every move Known and none due → no line: leafId null, stop 'caught-up', no current line, lineNo and sinceRetry kept, no rng", () => {
    const rng = noRng();
    const before = session({ lineNo: 4, done: 4, clean: 3, sinceRetry: 3, current: null });
    const { session: s, leafId } = pick(before, allKnown(), rng);
    expect(leafId).toBeNull();
    expect(rng).not.toHaveBeenCalled();
    expect(s).toEqual({ ...before, stop: 'caught-up' });
  });

  it("New moves remain but this session has introduced its 10 and nothing is due → stop 'cap', not caught up", () => {
    const rng = noRng();
    const before = session({ lineNo: 2, introduced: introducedElsewhere(10) });
    const { session: s, leafId } = pick(before, emptyProgress(), rng);
    expect(leafId).toBeNull();
    expect(rng).not.toHaveBeenCalled();
    expect(s).toEqual({ ...before, stop: 'cap' });
  });

  it("one New move left anywhere is enough for 'cap': only 4.c3 New, the rest Known and not due", () => {
    const p = progressWith(Object.fromEntries(ALL_KEYS.filter((k) => k !== C3_R2).map((k) => [k, { due: LATER }])));
    expect(pick(session({ introduced: introducedElsewhere(10) }), p, noRng()).session.stop).toBe('cap');
    expect(pick(session(), p, noRng()).leafId).toBe(R2a); // with room left it is the New pick
  });

  it('over the allowance (11 of 10, after a line that went over) is the cap too', () => {
    expect(pick(session({ introduced: introducedElsewhere(11) }), emptyProgress(), noRng()).session.stop).toBe('cap');
  });

  it('9 introduced is still under the cap: a New line is picked', () => {
    expect(pick(session({ introduced: introducedElsewhere(9) }), emptyProgress(), noRng()).leafId).not.toBeNull();
  });

  it('a pick that finds a line clears stop', () => {
    for (const stop of ['cap', 'caught-up'] as const) {
      const { session: s, leafId } = pick(session({ stop }), allKnown(C3_R2), noRng());
      expect(leafId).toBe(R2a);
      expect(s.stop).toBeNull();
    }
  });
});

describe('pickLine: chapters (practice-chapters; the chapters are 3…Nf6 = R1, 3…Bc5 = R2, 3…h6 = R3)', () => {
  /** R1's two lines played: every move of R1b and R1a Learning, due tomorrow. */
  const afterR1 = (): Progress =>
    progressWith(Object.fromEntries([E4, NF3, BC4, D3, NC3, C3_R1A].map((k) => [k, { due: TOMORROW, state: 'learning' as const }])));

  it('new lines come from the current chapter only: after R1b, R1a (R1 is not learned yet), never the as-New R2a', () => {
    // R1a and R2a each have one New move and the same weight: without chapters the tie goes to rng (0.99 → R2a).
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

  it("a picked chapter already learned, nothing due: 'chapter-done' (R3 has no moves of yours beyond the trunk)", () => {
    const p = setChapter(afterR1b(), 'italian', 'h7h6', NOW);
    expect(pickLine(session(), TREE, p, NOW, noRng()).session.stop).toBe('chapter-done');
  });

  it("New moves left only in the current chapter but the allowance used up: still 'cap'", () => {
    const s = session({ introduced: introducedElsewhere(10) });
    expect(pickLine(s, TREE, emptyProgress(), NOW, noRng()).session.stop).toBe('cap');
  });

  it('due lines from any chapter, grouped: after a line of R1, a due line of R1 before an equally due line of R2', () => {
    // NC3 (R1b), C3_R1A (R1a) and C3_R2 (R2a) due; R1b's settled. R1a and R2a tie (one due each, same weight).
    const p = allKnown(NC3, C3_R1A, C3_R2);
    const s = session({ settled: [NC3], lastLine: R1b });
    expect(pickLine(s, TREE, p, NOW, fixed(0.99)).leafId).toBe(R1a);
    expect(pickLine({ ...s, lastLine: R3 }, TREE, p, NOW, fixed(0.99)).leafId).toBe(R2a); // R3's chapter has none due: the usual tie-break
  });

  it('a skipped due line does not hold its chapter’s place: the other chapter’s due line comes first', () => {
    // R1a (R1) and R2a (R2) due, one move each; the last line started was R1a, and it was skipped.
    const s = session({ lastLine: R1a, skipped: [R1a] });
    expect(pickLine(s, TREE, allKnown(C3_R1A, C3_R2), NOW, fixed(0)).leafId).toBe(R2a);
  });

  it("no room left and only other chapters have New moves: 'cap', not 'chapter-done' (Next chapter would find no room)", () => {
    const s = session({ settled: [C3_R1A], introduced: introducedElsewhere(10) });
    expect(pickLine(s, TREE, afterR1b(), NOW, noRng()).session.stop).toBe('cap');
  });

  it('a pick no chapter has (the stored "automatic" pick) leaves the first chapter not learned current', () => {
    expect(pickLine(session(), TREE, setChapter(afterR1(), 'italian', '', NOW), NOW, fixed(0.99)).leafId).toBe(R2a);
  });

  it('a pick remembers the line it started (what the grouping goes by)', () => {
    expect(pickLine(session(), TREE, emptyProgress(), NOW, noRng()).session.lastLine).toBe(R1b);
  });

  it('"Review anyway" picks by weight within the current chapter', () => {
    const p = setChapter(allKnown(), 'italian', 'f8c5', NOW);
    for (const v of [0, 0.5, 0.99]) expect(pickLine(session({ reviewAnyway: true }), TREE, p, NOW, fixed(v)).leafId).toBe(R2a);
  });
});

describe('learnMore(s, goal): "Learn {goal} more" raises this session\'s New allowance by the goal', () => {
  it('newAllowance + the goal given each time; nothing else changes', () => {
    const before = session({ lineNo: 2, done: 2, clean: 2, introduced: introducedElsewhere(10), stop: 'cap' });
    const once = learnMore(before, 10);
    expect(once).toEqual({ ...before, newAllowance: 20 });
    expect(learnMore(once, 10).newAllowance).toBe(30);
  });

  it('a goal of 30: + 30 (an allowance of 20 becomes 50)', () => {
    expect(learnMore(session({ newAllowance: 20 }), 30).newAllowance).toBe(50);
  });

  it('a goal changed mid-session counts from the next Learn more: 20, then the goal set to 10 → 30, never less', () => {
    const started = session({ newAllowance: 20, introduced: introducedElsewhere(20), stop: 'cap' });
    expect(learnMore(started, 10).newAllowance).toBe(30);
  });

  it('after the cap, the next pick introduces New moves again: 10 introduced of 20 → room 10 → R1b (5 New)', () => {
    const rng = noRng();
    const capped = session({ introduced: introducedElsewhere(10), stop: 'cap' });
    const { session: s, leafId } = pick(learnMore(capped, 10), emptyProgress(), rng);
    expect(leafId).toBe(R1b);
    expect(s.stop).toBeNull();
    expect(s.newAllowance).toBe(20);
    expect(rng).not.toHaveBeenCalled();
  });

  it('the room left counts against the raised allowance: 16 of 20 → room 4 → R1a (4 New), not R1b (5)', () => {
    const s = learnMore(session({ introduced: introducedElsewhere(16) }), 10);
    expect(pick(s, progressWith({ [C3_R1A]: { due: LATER, state: 'learning' } }), noRng()).leafId).toBe(R1a);
  });
});

describe("reviewAnyway: once caught up, today's weighted pick (one rng() call, cumulative as in drill.ts)", () => {
  it('sets reviewAnyway and changes nothing else', () => {
    const before = session({ lineNo: 3, done: 3, clean: 2, stop: 'caught-up', introduced: [E4] });
    expect(reviewAnyway(before)).toEqual({ ...before, reviewAnyway: true });
  });

  it('empties settled: it asks to play moves again', () => {
    expect(reviewAnyway(session({ settled: [E4, NF3] })).settled).toEqual([]);
  });

  // r = rng() * S; first line whose cumulative weight is > r. Normalised cumulative: .4 / .6 / .8 / 1.0.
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
  ] as const)('everything Known, none due: rng %s → %s', (v, leaf) => {
    const rng = fixed(v);
    const { session: s, leafId } = pick(reviewAnyway(session({ stop: 'caught-up' })), allKnown(), rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(leafId).toBe(leaf);
    expect(s.current).toEqual({ leafId: leaf, slips: 0 });
    expect(s.stop).toBeNull();
  });

  it('with mulberry32 the frequencies follow the weights (≈ .4 / .2 / .2 / .2)', () => {
    const rng = mulberry32(1234);
    const counts: Record<string, number> = { [R1b]: 0, [R1a]: 0, [R2a]: 0, [R3]: 0 };
    const N = 20000;
    const anyway = reviewAnyway(newSession(10));
    const p = allKnown();
    for (let i = 0; i < N; i++) counts[pick(anyway, p, rng).leafId!]++;
    expect(counts[R1b] / N).toBeCloseTo(0.4, 1);
    expect(counts[R1a] / N).toBeCloseTo(0.2, 1);
    expect(counts[R2a] / N).toBeCloseTo(0.2, 1);
    expect(counts[R3] / N).toBeCloseTo(0.2, 1);
  });

  it('it stays on: a later pick that finds nothing due or New is weighted again, never caught up', () => {
    let s = reviewAnyway(session({ stop: 'caught-up' }));
    for (let i = 0; i < 3; i++) {
      const p = pick(s, allKnown(), fixed(0));
      expect(p.leafId).toBe(R1b);
      s = { ...p.session, current: null };
    }
  });

  it('due moves still come first (no rng): 4.c3 due → R2a', () => {
    const rng = noRng();
    expect(pick(reviewAnyway(session()), allKnown(C3_R2), rng).leafId).toBe(R2a);
    expect(rng).not.toHaveBeenCalled();
  });

  it('New moves within the allowance still come before it: a fresh record → R1b by its New moves', () => {
    const rng = noRng();
    expect(pick(reviewAnyway(session()), emptyProgress(), rng).leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
  });

  it('with the allowance used up, it is weighted over the current chapter’s lines: 10 introduced, fresh record (R1: R1b .25, R1a .125), rng .9 → R1a', () => {
    const rng = fixed(0.9);
    expect(pick(reviewAnyway(session({ introduced: introducedElsewhere(10) })), emptyProgress(), rng).leafId).toBe(R1a);
    expect(rng).toHaveBeenCalledTimes(1);
  });

  it('with every chapter learned and none picked, it is weighted over every line: rng .9 → R3', () => {
    expect(pick(reviewAnyway(session()), allKnown(), fixed(0.9)).leafId).toBe(R3);
  });
});

describe('pickLine: settled moves count as neither due nor New (ADR 0011)', () => {
  it('a due move settled this session is not due: 4.d3 and 5.Nc3 due, 5.Nc3 settled → both d3 lines have 1, the heavier R1b', () => {
    expect(pick(session({ settled: [NC3] }), allKnown(D3, NC3, C3_R2), noRng()).leafId).toBe(R1b);
    // …and with 4.d3 settled too, R2a's 4.c3 is the only due move left.
    expect(pick(session({ settled: [NC3, D3] }), allKnown(D3, NC3, C3_R2), noRng()).leafId).toBe(R2a);
  });

  it('a New move settled this session is not New: a fresh record with R1b\'s five settled → R1a (1 New, 5.c3), the chapter’s only line left', () => {
    expect(pick(session({ settled: [E4, NF3, BC4, D3, NC3] }), emptyProgress(), fixed(0.99)).leafId).toBe(R1a);
  });

  it('every move settled → no line, whatever the record says', () => {
    const { leafId, session: s } = pick(session({ settled: ALL_KEYS }), allKnown(...ALL_KEYS), noRng());
    expect(leafId).toBeNull();
    expect(s.stop).toBe('caught-up');
  });

  it('the retry queue (Punish\'s) is not read: a queued id is picked like any other line', () => {
    const rng = noRng();
    const { leafId } = pick(session({ retry: [R2a, R1b], sinceRetry: 5 }), emptyProgress(), rng);
    expect(leafId).toBe(R1b);
    expect(rng).not.toHaveBeenCalled();
  });
});

describe('skipLine: a skipped line goes to the back of the line-up', () => {
  it('current → null and its leaf at the end of skipped; every counter and the retry queue are unchanged', () => {
    const before = session({ lineNo: 4, done: 3, clean: 2, introduced: [E4], retry: [R3], sinceRetry: 1, skipped: [R1b],
      current: { leafId: R2a, slips: 2 } });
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

  it('the next pick passes over it: a fresh record, R1b skipped → R1a (also 5 New)', () => {
    const first = pick(newSession(10), emptyProgress(), noRng());
    expect(first.leafId).toBe(R1b);
    const again = pick(skipLine(first.session), emptyProgress(), noRng());
    expect(again.leafId).toBe(R1a);
    expect(again.session.lineNo).toBe(2);
  });

  it('skipping every line of the chapter cycles through them, the oldest skip first', () => {
    const p = emptyProgress();
    let s = newSession(10);
    const seen: (string | null)[] = [];
    for (let i = 0; i < 6; i++) {
      const next = pick(s, p, noRng());
      seen.push(next.leafId);
      s = skipLine(next.session);
    }
    expect(seen).toEqual([R1b, R1a, R1b, R1a, R1b, R1a]);
  });

  it('within its tier only: a skipped line with a due move still comes before New lines', () => {
    const p = progressWith({ [C3_R2]: { due: TODAY } }); // R2a's 4.c3 due, the rest New
    expect(pick(session({ skipped: [R2a] }), p, noRng()).leafId).toBe(R2a);
  });
});

// ---------------------------------------------------------------------------
// noteReview: "New this session"
// ---------------------------------------------------------------------------

describe('noteReview: a review of a New move counts toward "New this session"; a clean review settles the move', () => {
  it('a New move (absent from the record before the review) is added to introduced, once, clean or not', () => {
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

// ---------------------------------------------------------------------------
// recordSlip
// ---------------------------------------------------------------------------

describe('recordSlip', () => {
  it('current.slips + 1 each call; nothing else changes', () => {
    const s0 = session({ lineNo: 2, done: 1, clean: 1, introduced: [E4], retry: [R2a], sinceRetry: 1,
      current: { leafId: R1b, slips: 0 } });
    const s1 = recordSlip(s0);
    expect(s1).toEqual({ ...s0, current: { leafId: R1b, slips: 1 } });
    const s2 = recordSlip(s1);
    expect(s2).toEqual({ ...s0, current: { leafId: R1b, slips: 2 } });
    expect(s0.current?.slips).toBe(0);
  });

  it('recordSlip with no current line returns the same state', () => {
    const s = deepFreeze(session({ lineNo: 2, done: 1, clean: 1, retry: [R2a] }));
    expect(recordSlip(s)).toBe(s);
    const fresh = newSession(10);
    expect(recordSlip(fresh)).toBe(fresh);
  });
});

// ---------------------------------------------------------------------------
// completeLine
// ---------------------------------------------------------------------------

describe('finishLine: the count without the queue (lines; the plan brings a slipped one back)', () => {
  it('a slipped line: done + 1, clean unchanged, off the skipped list, current cleared; retry and sinceRetry untouched', () => {
    const before = session({ lineNo: 3, done: 2, clean: 1, sinceRetry: 5, skipped: [R1b, R3], current: { leafId: R1b, slips: 2 } });
    expect(finishLine(before)).toEqual({ ...before, done: 3, skipped: [R3], current: null });
  });

  it('a clean line: clean + 1 too; no current line → the same state', () => {
    expect(finishLine(session({ current: { leafId: R1b, slips: 0 } }))).toMatchObject({ done: 1, clean: 1, retry: [] });
    const s = session();
    expect(finishLine(s)).toBe(s);
  });
});

describe('completeLine (Punish: the retry queue)', () => {
  const base = (over: Partial<PracticeSession> = {}) =>
    session({ lineNo: 3, done: 2, clean: 1, retry: [], sinceRetry: 5, ...over });

  it('clean line: done + 1, clean + 1, retry and sinceRetry untouched, current cleared', () => {
    const s = completeLine(base({ current: { leafId: R1b, slips: 0 } }));
    expect(s.done).toBe(3);
    expect(s.clean).toBe(2);
    expect(s.retry).toEqual([]);
    expect(s.sinceRetry).toBe(5);
    expect(s.lineNo).toBe(3);
    expect(s.current).toBeNull();
  });

  it('1 slip: done + 1, clean unchanged, leaf pushed to retry, sinceRetry = 0', () => {
    const s = completeLine(base({ current: { leafId: R2a, slips: 1 } }));
    expect(s.done).toBe(3);
    expect(s.clean).toBe(1);
    expect(s.retry).toEqual([R2a]);
    expect(s.sinceRetry).toBe(0);
    expect(s.current).toBeNull();
  });

  it('several slips push the leaf once', () => {
    const s = completeLine(base({ retry: [R3], current: { leafId: R2a, slips: 3 } }));
    expect(s.retry).toEqual([R3, R2a]);
    expect(s.clean).toBe(1);
    expect(s.sinceRetry).toBe(0);
  });

  it('completing retry[0] clean shifts it off the queue', () => {
    const s = completeLine(base({ retry: [R2a, R3], current: { leafId: R2a, slips: 0 } }));
    expect(s.retry).toEqual([R3]);
    expect(s.clean).toBe(2);
    expect(s.sinceRetry).toBe(5);
  });

  it('completing retry[0] with slips shifts it and re-queues it at the back', () => {
    const s = completeLine(base({ retry: [R2a, R3], current: { leafId: R2a, slips: 1 } }));
    expect(s.retry).toEqual([R3, R2a]);
    expect(s.sinceRetry).toBe(0);
  });

  it('completing a leaf that is queued but not retry[0] leaves the queue alone when clean', () => {
    const s = completeLine(base({ retry: [R3, R2a], current: { leafId: R2a, slips: 0 } }));
    expect(s.retry).toEqual([R3, R2a]);
  });

  it('a slipped leaf already queued (not at retry[0]) is not pushed again', () => {
    const s = completeLine(
      session({ lineNo: 5, done: 4, clean: 2, retry: [R3, R2a], sinceRetry: 1, current: { leafId: R2a, slips: 1 } }),
    );
    expect(s.retry).toEqual([R3, R2a]);
    expect(s.done).toBe(5);
    expect(s.clean).toBe(2);
  });

  it('a completed line leaves the skipped list (only that one)', () => {
    const s = completeLine(base({ skipped: [R3, R1b, R2a], current: { leafId: R1b, slips: 0 } }));
    expect(s.skipped).toEqual([R3, R2a]);
  });

  it('root-only band: the trunk line counts like any other', () => {
    const s = completeLine(session({ lineNo: 1, current: { leafId: 'root', slips: 0 } }));
    expect(s.done).toBe(1);
    expect(s.clean).toBe(1);
    const slipped = completeLine(session({ lineNo: 1, current: { leafId: 'root', slips: 2 } }));
    expect(slipped.done).toBe(1);
    expect(slipped.clean).toBe(0);
    expect(slipped.retry).toEqual(['root']);
    expect(slipped.sinceRetry).toBe(0);
  });

  it('a line slipped again while already queued stays queued once', () => {
    let s = session({ retry: [R1b], sinceRetry: 0 });
    // R1b's 5.Nc3 is due again; R1b is queued, so the retry comes early only once nothing else is left.
    const next = pick(s, allKnown(NC3), noRng());
    expect(next.leafId).toBe(R1b);
    s = completeLine(recordSlip(next.session));
    expect(s.retry.filter((id) => id === R1b)).toHaveLength(1);
  });

  it('no current line → the same state (counters untouched); a double complete does not count twice', () => {
    const s = deepFreeze(session({ lineNo: 2, done: 1, clean: 1, retry: [R2a], sinceRetry: 4 }));
    expect(completeLine(s)).toBe(s);
    const completed = completeLine(session({ lineNo: 1, current: { leafId: R3, slips: 0 } }));
    expect(completeLine(completed)).toBe(completed);
    expect(completed.done).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// A whole session, function by function, with the record kept by the progress module
// ---------------------------------------------------------------------------

/** Plays the plan's current line: one review per move of yours (a slip on `slipOn`), then completes it. */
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
    const rng = vi.fn<Rng>(() => 0); // the first of any exact tie, in line order
    let p = emptyProgress();

    // The plan: the first chapter (3…Nf6, R1) only: R1b (5 New), then R1a (its 5.c3), then R1 has no New
    // move left in the plan, so it ends there. No tie, no rng.
    let s = startPlan(newSession(10), TREE, p, NOW, rng);
    expect(states(s)).toEqual(['R1b now', 'R1a next']);
    expect(rng).not.toHaveBeenCalled();

    // Line 1: 5.Nc3 slips → R1b comes back after the next two (at the end: only one is left).
    ({ s, p } = play(s, p, keysOf(R1b), NC3));
    expect(s).toMatchObject({ lineNo: 1, done: 1, clean: 0, current: null, retry: [] });
    expect(s.introduced).toEqual([E4, NF3, BC4, D3, NC3]);
    expect(s.settled).toEqual([E4, NF3, BC4, D3]);
    expect(states(s)).toEqual(['R1b slipped', 'R1a next', 'R1b next']);
    expect(planEnd(s, TREE, p, NOW)).toBeNull();

    // Line 2 as planned, then the retry, clean this time.
    s = nextPlanned(s, TREE);
    expect(s.current?.leafId).toBe(R1a);
    ({ s, p } = play(s, p, keysOf(R1a)));
    s = nextPlanned(s, TREE);
    expect(s.current?.leafId).toBe(R1b);
    ({ s, p } = play(s, p, keysOf(R1b)));
    expect(states(s)).toEqual(['R1b slipped', 'R1a clean', 'R1b clean']);
    expect(s).toMatchObject({ lineNo: 3, done: 3, clean: 2 });
    expect(planScore(s.plan)).toEqual({ clean: 2, lines: 2 });

    // R1 is learned now; 3…Bc5 (R2) is the current chapter and has a New move: Keep going.
    s = nextPlanned(s, TREE);
    expect(s.current).toBeNull();
    expect(planEnd(s, TREE, p, NOW)).toBe('more');
    s = startPlan(s, TREE, p, NOW, rng);
    expect(states(s)).toEqual(['R2a now']);
    ({ s, p } = play(s, p, keysOf(R2a)));
    expect(s.introduced).toHaveLength(7);

    // Nothing due today, nothing New left: caught up (R3 has no moves of yours beyond the trunk).
    s = nextPlanned(s, TREE);
    expect(s.current).toBeNull();
    expect(planEnd(s, TREE, p, NOW)).toBe('caught-up');
    expect(rng).not.toHaveBeenCalled();

    // Review anyway, every chapter learned and none picked: eight lines by weight over every line (rng 0 → R1b).
    s = startPlan(reviewAnyway(s), TREE, p, NOW, rng);
    expect(s.plan.map((e) => e.leafId)).toEqual(Array(8).fill(R1b));
    expect(rng).toHaveBeenCalledTimes(8);
    expect(s).toMatchObject({ lineNo: 5, reviewAnyway: true, settled: [], current: { leafId: R1b, slips: 0 } });

    // The next day every move of yours is due: R1b first (most due), then R1a (its 5.c3), then R2a (4.c3).
    const tomorrow = NOW + 86_400_000;
    expect(planLines(newSession(10), TREE, p, tomorrow, rng).map((e) => e.leafId)).toEqual([R1b, R1a, R2a]);
    let step = newSession(10);
    const order: (string | null)[] = [];
    for (let i = 0; i < 4; i++) {
      const next = pickLine(step, TREE, p, tomorrow, rng);
      order.push(next.leafId);
      if (next.leafId === null) break;
      for (const key of keysOf(next.leafId)) p = recordReview(p, key, true, tomorrow);
      step = finishLine(next.session);
    }
    expect(order).toEqual([R1b, R1a, R2a, null]);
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
      session({ retry: [R2a, R3], sinceRetry: 2 }), // retry path
      session({ retry: [R1b], sinceRetry: 0, skipped: [R1a] }), // queued and skipped lines
      session({ reviewAnyway: true, stop: 'caught-up' }), // weighted path
      session({ introduced: introducedElsewhere(10) }), // cap or caught up
      session({ retry: [R2a], current: { leafId: R2a, slips: 0 } }), // shift
      session({ retry: [R3], skipped: [R1b], current: { leafId: R1b, slips: 2 } }), // push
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
        expect(completeLine(s)).not.toBe(s);
        expect(skipLine(s)).not.toBe(s);
      }
      reviewAnyway(s);
      learnMore(s, 20);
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
    completeLine(deepFreeze(recordSlip(p.session)));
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

  /** Independent DFS over `children`, collecting childless nodes. */
  const dfsLeaves: string[] = [];
  (function dfs(id: string) {
    const n = band.nodes[id];
    if (n.children.length === 0) dfsLeaves.push(id);
    n.children.forEach(dfs);
  })('root');

  /** Your moves on the line to `leafId` (White: the even plies), keyed as the progress spec says. */
  const yourKeys = (leafId: string): string[] =>
    lineMoves(tree, band, leafId).flatMap((m, i, all) => {
      if (i % 2 !== 0) return [];
      const before = i === 0 ? new Chess().fen() : all[i - 1].fen;
      return [`${before.split(' ').slice(0, 4).join(' ')}|${m.uci}`];
    });

  it('fixture sanity: the band has several root replies and leaves', () => {
    expect(band.nodes.root.children.length).toBeGreaterThanOrEqual(2);
    expect(dfsLeaves.length).toBeGreaterThan(band.nodes.root.children.length);
  });

  it('linesOf = every childless node in DFS order, weight = pathShare, keys = your moves on its line', () => {
    const lines = linesOf(tree);
    expect(lines.map((l) => l.leafId)).toEqual(dfsLeaves);
    for (const l of lines) {
      expect(l.weight).toBe(band.nodes[l.leafId].pathShare);
      expect(l.keys).toEqual(yourKeys(l.leafId));
    }
  });

  it('a fresh session at the default goal (20) introduces New moves (the first line is the main line) until the cap at 20; Learn 20 more goes on to /40', () => {
    /** The most played reply at every node, from the root to a leaf: by share, then games (as src/data/first-line.test.ts). */
    const playedMore = (a: string, b: string) => {
      const [x, y] = [band.nodes[a].opponentMove!, band.nodes[b].opponentMove!];
      return y.share > x.share || (y.share === x.share && y.games > x.games) ? b : a;
    };
    let mainLeaf = 'root';
    while (band.nodes[mainLeaf].children.length > 0) mainLeaf = band.nodes[mainLeaf].children.reduce(playedMore);
    const rng = mulberry32(2026);
    let s = newSession(20);
    let p = emptyProgress();
    const picked: string[] = [];
    /** Picks and plays lines cleanly until the session stops. */
    const playUntilStop = () => {
      for (let i = 0; i < 40; i++) {
        const next = pickLine(s, tree, p, NOW, rng);
        s = next.session;
        if (next.leafId === null) return;
        picked.push(next.leafId);
        const before = s.introduced.length;
        for (const key of yourKeys(next.leafId)) {
          s = noteReview(s, p, key, true);
          p = recordReview(p, key, true, NOW);
        }
        expect(s.introduced.length, `line ${picked.length} introduces New moves`).toBeGreaterThan(before);
        s = completeLine(s);
      }
    };

    playUntilStop();
    expect(picked[0]).toBe(mainLeaf);
    expect(s.stop, 'New moves remain at this level').toBe('cap');
    expect(s.introduced.length).toBeGreaterThanOrEqual(20);
    const firstStop = picked.length;
    expect(firstStop, 'a first session stops well before every line is learned').toBeLessThan(linesOf(tree).length / 2);

    s = learnMore(s, 20);
    playUntilStop();
    expect(picked.length).toBeGreaterThan(firstStop);
    expect(s.stop).toBe('cap');
    expect(s.introduced.length).toBeGreaterThanOrEqual(40);
    expect(s.done).toBe(picked.length);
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
