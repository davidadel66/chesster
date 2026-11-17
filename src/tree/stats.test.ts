import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { computeOpeningStats } from './stats';
import type { OpeningBandStats } from './stats';
import type { Side } from '../openings';
import { positionKey } from './annotations';
import type { BandTree, EvalTable, Evaluation, ExplorerPosition, TreeNode } from './types';

// multi-opening spec §4.5 (`src/tree/stats.ts`) and §5 (`stats.test.ts`): computeOpeningStats on a
// hand-built band with fake explorer positions and a fake eval table. Every fen is real (chess.js),
// so the function can replay opponent moves from parent fens; only the numbers are made up.

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']; // 1.e4 e5 2.Nf3 Nc6 3.Bc4
const EPS = 1e-9;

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
 * segments beyond the parent id (1 segment → opponent move only; 2 → opponent + learner).
 * `nodes` keeps the defs' insertion order, which need not match any `children` order. With `firstMove` (a Black
 * tree), the root carries it as its learnerMove and ids are paths after it.
 */
function buildBand(rootChildren: string[], defs: Def[], rootGames = 10000, firstMove?: string): BandTree {
  const line = firstMove ? [...TRUNK, firstMove] : TRUNK;
  const nodes: Record<string, TreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      depth: 0,
      ply: line.length,
      fen: fenAfter(line),
      opponentMove: null,
      learnerMove: firstMove ? { san: sanAfter(TRUNK, firstMove), uci: firstMove, games: 6000 } : null,
      pathShare: 1,
      games: rootGames,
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
      ply: line.length + segs.length,
      fen: fenAfter([...line, ...segs]),
      opponentMove: { san: sanAfter([...line, ...before], opp), uci: opp, share: d.share, games: d.games },
      learnerMove: learn
        ? { san: sanAfter([...line, ...before, opp], learn), uci: learn, games: Math.round(d.games * 0.6) }
        : null,
      pathShare: parent.pathShare * d.share,
      games: d.games,
      opening: parent.opening,
      children: d.children,
    };
  }
  return { bandId: '1400-1800', label: '1400–1800', ratings: [1400, 1600], rootId: 'root', nodes };
}

/** Fen BEFORE a node's opponent move (= its parent's fen), computed independently of the band. */
function fenBeforeOpp(id: string): string {
  const segs = id.split('.');
  // A node's own moves are 1 or 2 segments; callers pass ids whose own moves are opp+learner or opp only.
  return fenAfter([...TRUNK, ...segs.slice(0, OWN_START[id])]);
}
/** Fen AFTER a node's opponent move only (before any learner reply). */
function fenAfterOpp(id: string): string {
  const segs = id.split('.');
  return fenAfter([...TRUNK, ...segs.slice(0, OWN_START[id] + 1)]);
}
const ROOT_FEN = fenAfter(TRUNK);

const evalTable = (entries: [string, Evaluation][]): EvalTable => ({
  engine: 'test-engine',
  depth: 20,
  evals: Object.fromEntries(entries.map(([fen, ev]) => [positionKey(fen), ev])),
});

const pos = (white: number, draws: number, black: number): ExplorerPosition => ({ white, draws, black, moves: [], opening: null });

// --- The 6-reply band ---------------------------------------------------------------------------
//   root (3.Bc4)
//   ├─ A   3…Bc5 4.c3         → A1  4…Nf6 5.d4                     (leaf, depth 2)
//   ├─ B   3…Nf6 4.Ng5        → B1  4…d5 5.exd5 → B1a 5…Nxd5 (leaf, depth 3, no learner reply)
//   ├─ C   3…Be7 4.d4         (leaf)
//   ├─ D   3…d6 4.d4          (leaf)
//   ├─ E   3…h6 4.d4          (leaf)
//   └─ F   3…a6 4.c3          (leaf)
const A = 'f8c5.c2c3';
const A1 = 'f8c5.c2c3.g8f6.d2d4';
const B = 'g8f6.f3g5';
const B1 = 'g8f6.f3g5.d7d5.e4d5';
const B1a = 'g8f6.f3g5.d7d5.e4d5.f6d5';
const C = 'f8e7.d2d4';
const D = 'd7d6.d2d4';
const E = 'h7h6.d2d4';
const F = 'a7a6.c2c3';

/** Index (into the id's segments) of each node's opponent move. */
const OWN_START: Record<string, number> = { [A]: 0, [A1]: 2, [B]: 0, [B1]: 2, [B1a]: 4, [C]: 0, [D]: 0, [E]: 0, [F]: 0 };

const BAND6_CHILDREN = [A, B, C, D, E, F]; // by games, descending
// Defs listed in an order unrelated to root.children, so iterating `nodes` gives a different order.
const BAND6 = buildBand(BAND6_CHILDREN, [
  { id: F, share: 0.02, games: 200, children: [] },
  { id: E, share: 0.03, games: 300, children: [] },
  { id: D, share: 0.07, games: 700, children: [] },
  { id: C, share: 0.08, games: 800, children: [] },
  { id: B, share: 0.3, games: 3000, children: [B1] },
  { id: B1, share: 0.6, games: 1800, children: [B1a] },
  { id: B1a, share: 0.7, games: 1260, children: [] },
  { id: A, share: 0.4, games: 4000, children: [A1] },
  { id: A1, share: 0.5, games: 2000, children: [] },
]);

const START = pos(800_000, 100_000, 1_100_000); // total 2,000,000
const ROOT_POS = pos(6000, 1200, 4800); // total 12,000 (deliberately ≠ the tree's root.games of 10,000)

const ROOT_ONLY_EVALS = evalTable([[ROOT_FEN, { cp: 30 }]]);

function stats(band: BandTree, evals: EvalTable, startPos = START, rootPos = ROOT_POS): OpeningBandStats {
  return computeOpeningStats({ tree: band, evals, startPos, rootPos });
}

function sideStats(band: BandTree, evals: EvalTable, side: Side): OpeningBandStats {
  return computeOpeningStats({ tree: band, evals, startPos: START, rootPos: ROOT_POS, side });
}

// ---------------------------------------------------------------------------
// Fixture self-checks
// ---------------------------------------------------------------------------

describe('fixture', () => {
  it('fenBeforeOpp/fenAfterOpp agree with the band (parent fen; parent fen + opponent move)', () => {
    for (const n of Object.values(BAND6.nodes)) {
      if (n.parentId === null) continue;
      expect(fenBeforeOpp(n.id), n.id).toBe(BAND6.nodes[n.parentId].fen);
      const c = new Chess(BAND6.nodes[n.parentId].fen);
      playUci(c, (n.opponentMove as NonNullable<TreeNode['opponentMove']>).uci);
      expect(fenAfterOpp(n.id), n.id).toBe(c.fen());
    }
  });

  it('nodes with a learner reply have fen ≠ the after-opponent-move fen; B1a (no reply) has fen = it', () => {
    expect(BAND6.nodes[A].fen).not.toBe(fenAfterOpp(A));
    expect(BAND6.nodes[B1].fen).not.toBe(fenAfterOpp(B1));
    expect(BAND6.nodes[B1a].fen).toBe(fenAfterOpp(B1a));
  });

  it('Object.values(nodes) order differs from root.children order', () => {
    const iterated = Object.values(BAND6.nodes).filter((n) => n.parentId === 'root').map((n) => n.id);
    expect(iterated).not.toEqual(BAND6_CHILDREN);
  });
});

// ---------------------------------------------------------------------------
// reach, games, W/D/L, evalAtRoot
// ---------------------------------------------------------------------------

describe('computeOpeningStats — explorer numbers', () => {
  it('reach = total(rootPos) / total(startPos)', () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS);
    expect(s.reach).toBeCloseTo(12_000 / 2_000_000, 12);
    expect(s.reach).toBeGreaterThan(0);
    expect(s.reach).toBeLessThan(1);
  });

  it('reach uses white + draws + black of BOTH positions (not one colour, not the tree)', () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS, pos(100, 300, 600), pos(10, 20, 70));
    expect(s.reach).toBeCloseTo(100 / 1000, 12);
  });

  it('games = total(rootPos), not the tree root.games', () => {
    expect(stats(BAND6, ROOT_ONLY_EVALS).games).toBe(12_000);
    expect(stats(BAND6, ROOT_ONLY_EVALS, START, pos(1, 2, 3)).games).toBe(6);
  });

  it('white/draws/black are the root W/D/L fractions and sum to 1 (±1e-9)', () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS);
    expect(s.white).toBeCloseTo(0.5, 12);
    expect(s.draws).toBeCloseTo(0.1, 12);
    expect(s.black).toBeCloseTo(0.4, 12);
    expect(Math.abs(s.white + s.draws + s.black - 1)).toBeLessThanOrEqual(EPS);
  });

  it('W/D/L fractions sum to 1 for awkward totals too', () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS, START, pos(1, 1, 1));
    expect(s.white).toBeCloseTo(1 / 3, 12);
    expect(s.draws).toBeCloseTo(1 / 3, 12);
    expect(s.black).toBeCloseTo(1 / 3, 12);
    expect(Math.abs(s.white + s.draws + s.black - 1)).toBeLessThanOrEqual(EPS);
  });

  it('a root with no draws or no Black wins gives exact 0 fractions', () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS, START, pos(500, 0, 0));
    expect(s.white).toBe(1);
    expect(s.draws).toBe(0);
    expect(s.black).toBe(0);
  });

  it('evalAtRoot is evals[positionKey(root.fen)] (cp, mate or result passes through unchanged)', () => {
    for (const ev of [{ cp: 35 }, { cp: -12 }, { mate: 7 }, { result: '1/2-1/2' }] as Evaluation[]) {
      expect(stats(BAND6, evalTable([[ROOT_FEN, ev]])).evalAtRoot).toEqual(ev);
    }
  });

  it('the root eval is looked up by positionKey (move counters ignored), not by the full fen', () => {
    const counters = ROOT_FEN.split(' ').slice(4).join(' ');
    expect(counters).not.toBe('0 1');
    const evals: EvalTable = { engine: 't', depth: 20, evals: { [positionKey(ROOT_FEN)]: { cp: 41 } } };
    expect(Object.keys(evals.evals)[0]).not.toBe(ROOT_FEN);
    expect(stats(BAND6, evals).evalAtRoot).toEqual({ cp: 41 });
  });

  it('throws when the root eval is missing', () => {
    const noRoot = evalTable([[fenAfterOpp(A), { cp: 400 }]]);
    expect(() => stats(BAND6, noRoot)).toThrow();
    expect(() => stats(BAND6, evalTable([]))).toThrow();
  });
});

// ---------------------------------------------------------------------------
// Shape: lines, maxDepth, nodes, opponentMoves
// ---------------------------------------------------------------------------

describe('computeOpeningStats — tree shape', () => {
  it('6-reply band: lines 6 (leaves A1, B1a, C, D, E, F), maxDepth 3, nodes 10, opponentMoves 9', () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS);
    expect(s.lines).toBe(6);
    expect(s.maxDepth).toBe(3);
    expect(s.nodes).toBe(10);
    expect(s.opponentMoves).toBe(9);
  });

  it('a single chain root → X → X1 → X2: lines 1, maxDepth 3, nodes 4, opponentMoves 3', () => {
    const X = 'f8c5.c2c3';
    const X1 = 'f8c5.c2c3.g8f6.d2d4';
    const X2 = 'f8c5.c2c3.g8f6.d2d4.e5d4';
    const band = buildBand([X], [
      { id: X, share: 0.9, games: 9000, children: [X1] },
      { id: X1, share: 0.8, games: 7200, children: [X2] },
      { id: X2, share: 0.9, games: 6480, children: [] },
    ]);
    const s = stats(band, ROOT_ONLY_EVALS);
    expect(s.lines).toBe(1);
    expect(s.maxDepth).toBe(3);
    expect(s.nodes).toBe(4);
    expect(s.opponentMoves).toBe(3);
  });

  it('a flat band of 3 leaves: lines 3, maxDepth 1, nodes 4, opponentMoves 3', () => {
    const band = buildBand([A, C, D], [
      { id: A, share: 0.5, games: 5000, children: [] },
      { id: C, share: 0.3, games: 3000, children: [] },
      { id: D, share: 0.1, games: 1000, children: [] },
    ]);
    const s = stats(band, ROOT_ONLY_EVALS);
    expect(s.lines).toBe(3);
    expect(s.maxDepth).toBe(1);
    expect(s.nodes).toBe(4);
    expect(s.opponentMoves).toBe(3);
  });

  it('a root without a first move (every White band) omits rootLearnerUci / rootLearnerSan, not null', () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS);
    expect(s).not.toHaveProperty('rootLearnerUci');
    expect(s).not.toHaveProperty('rootLearnerSan');
    expect(Object.keys(JSON.parse(JSON.stringify(s)))).not.toContain('rootLearnerUci');
  });

  it('a root-only band: nodes 1, maxDepth 0, opponentMoves 0, punishable 0, punishRate 0 (not NaN), no topReplies', () => {
    const s = stats(buildBand([], []), ROOT_ONLY_EVALS);
    expect(s.nodes).toBe(1);
    expect(s.maxDepth).toBe(0);
    expect(s.opponentMoves).toBe(0);
    expect(s.punishable).toBe(0);
    expect(s.punishRate).toBe(0);
    expect(s.topReplies).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// punishable / punishRate
// ---------------------------------------------------------------------------

describe('computeOpeningStats — punishable', () => {
  // Three depth-1 nodes, each with a learner reply, so node.fen (after White's reply) differs from the
  // position after the opponent move. Decoy evals on node.fen catch an implementation that reads them.
  const BAND3 = buildBand([A, C, D], [
    { id: A, share: 0.5, games: 5000, children: [] },
    { id: C, share: 0.3, games: 3000, children: [] },
    { id: D, share: 0.1, games: 1000, children: [] },
  ]);

  it('a swing of exactly +100cp is punishable; +99cp is not', () => {
    const evals = evalTable([
      [ROOT_FEN, { cp: 30 }],
      [fenAfterOpp(A), { cp: 130 }], // +100 → punishable
      [fenAfterOpp(C), { cp: 129 }], // +99 → not
      [fenAfterOpp(D), { cp: 20 }], // −10 → not
      // decoys on the positions after White's reply
      [BAND3.nodes[A].fen, { cp: 30 }],
      [BAND3.nodes[C].fen, { cp: 900 }],
      [BAND3.nodes[D].fen, { cp: 900 }],
    ]);
    const s = stats(BAND3, evals);
    expect(s.opponentMoves).toBe(3);
    expect(s.punishable).toBe(1);
    expect(s.punishRate).toBeCloseTo(1 / 3, 12);
  });

  it('boundary holds from a negative baseline too: −250 → −150 yes, −250 → −151 no', () => {
    const evals = evalTable([
      [ROOT_FEN, { cp: -250 }],
      [fenAfterOpp(A), { cp: -150 }],
      [fenAfterOpp(C), { cp: -151 }],
      [fenAfterOpp(D), { cp: -250 }],
    ]);
    expect(stats(BAND3, evals).punishable).toBe(1);
  });

  it('only swings FOR White count: −100cp (or worse) for White is not punishable', () => {
    const evals = evalTable([
      [ROOT_FEN, { cp: 30 }],
      [fenAfterOpp(A), { cp: -70 }], // −100
      [fenAfterOpp(C), { cp: -500 }],
      [fenAfterOpp(D), { mate: -2 }], // Black is mating
    ]);
    const s = stats(BAND3, evals);
    expect(s.punishable).toBe(0);
    expect(s.punishRate).toBe(0);
  });

  it('a move that allows mate is punishable (mate scores count through evalScore)', () => {
    const evals = evalTable([
      [ROOT_FEN, { cp: 30 }],
      [fenAfterOpp(A), { mate: 3 }],
      [fenAfterOpp(C), { mate: 12 }],
      [fenAfterOpp(D), { cp: 60 }],
    ]);
    const s = stats(BAND3, evals);
    expect(s.punishable).toBe(2);
    expect(s.punishRate).toBeCloseTo(2 / 3, 12);
  });

  it('a missing after-move eval makes the node not punishable (even with a huge eval on node.fen)', () => {
    const evals = evalTable([
      [ROOT_FEN, { cp: 30 }],
      [fenAfterOpp(A), { cp: 300 }], // punishable
      // C: no eval after 3…Be7
      [BAND3.nodes[C].fen, { cp: 900 }],
      // D: no eval at all
    ]);
    const s = stats(BAND3, evals);
    expect(s.punishable).toBe(1);
    expect(s.opponentMoves).toBe(3);
    expect(s.punishRate).toBeCloseTo(1 / 3, 12);
  });

  it('a missing before-move eval (parent fen) makes a deeper node not punishable', () => {
    // A1's opponent move 4…Nf6 is played from A's fen (after 4.c3), which has no eval.
    const band = buildBand([A], [
      { id: A, share: 0.9, games: 9000, children: [A1] },
      { id: A1, share: 0.8, games: 7200, children: [] },
    ]);
    const evals = evalTable([
      [ROOT_FEN, { cp: 30 }],
      [fenAfterOpp(A), { cp: 40 }],
      [fenAfterOpp(A1), { cp: 900 }],
    ]);
    const s = stats(band, evals);
    expect(s.opponentMoves).toBe(2);
    expect(s.punishable).toBe(0);
  });

  it("deeper nodes compare against their PARENT's fen (after White's reply), not the root", () => {
    const band = buildBand([A], [
      { id: A, share: 0.9, games: 9000, children: [A1] },
      { id: A1, share: 0.8, games: 7200, children: [] },
    ]);
    const base: [string, Evaluation][] = [
      [ROOT_FEN, { cp: 30 }],
      [fenAfterOpp(A), { cp: 40 }], // not punishable
    ];
    // vs root (30) the swing would be +120; vs A's fen (80) it is +70 → not punishable
    expect(stats(band, evalTable([...base, [band.nodes[A].fen, { cp: 80 }], [fenAfterOpp(A1), { cp: 150 }]])).punishable).toBe(0);
    // vs root (30) the swing would be +80; vs A's fen (-20) it is +100 → punishable
    expect(stats(band, evalTable([...base, [band.nodes[A].fen, { cp: -20 }], [fenAfterOpp(A1), { cp: 80 }]])).punishable).toBe(1);
  });

  it('6-reply band, mixed: C (+110), F (allows mate), B1 (+130 from B) and B1a (+120 from B1) → 4 of 9', () => {
    const evals = evalTable([
      [ROOT_FEN, { cp: 30 }],
      [fenAfterOpp(A), { cp: 25 }], // −5
      [BAND6.nodes[A].fen, { cp: 20 }],
      [fenAfterOpp(A1), { cp: 60 }], // +40 from A
      [fenAfterOpp(B), { cp: 35 }], // +5
      [BAND6.nodes[B].fen, { cp: 50 }],
      [fenAfterOpp(B1), { cp: 180 }], // +130 from B → punishable
      [BAND6.nodes[B1].fen, { cp: 40 }],
      [fenAfterOpp(B1a), { cp: 160 }], // +120 from B1 → punishable (B1a.fen = this, no learner reply)
      [fenAfterOpp(C), { cp: 140 }], // +110 → punishable
      [BAND6.nodes[C].fen, { cp: 140 }],
      // D: missing → not punishable
      [BAND6.nodes[D].fen, { cp: 999 }],
      [fenAfterOpp(E), { cp: -200 }], // −230
      [fenAfterOpp(F), { mate: 5 }], // allows mate → punishable
    ]);
    const s = stats(BAND6, evals);
    expect(s.opponentMoves).toBe(9);
    expect(s.punishable).toBe(4);
    expect(s.punishRate).toBeCloseTo(4 / 9, 12);
    expect(s.evalAtRoot).toEqual({ cp: 30 });
  });

  it('punishRate = punishable / opponentMoves, within [0, 1]', () => {
    const evals = evalTable([
      [ROOT_FEN, { cp: 0 }],
      [fenAfterOpp(A), { cp: 100 }],
      [fenAfterOpp(C), { cp: 100 }],
      [fenAfterOpp(D), { cp: 100 }],
    ]);
    const s = stats(BAND3, evals);
    expect(s.punishable).toBe(3);
    expect(s.punishRate).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// punishable / punishRate for Black (your-side scores)
// ---------------------------------------------------------------------------

describe('computeOpeningStats — punishable for Black', () => {
  // The Italian as Black: the root carries 3…Bc5; White replies 4.c3 Nf6 (then 5.d4), 4.d3 Nf6 and 4.b4.
  const BLACK_ROOT = [...TRUNK, 'f8c5'];
  const W1 = 'c2c3.g8f6';
  const W1a = 'c2c3.g8f6.d2d4';
  const W2 = 'd2d3.g8f6';
  const W3 = 'b2b4';
  const BLACK_BAND = buildBand(
    [W1, W2, W3],
    [
      { id: W1, share: 0.5, games: 5000, children: [W1a] },
      { id: W1a, share: 0.6, games: 3000, children: [] },
      { id: W2, share: 0.3, games: 3000, children: [] },
      { id: W3, share: 0.1, games: 1000, children: [] },
    ],
    10000,
    'f8c5',
  );
  const ROOT = fenAfter(BLACK_ROOT);

  it('fixture sanity: the root position is after 3…Bc5', () => {
    expect(BLACK_BAND.nodes.root.fen).toBe(ROOT);
    expect(BLACK_BAND.nodes.root.learnerMove?.san).toBe('Bc5');
  });

  it('a White reply that swings exactly 100cp toward Black is punishable; 99cp is not', () => {
    const evals = evalTable([
      [ROOT, { cp: 30 }],
      [fenAfter([...BLACK_ROOT, 'c2c3']), { cp: -70 }], // −100 for White = +100 for Black: punishable
      [fenAfter([...BLACK_ROOT, 'd2d3']), { cp: -69 }], // +99 for Black: not
      [fenAfter([...BLACK_ROOT, 'b2b4']), { cp: -400 }], // +430 for Black: punishable
    ]);
    const s = sideStats(BLACK_BAND, evals, 'black');
    expect(s.opponentMoves).toBe(4);
    expect(s.punishable).toBe(2);
    expect(s.punishRate).toBeCloseTo(2 / 4, 12);
  });

  it('a swing toward White is not punishable for Black (it is for White, the default side)', () => {
    const evals = evalTable([
      [ROOT, { cp: 30 }],
      [fenAfter([...BLACK_ROOT, 'c2c3']), { cp: 230 }], // +200 for White
      [fenAfter([...BLACK_ROOT, 'd2d3']), { cp: 160 }], // +130 for White
      [fenAfter([...BLACK_ROOT, 'b2b4']), { cp: 30 }],
    ]);
    expect(sideStats(BLACK_BAND, evals, 'black').punishable).toBe(0);
    expect(sideStats(BLACK_BAND, evals, 'white').punishable).toBe(2);
    expect(stats(BLACK_BAND, evals).punishable).toBe(2);
  });

  it('a White reply that allows Black a mate is punishable; one that allows White a mate is not', () => {
    const evals = evalTable([
      [ROOT, { cp: 30 }],
      [fenAfter([...BLACK_ROOT, 'c2c3']), { mate: -4 }],
      [fenAfter([...BLACK_ROOT, 'd2d3']), { mate: 3 }],
      [fenAfter([...BLACK_ROOT, 'b2b4']), { mate: -1 }],
    ]);
    expect(sideStats(BLACK_BAND, evals, 'black').punishable).toBe(2);
    expect(sideStats(BLACK_BAND, evals, 'white').punishable).toBe(1);
  });

  it("deeper White replies compare against their parent's position (after your answer)", () => {
    const afterNf6 = BLACK_BAND.nodes[W1].fen;
    const evals = (before: number, after: number) =>
      evalTable([
        [ROOT, { cp: 30 }],
        [afterNf6, { cp: before }],
        [fenAfter([...BLACK_ROOT, ...W1a.split('.')]), { cp: after }],
      ]);
    expect(sideStats(BLACK_BAND, evals(20, -80), 'black').punishable).toBe(1); // +100 for Black
    expect(sideStats(BLACK_BAND, evals(-60, -80), 'black').punishable).toBe(0); // +20 for Black (+110 vs the root)
  });

  it('carries your first move at this level as rootLearnerUci / rootLearnerSan', () => {
    const s = sideStats(BLACK_BAND, evalTable([[ROOT, { cp: 35 }]]), 'black');
    expect(s.rootLearnerUci).toBe('f8c5');
    expect(s.rootLearnerSan).toBe('Bc5');
  });

  it("evalAtRoot is the root position's eval (after your first move), still in White's view", () => {
    expect(sideStats(BLACK_BAND, evalTable([[ROOT, { cp: 35 }]]), 'black').evalAtRoot).toEqual({ cp: 35 });
    expect(() => sideStats(BLACK_BAND, evalTable([[fenAfter(TRUNK), { cp: 35 }]]), 'black')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// topReplies
// ---------------------------------------------------------------------------

describe('computeOpeningStats — topReplies', () => {
  it("is root.children's opponent moves in root.children order, capped at 5: { san, share } only", () => {
    expect(stats(BAND6, ROOT_ONLY_EVALS).topReplies).toEqual([
      { san: 'Bc5', share: 0.4 },
      { san: 'Nf6', share: 0.3 },
      { san: 'Be7', share: 0.08 },
      { san: 'd6', share: 0.07 },
      { san: 'h6', share: 0.03 },
    ]);
  });

  it('follows root.children, not node insertion order (a6 — 6th child but first inserted — is dropped)', () => {
    const sans = stats(BAND6, ROOT_ONLY_EVALS).topReplies.map((r) => r.san);
    expect(sans).not.toContain('a6');
    expect(sans[0]).toBe('Bc5');
  });

  it('with fewer than 5 root children, lists them all', () => {
    const band = buildBand([C, A, D], [
      { id: D, share: 0.1, games: 1000, children: [] },
      { id: A, share: 0.25, games: 2500, children: [] },
      { id: C, share: 0.3, games: 3000, children: [] },
    ]);
    expect(stats(band, ROOT_ONLY_EVALS).topReplies).toEqual([
      { san: 'Be7', share: 0.3 },
      { san: 'Bc5', share: 0.25 },
      { san: 'd6', share: 0.1 },
    ]);
  });

  it('with exactly 5 root children, lists all 5', () => {
    const band = buildBand([A, B, C, D, E], [
      { id: A, share: 0.4, games: 4000, children: [] },
      { id: B, share: 0.3, games: 3000, children: [] },
      { id: C, share: 0.1, games: 1000, children: [] },
      { id: D, share: 0.08, games: 800, children: [] },
      { id: E, share: 0.05, games: 500, children: [] },
    ]);
    expect(stats(band, ROOT_ONLY_EVALS).topReplies.map((r) => r.san)).toEqual(['Bc5', 'Nf6', 'Be7', 'd6', 'h6']);
  });

  it('ignores deeper opponent moves', () => {
    const sans = stats(BAND6, ROOT_ONLY_EVALS).topReplies.map((r) => r.san);
    expect(sans).not.toContain('d5');
    expect(sans).not.toContain('Nxd5');
  });
});

// ---------------------------------------------------------------------------
// opening (§4.5: the band root's opening, eco + name, for the gallery title)
// ---------------------------------------------------------------------------

/** Deep copy of a band with the root's opening replaced and every non-root node given `other`. */
function withOpenings(band: BandTree, rootOpening: TreeNode['opening'], other: TreeNode['opening']): BandTree {
  const copy = structuredClone(band);
  for (const n of Object.values(copy.nodes)) n.opening = n.id === copy.rootId ? rootOpening : other;
  return copy;
}

describe('computeOpeningStats — opening', () => {
  it("is the band root's opening (eco + name)", () => {
    expect(stats(BAND6, ROOT_ONLY_EVALS).opening).toEqual({ eco: 'C50', name: 'Italian Game' });
  });

  it("is the ROOT's opening, not a deeper node's more specific one", () => {
    const band = withOpenings(BAND6, { eco: 'C50', name: 'Italian Game' }, { eco: 'C53', name: 'Italian Game: Classical Variation' });
    expect(stats(band, ROOT_ONLY_EVALS).opening).toEqual({ eco: 'C50', name: 'Italian Game' });
  });

  it('follows whatever the root carries (a different eco/name passes through unchanged)', () => {
    const band = withOpenings(BAND6, { eco: 'C55', name: 'Two Knights Defense' }, null);
    expect(stats(band, ROOT_ONLY_EVALS).opening).toEqual({ eco: 'C55', name: 'Two Knights Defense' });
  });

  it('is null when the root has no opening (even if deeper nodes have one)', () => {
    const band = withOpenings(BAND6, null, { eco: 'C53', name: 'Italian Game: Classical Variation' });
    const s = stats(band, ROOT_ONLY_EVALS);
    expect(s).toHaveProperty('opening');
    expect(s.opening).toBeNull();
  });

  it('is present on a root-only band', () => {
    expect(stats(buildBand([], []), ROOT_ONLY_EVALS).opening).toEqual({ eco: 'C50', name: 'Italian Game' });
  });
});

// ---------------------------------------------------------------------------
// branches (§4.5: two levels for the 3D gallery; children order at both levels; ≤5 each)
// ---------------------------------------------------------------------------

describe('computeOpeningStats — branches', () => {
  it('6-reply band: first 5 root children in children order, each with san/share/reply and its own children', () => {
    expect(stats(BAND6, ROOT_ONLY_EVALS).branches).toEqual([
      { san: 'Bc5', share: 0.4, reply: 'c3', children: [{ san: 'Nf6', share: 0.5 }] },
      // B1's share is its opponentMove.share (0.6), not its pathShare (0.18); B1a (depth 3) is not listed
      { san: 'Nf6', share: 0.3, reply: 'Ng5', children: [{ san: 'd5', share: 0.6 }] },
      { san: 'Be7', share: 0.08, reply: 'd4', children: [] },
      { san: 'd6', share: 0.07, reply: 'd4', children: [] },
      { san: 'h6', share: 0.03, reply: 'd4', children: [] },
    ]);
  });

  it('a band whose root has >5 children is capped at 5 (the 6th child a6 is dropped)', () => {
    const b = stats(BAND6, ROOT_ONLY_EVALS).branches;
    expect(BAND6.nodes.root.children.length).toBe(6);
    expect(b).toHaveLength(5);
    expect(b.map((x) => x.san)).not.toContain('a6');
  });

  it('follows root.children order, not node insertion order', () => {
    const iterated = Object.values(BAND6.nodes).filter((n) => n.parentId === 'root').map((n) => n.opponentMove?.san);
    const b = stats(BAND6, ROOT_ONLY_EVALS).branches;
    expect(b.map((x) => x.san)).not.toEqual(iterated.slice(0, 5));
    expect(b.map((x) => x.san)).toEqual(['Bc5', 'Nf6', 'Be7', 'd6', 'h6']);
  });

  it("top level matches topReplies (same san/share, same order)", () => {
    const s = stats(BAND6, ROOT_ONLY_EVALS);
    expect(s.branches.map(({ san, share }) => ({ san, share }))).toEqual(s.topReplies);
  });

  it('reply is the learner reply SAN (not UCI), and children of a leaf child are []', () => {
    const b = stats(BAND6, ROOT_ONLY_EVALS).branches;
    expect(b[0].reply).toBe('c3');
    expect(b[0].reply).not.toBe('c2c3');
    for (const leaf of b.slice(2)) expect(leaf.children).toEqual([]);
  });

  it('reply is null when the root child has no learner reply', () => {
    const N = 'g8f6'; // 3…Nf6 with no White reply (leaf)
    const band = buildBand([A, N], [
      { id: N, share: 0.3, games: 3000, children: [] },
      { id: A, share: 0.4, games: 4000, children: [] },
    ]);
    expect(band.nodes[N].learnerMove).toBeNull();
    expect(stats(band, ROOT_ONLY_EVALS).branches).toEqual([
      { san: 'Bc5', share: 0.4, reply: 'c3', children: [] },
      { san: 'Nf6', share: 0.3, reply: null, children: [] },
    ]);
  });

  it("second level: a child with >5 children lists its first 5 in that child's children order", () => {
    // 3…Bc5 4.c3, then six Black replies (no White reply, all leaves), inserted in reverse order.
    const X = 'f8c5.c2c3';
    const kids = ['g8f6', 'd7d6', 'h7h6', 'a7a6', 'b7b5', 'd8e7'].map((m) => `${X}.${m}`);
    const shares = [0.4, 0.2, 0.12, 0.1, 0.08, 0.05];
    const band = buildBand([X], [
      { id: X, share: 0.9, games: 9000, children: kids },
      ...kids.map((id, i) => ({ id, share: shares[i], games: Math.round(9000 * shares[i]), children: [] })).reverse(),
    ]);
    expect(Object.values(band.nodes).filter((n) => n.parentId === X).map((n) => n.id)).not.toEqual(kids);
    expect(stats(band, ROOT_ONLY_EVALS).branches).toEqual([
      {
        san: 'Bc5',
        share: 0.9,
        reply: 'c3',
        children: [
          { san: 'Nf6', share: 0.4 },
          { san: 'd6', share: 0.2 },
          { san: 'h6', share: 0.12 },
          { san: 'a6', share: 0.1 },
          { san: 'b5', share: 0.08 },
        ],
      },
    ]);
  });

  it('second level with exactly 5 children lists all 5; fewer lists them all', () => {
    const X = 'f8c5.c2c3';
    const five = ['g8f6', 'd7d6', 'h7h6', 'a7a6', 'b7b5'].map((m) => `${X}.${m}`);
    const band5 = buildBand([X], [
      { id: X, share: 0.9, games: 9000, children: five },
      ...five.map((id, i) => ({ id, share: 0.1 * (5 - i), games: 900 * (5 - i), children: [] })),
    ]);
    expect(stats(band5, ROOT_ONLY_EVALS).branches[0].children.map((c) => c.san)).toEqual(['Nf6', 'd6', 'h6', 'a6', 'b5']);
    const band2 = buildBand([X], [
      { id: X, share: 0.9, games: 9000, children: five.slice(0, 2) },
      { id: five[1], share: 0.2, games: 1800, children: [] },
      { id: five[0], share: 0.5, games: 4500, children: [] },
    ]);
    expect(stats(band2, ROOT_ONLY_EVALS).branches[0].children).toEqual([
      { san: 'Nf6', share: 0.5 },
      { san: 'd6', share: 0.2 },
    ]);
  });

  it('has exactly two levels: grandchildren entries carry only { san, share }', () => {
    for (const br of stats(BAND6, ROOT_ONLY_EVALS).branches) {
      expect(Object.keys(br).sort()).toEqual(['children', 'reply', 'san', 'share']);
      for (const c of br.children) expect(Object.keys(c).sort()).toEqual(['san', 'share']);
    }
  });

  it('a root-only band has no branches', () => {
    expect(stats(buildBand([], []), ROOT_ONLY_EVALS).branches).toEqual([]);
  });
});
