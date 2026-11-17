import { describe, it, expect, vi } from 'vitest';
import { Chess } from 'chess.js';
import { expectedMove, mulberry32, playOpponentMove, startDrill, submitMove } from './drill';
import type { DrillState, Rng } from './drill';
import { SPEEDS, TREE_PARAMS } from './openings';
import type { Side } from './openings';
import type { BandTree, OpeningTree, TreeNode } from './tree/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
const TRUNK_SAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move. */
const ROOT_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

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
 * Builds a self-consistent BandTree from post-band-line UCI ids, with every fen/san computed by chess.js.
 * A def's parent is the already-built node whose `children` lists it; its own moves are the id
 * segments beyond the parent id (1 segment → opponent move only, learnerMove null; 2 → opponent +
 * learner). Defs must be listed parent-first. `first`: your first move after the trunk (a Black band's
 * root `learnerMove`), so the band line is the trunk plus it; absent, the band line is the trunk.
 */
function buildBand(rootChildren: string[], defs: Def[], first?: string): BandTree {
  const line = first ? [...TRUNK, first] : TRUNK;
  const nodes: Record<string, TreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      depth: 0,
      ply: line.length,
      fen: fenAfter(line),
      opponentMove: null,
      learnerMove: first ? { san: sanAfter(TRUNK, first), uci: first, games: 10000, share: 0.5 } : null,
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

function treeOf(band: BandTree, learner: Side = 'white'): OpeningTree {
  return {
    openingId: learner === 'white' ? 'italian' : 'italian-black',
    name: 'Italian Game',
    learner,
    trunk: TRUNK,
    trunkSan: TRUNK_SAN,
    speeds: SPEEDS,
    params: TREE_PARAMS,
    generatedAt: '2026-10-03T00:00:00.000Z',
    bands: [band],
  };
}

// Root children shares 0.25 / 0.125 / 0.125 → S = 0.5 (exact binary fractions, and S ≠ 1 so a missing
// `* S` is detectable). Cumulative: A 0.25, B 0.375, C 0.5.
const A = 'f8c5.c2c3'; //            3…Bc5 → learner 4.c3; has one child
const A1 = 'f8c5.c2c3.g8f6.d2d4'; // 4…Nf6 → learner 5.d4; childless (correct move here completes)
const B = 'g8f6.d2d3'; //            3…Nf6 → learner 4.d3; has one child
const B1 = 'g8f6.d2d3.f8c5'; //      4…Bc5, learnerMove null (leaf)
const C = 'h7h6'; //                 3…h6, learnerMove null (leaf at depth 1)

const BAND = buildBand(
  [A, B, C],
  [
    { id: A, share: 0.25, games: 2500, children: [A1] },
    { id: A1, share: 0.5, games: 1250, children: [] },
    { id: B, share: 0.125, games: 1250, children: [B1] },
    { id: B1, share: 0.5, games: 625, children: [] },
    { id: C, share: 0.125, games: 1250, children: [] },
  ],
);
const TREE = treeOf(BAND);

/** Band whose root has no children at all. */
const BARE_BAND = buildBand([], []);
const BARE_TREE = treeOf(BARE_BAND);

/** The state right after the learner completes the trunk (3.Bc4), per §4.8. */
function rootState(band: BandTree, over: Partial<DrillState> = {}): DrillState {
  return {
    trunk: [...TRUNK],
    side: 'white',
    band,
    fen: ROOT_FEN,
    moves: [...TRUNK],
    nodeId: 'root',
    status: 'opponent-to-move',
    wrongAttempts: 0,
    lastResult: 'correct',
    ...over,
  };
}

/** Learner to move at tree node `nodeId`, right after the opponent move into it. */
function yourMoveAt(nodeId: string, over: Partial<DrillState> = {}): DrillState {
  const segs = nodeId.split('.');
  const learnerSegs = BAND.nodes[nodeId].learnerMove ? segs.slice(0, -1) : segs;
  const moves = [...TRUNK, ...learnerSegs];
  return {
    trunk: [...TRUNK],
    side: 'white',
    band: BAND,
    fen: fenAfter(moves),
    moves,
    nodeId,
    status: 'your-move',
    wrongAttempts: 0,
    lastResult: 'correct',
    ...over,
  };
}

const fixed = (v: number) => vi.fn<Rng>(() => v);

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

// ---------------------------------------------------------------------------
// startDrill
// ---------------------------------------------------------------------------

describe('startDrill', () => {
  it('initial position, no moves, nodeId null, your-move, 0 wrong attempts, no lastResult', () => {
    const s = startDrill(TREE, BAND);
    expect(s.fen).toBe(START_FEN);
    expect(s.fen).toBe(new Chess().fen());
    expect(s.moves).toEqual([]);
    expect(s.nodeId).toBeNull();
    expect(s.status).toBe('your-move');
    expect(s.wrongAttempts).toBe(0);
    expect(s.lastResult).toBeNull();
    expect(s.trunk).toEqual(TRUNK);
    expect(s.band).toBe(BAND);
  });

  it('first expected move is the first trunk move', () => {
    expect(expectedMove(startDrill(TREE, BAND))).toBe('e2e4');
  });
});

// ---------------------------------------------------------------------------
// Trunk
// ---------------------------------------------------------------------------

describe('trunk flow', () => {
  it('learner plays e2e4, g1f3, f1c4; opponent plays e7e5, b8c6 without calling rng', () => {
    const rng = fixed(0.5);
    let s = startDrill(TREE, BAND);
    const learner: string[] = [];
    const opponent: string[] = [];

    for (let i = 0; i < 3; i++) {
      expect(s.status).toBe('your-move');
      expect(s.nodeId).toBeNull();
      const exp = expectedMove(s);
      expect(exp).not.toBeNull();
      learner.push(exp!);
      s = submitMove(s, exp!);
      expect(s.lastResult).toBe('correct');
      expect(s.wrongAttempts).toBe(0);
      expect(s.moves).toEqual(TRUNK.slice(0, s.moves.length));
      expect(s.fen).toBe(fenAfter(s.moves));
      if (i < 2) {
        expect(s.status).toBe('opponent-to-move');
        expect(s.nodeId).toBeNull();
        expect(expectedMove(s)).toBeNull();
        const before = s.moves.length;
        s = playOpponentMove(s, rng);
        expect(s.moves).toHaveLength(before + 1);
        opponent.push(s.moves[s.moves.length - 1]);
        expect(s.fen).toBe(fenAfter(s.moves));
        expect(s.status).toBe('your-move');
        expect(s.nodeId).toBeNull();
        expect(s.lastResult).toBe('correct'); // unchanged by the opponent move
      }
    }

    expect(learner).toEqual(['e2e4', 'g1f3', 'f1c4']);
    expect(opponent).toEqual(['e7e5', 'b8c6']);
    expect(rng).not.toHaveBeenCalled();
  });

  it("after the last trunk move: nodeId 'root', status opponent-to-move, fen = root position", () => {
    let s = startDrill(TREE, BAND);
    s = submitMove(s, 'e2e4');
    s = playOpponentMove(s, fixed(0));
    s = submitMove(s, 'g1f3');
    s = playOpponentMove(s, fixed(0));
    s = submitMove(s, 'f1c4');
    expect(s).toEqual(rootState(BAND));
    expect(s.fen).toBe(ROOT_FEN);
    expect(expectedMove(s)).toBeNull();
  });

  it("after the last trunk move with a childless root: nodeId 'root', status complete", () => {
    let s = startDrill(BARE_TREE, BARE_BAND);
    s = submitMove(s, 'e2e4');
    s = playOpponentMove(s, fixed(0));
    s = submitMove(s, 'g1f3');
    s = playOpponentMove(s, fixed(0));
    s = submitMove(s, 'f1c4');
    expect(s.nodeId).toBe('root');
    expect(s.status).toBe('complete');
    expect(s.moves).toEqual(TRUNK);
    expect(s.fen).toBe(ROOT_FEN);
    expect(s.lastResult).toBe('correct');
    expect(expectedMove(s)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Weighted pick
// ---------------------------------------------------------------------------

describe('playOpponentMove: weighted pick at a tree node', () => {
  it('rng 0 → first child; plays its opponentMove and lands on it with your-move', () => {
    const rng = fixed(0);
    const s = playOpponentMove(rootState(BAND), rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(s.nodeId).toBe(A);
    expect(s.moves).toEqual([...TRUNK, 'f8c5']);
    expect(s.fen).toBe(fenAfter([...TRUNK, 'f8c5']));
    expect(s.status).toBe('your-move');
    expect(s.wrongAttempts).toBe(0);
    expect(s.lastResult).toBe('correct');
    expect(expectedMove(s)).toBe('c2c3');
  });

  it('rng 0.999 → last child', () => {
    const rng = fixed(0.999);
    const s = playOpponentMove(rootState(BAND), rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(s.nodeId).toBe(C);
    expect(s.moves).toEqual([...TRUNK, 'h7h6']);
  });

  // r = rng() * S with S = 0.5; pick the first child whose cumulative share is strictly > r.
  it.each([
    [0, A, 'r = 0'],
    [0.4, A, 'r = 0.2 < 0.25 (would be C if r were not scaled by S)'],
    [0.5, B, 'r = 0.25 = cum(A) exactly → next child'],
    [0.6, B, 'r = 0.3 (would fall through to the fallback if r were not scaled by S)'],
    [0.75, C, 'r = 0.375 = cum(A..B) exactly → next child'],
    [0.999, C, 'r = 0.4995'],
  ] as const)('rng %s → %s (%s)', (v, child, _why) => {
    const rng = fixed(v);
    const s = playOpponentMove(rootState(BAND), rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(s.nodeId).toBe(child);
    expect(s.moves).toEqual([...TRUNK, BAND.nodes[child].opponentMove!.uci]);
  });

  it('when no child qualifies (r reaches S), falls back to the last child', () => {
    // With r = rng() * S and rng in [0,1), r < S always, so the only black-box way to exercise the
    // float-rounding fallback is an rng returning 1 (r === S, no cumulative share is > r).
    const rng = fixed(1);
    const s = playOpponentMove(rootState(BAND), rng);
    expect(rng).toHaveBeenCalledTimes(1);
    expect(s.nodeId).toBe(C);
    expect(s.moves).toEqual([...TRUNK, 'h7h6']);
    expect(s.status).toBe('complete');
  });

  it('a node with a single child picks it regardless of rng', () => {
    for (const v of [0, 0.5, 0.999]) {
      const rng = fixed(v);
      const atA: DrillState = {
        ...yourMoveAt(A),
        status: 'opponent-to-move',
        moves: [...TRUNK, 'f8c5', 'c2c3'],
        fen: BAND.nodes[A].fen,
      };
      const s = playOpponentMove(atA, rng);
      expect(rng).toHaveBeenCalledTimes(1);
      expect(s.nodeId).toBe(A1);
      expect(s.moves).toEqual([...TRUNK, 'f8c5', 'c2c3', 'g8f6']);
    }
  });

  it('rng is called exactly once per tree opponent move over a whole line (0 in the trunk)', () => {
    const rng = vi.fn<Rng>(() => 0);
    let s = startDrill(TREE, BAND);
    for (const [learner, opp] of [['e2e4', true], ['g1f3', true], ['f1c4', false]] as const) {
      s = submitMove(s, learner);
      if (opp) s = playOpponentMove(s, rng);
    }
    expect(rng).toHaveBeenCalledTimes(0);
    expect(s.nodeId).toBe('root');

    s = playOpponentMove(s, rng); // root → A
    expect(rng).toHaveBeenCalledTimes(1);
    expect(s.nodeId).toBe(A);

    s = submitMove(s, 'c2c3');
    expect(rng).toHaveBeenCalledTimes(1);
    s = playOpponentMove(s, rng); // A → A1
    expect(rng).toHaveBeenCalledTimes(2);
    expect(s.nodeId).toBe(A1);

    s = submitMove(s, 'd2d4');
    expect(s.status).toBe('complete');
    s = playOpponentMove(s, rng); // no-op
    expect(rng).toHaveBeenCalledTimes(2);
  });

  it('resets wrongAttempts to 0 and leaves lastResult unchanged', () => {
    const s = playOpponentMove(rootState(BAND, { wrongAttempts: 3, lastResult: 'correct' }), fixed(0));
    expect(s.wrongAttempts).toBe(0);
    expect(s.lastResult).toBe('correct');

    const t = playOpponentMove(rootState(BAND, { wrongAttempts: 2, lastResult: null }), fixed(0));
    expect(t.wrongAttempts).toBe(0);
    expect(t.lastResult).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// submitMove results
// ---------------------------------------------------------------------------

describe('submitMove: wrong / illegal / correct', () => {
  it('legal but not expected → wrongAttempts + 1, lastResult wrong, fen/moves/status unchanged', () => {
    const s0 = startDrill(TREE, BAND);
    const s1 = submitMove(s0, 'd2d4');
    expect(s1).toEqual({ ...s0, wrongAttempts: 1, lastResult: 'wrong' });
    const s2 = submitMove(s1, 'g1f3'); // legal at the start, but the trunk wants e2e4
    expect(s2).toEqual({ ...s0, wrongAttempts: 2, lastResult: 'wrong' });
    expect(s2.fen).toBe(START_FEN);
    expect(s2.moves).toEqual([]);
    expect(s2.status).toBe('your-move');
    expect(expectedMove(s2)).toBe('e2e4');
  });

  it("illegal → lastResult 'illegal' only; wrongAttempts, fen, moves unchanged", () => {
    const s0 = startDrill(TREE, BAND);
    const wrong = submitMove(submitMove(s0, 'd2d4'), 'b1c3');
    expect(wrong.wrongAttempts).toBe(2);

    const ill = submitMove(wrong, 'e2e5');
    expect(ill).toEqual({ ...wrong, lastResult: 'illegal' });
    expect(ill.wrongAttempts).toBe(2);

    const ill2 = submitMove(ill, 'e7e5'); // a Black move with White to move
    expect(ill2).toEqual({ ...wrong, lastResult: 'illegal' });

    const ill3 = submitMove(startDrill(TREE, BAND), 'e2e5');
    expect(ill3.wrongAttempts).toBe(0);
    expect(ill3.lastResult).toBe('illegal');
    expect(ill3.moves).toEqual([]);
    expect(ill3.fen).toBe(START_FEN);
    expect(ill3.status).toBe('your-move');
  });

  it("correct after wrong attempts → move applied, wrongAttempts reset to 0, lastResult 'correct'", () => {
    const s0 = startDrill(TREE, BAND);
    const wrong = submitMove(submitMove(s0, 'd2d4'), 'b1c3');
    const ok = submitMove(wrong, 'e2e4');
    expect(ok.wrongAttempts).toBe(0);
    expect(ok.lastResult).toBe('correct');
    expect(ok.moves).toEqual(['e2e4']);
    expect(ok.fen).toBe(fenAfter(['e2e4']));
    expect(ok.status).toBe('opponent-to-move');
    expect(ok.nodeId).toBeNull();
  });

  it('correct after an illegal attempt also clears lastResult to correct', () => {
    const ill = submitMove(startDrill(TREE, BAND), 'e2e5');
    const ok = submitMove(ill, 'e2e4');
    expect(ok.lastResult).toBe('correct');
    expect(ok.moves).toEqual(['e2e4']);
  });

  it('in the tree: wrong keeps the node; correct plays learnerMove, keeps nodeId, opponent-to-move when node has children', () => {
    const s0 = yourMoveAt(A);
    expect(expectedMove(s0)).toBe('c2c3');

    const w = submitMove(s0, 'd2d4');
    expect(w).toEqual({ ...s0, wrongAttempts: 1, lastResult: 'wrong' });

    const ok = submitMove(w, 'c2c3');
    expect(ok.wrongAttempts).toBe(0);
    expect(ok.lastResult).toBe('correct');
    expect(ok.nodeId).toBe(A);
    expect(ok.moves).toEqual([...TRUNK, 'f8c5', 'c2c3']);
    expect(ok.fen).toBe(BAND.nodes[A].fen);
    expect(ok.status).toBe('opponent-to-move');
  });

  it('in the tree: illegal move leaves everything but lastResult', () => {
    const s0 = yourMoveAt(A, { wrongAttempts: 1, lastResult: 'wrong' });
    const ill = submitMove(s0, 'c4c5'); // a bishop can't move straight up a file
    expect(ill).toEqual({ ...s0, lastResult: 'illegal' });
  });
});

// ---------------------------------------------------------------------------
// Completion
// ---------------------------------------------------------------------------

describe('completion', () => {
  it("leaf with learnerMove null → 'complete' straight after the opponent move (depth 1)", () => {
    const s = playOpponentMove(rootState(BAND), fixed(0.999));
    expect(s.nodeId).toBe(C);
    expect(s.status).toBe('complete');
    expect(s.fen).toBe(BAND.nodes[C].fen);
    expect(s.moves).toEqual([...TRUNK, 'h7h6']);
    expect(s.wrongAttempts).toBe(0);
    expect(expectedMove(s)).toBeNull();
  });

  it("leaf with learnerMove null → 'complete' straight after the opponent move (depth 2)", () => {
    let s = playOpponentMove(rootState(BAND), fixed(0.5)); // boundary → B
    expect(s.nodeId).toBe(B);
    expect(s.status).toBe('your-move');
    expect(expectedMove(s)).toBe('d2d3');
    s = submitMove(s, 'd2d3');
    expect(s.status).toBe('opponent-to-move');
    s = playOpponentMove(s, fixed(0));
    expect(s.nodeId).toBe(B1);
    expect(s.status).toBe('complete');
    expect(s.moves).toEqual([...TRUNK, 'g8f6', 'd2d3', 'f8c5']);
    expect(s.fen).toBe(BAND.nodes[B1].fen);
  });

  it("correct move into a childless node → 'complete'", () => {
    let s = playOpponentMove(rootState(BAND), fixed(0)); // → A
    s = submitMove(s, 'c2c3');
    s = playOpponentMove(s, fixed(0)); // → A1
    expect(s.nodeId).toBe(A1);
    expect(s.status).toBe('your-move');
    expect(expectedMove(s)).toBe('d2d4');
    s = submitMove(s, 'd2d4');
    expect(s.status).toBe('complete');
    expect(s.nodeId).toBe(A1);
    expect(s.lastResult).toBe('correct');
    expect(s.wrongAttempts).toBe(0);
    expect(s.moves).toEqual([...TRUNK, 'f8c5', 'c2c3', 'g8f6', 'd2d4']);
    expect(s.fen).toBe(BAND.nodes[A1].fen);
    expect(expectedMove(s)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Guards and purity
// ---------------------------------------------------------------------------

describe('guards: calls in the wrong status are no-ops', () => {
  it('submitMove when opponent-to-move returns the same state', () => {
    const s = rootState(BAND);
    expect(submitMove(s, 'g8f6')).toBe(s);
    expect(submitMove(s, 'd2d4')).toBe(s);
  });

  it('submitMove when complete returns the same state', () => {
    const s = playOpponentMove(rootState(BAND), fixed(0.999));
    expect(s.status).toBe('complete');
    expect(submitMove(s, 'd2d4')).toBe(s);
  });

  it('playOpponentMove when your-move returns the same state and does not call rng', () => {
    const rng = fixed(0);
    const s = startDrill(TREE, BAND);
    expect(playOpponentMove(s, rng)).toBe(s);
    const t = yourMoveAt(A);
    expect(playOpponentMove(t, rng)).toBe(t);
    expect(rng).not.toHaveBeenCalled();
  });

  it('playOpponentMove when complete returns the same state and does not call rng', () => {
    const s = playOpponentMove(rootState(BAND), fixed(0.999));
    expect(s.status).toBe('complete');
    const rng = fixed(0);
    expect(playOpponentMove(s, rng)).toBe(s);
    expect(rng).not.toHaveBeenCalled();
  });

  it('expectedMove is null unless status is your-move', () => {
    expect(expectedMove(rootState(BAND))).toBeNull();
    expect(expectedMove(submitMove(startDrill(TREE, BAND), 'e2e4'))).toBeNull();
    expect(expectedMove(playOpponentMove(rootState(BAND), fixed(0.999)))).toBeNull();
  });
});

describe('purity: deep-frozen inputs are never mutated', () => {
  it('a full line from move 1 to complete, plus wrong and illegal attempts, on frozen inputs', () => {
    const band = deepFreeze(buildBand(
      [A, B, C],
      [
        { id: A, share: 0.25, games: 2500, children: [A1] },
        { id: A1, share: 0.5, games: 1250, children: [] },
        { id: B, share: 0.125, games: 1250, children: [B1] },
        { id: B1, share: 0.5, games: 625, children: [] },
        { id: C, share: 0.125, games: 1250, children: [] },
      ],
    ));
    const tree = deepFreeze(treeOf(band));
    const bandSnap = structuredClone(band);
    const treeSnap = structuredClone(tree);

    // every intermediate state is deep-frozen before being passed on, and snapshotted for comparison
    const states: DrillState[] = [];
    const snapshots: DrillState[] = [];
    const keep = (next: DrillState): DrillState => {
      const frozen = deepFreeze(next);
      states.push(frozen);
      snapshots.push(structuredClone(frozen));
      return frozen;
    };

    let s = keep(startDrill(tree, band));
    s = keep(submitMove(s, 'd2d4')); // wrong
    s = keep(submitMove(s, 'e2e5')); // illegal
    s = keep(submitMove(s, 'e2e4'));
    s = keep(playOpponentMove(s, () => 0));
    s = keep(submitMove(s, 'g1f3'));
    s = keep(playOpponentMove(s, () => 0));
    s = keep(submitMove(s, 'f1c4'));
    s = keep(playOpponentMove(s, () => 0)); // → A
    s = keep(submitMove(s, 'b1c3')); // wrong in tree
    s = keep(submitMove(s, 'c2c3'));
    s = keep(playOpponentMove(s, () => 0)); // → A1
    s = keep(submitMove(s, 'd2d4'));
    expect(s.status).toBe('complete');
    expect(s.nodeId).toBe(A1);

    // no-op paths on frozen state
    expect(submitMove(s, 'a2a3')).toBe(s);
    expect(playOpponentMove(s, () => 0)).toBe(s);

    expect(band).toEqual(bandSnap);
    expect(tree).toEqual(treeSnap);
    states.forEach((st, i) => expect(st).toEqual(snapshots[i]));
  });

  it('each transition returns a new object (not the input) when something changes', () => {
    const s0 = deepFreeze(startDrill(TREE, BAND));
    const wrong = submitMove(s0, 'd2d4');
    const ill = submitMove(s0, 'e2e5');
    const ok = submitMove(s0, 'e2e4');
    expect(wrong).not.toBe(s0);
    expect(ill).not.toBe(s0);
    expect(ok).not.toBe(s0);
    expect(s0.moves).toEqual([]);
    expect(s0.lastResult).toBeNull();
    expect(s0.wrongAttempts).toBe(0);
    const opp = playOpponentMove(deepFreeze(ok), () => 0);
    expect(opp).not.toBe(ok);
    expect(ok.moves).toEqual(['e2e4']);
  });
});

// ---------------------------------------------------------------------------
// mulberry32
// ---------------------------------------------------------------------------

describe('mulberry32', () => {
  const take = (rng: Rng, n: number) => Array.from({ length: n }, () => rng());

  it('same seed → same sequence (independent generators)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect(take(a, 50)).toEqual(take(b, 50));
  });

  it('different seeds → different sequences', () => {
    expect(take(mulberry32(42), 10)).not.toEqual(take(mulberry32(43), 10));
    expect(take(mulberry32(0), 10)).not.toEqual(take(mulberry32(1), 10));
  });

  it('is the standard mulberry32 (known first outputs)', () => {
    expect(take(mulberry32(42), 5)).toEqual([
      0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693, 0.17481389874592423,
    ]);
    expect(take(mulberry32(0), 3)).toEqual([0.26642920868471265, 0.0003297457005828619, 0.2232720274478197]);
  });

  it('every value is a finite number in [0, 1)', () => {
    for (const seed of [0, 1, 42, 2 ** 31 - 1, 0xdeadbeef]) {
      const values = take(mulberry32(seed), 10000);
      expect(values.every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...values)).toBeLessThan(1);
      expect(new Set(values).size).toBeGreaterThan(9900);
    }
  });
});

// ---------------------------------------------------------------------------
// startDrill with a target leaf (design-v2 spec §4.3 "Drill change" + §8.3)
// ---------------------------------------------------------------------------

/** Ancestors of `id` below the root, top-down, ending at `id` itself. */
function pathTo(band: BandTree, id: string): string[] {
  const path: string[] = [];
  for (let n = band.nodes[id]; n.id !== 'root'; n = band.nodes[n.parentId!]) path.unshift(n.id);
  return path;
}

/** Plays the drill to the end with the expected learner moves; records the node reached by each tree opponent move. */
function playOut(start: DrillState, rng: Rng, wrongFirst = false) {
  let s = start;
  const visited: string[] = [];
  const statuses: string[] = [];
  for (let step = 0; step < 60 && s.status !== 'complete'; step++) {
    if (s.status === 'your-move') {
      if (wrongFirst) {
        s = submitMove(s, 'a2a3' === expectedMove(s) ? 'h2h3' : 'a2a3'); // a legal non-book move
        s = submitMove(s, 'e1e8'); // illegal
      }
      s = submitMove(s, expectedMove(s)!);
    } else {
      const inTree = s.nodeId !== null;
      s = playOpponentMove(s, rng);
      if (inTree) visited.push(s.nodeId!);
    }
    statuses.push(s.status);
  }
  return { end: s, visited, statuses };
}

describe('startDrill with targetLeafId', () => {
  const TARGETS = [A1, B1, C] as const;

  it.each(TARGETS)('target %s: opponent follows the path, rng is never called, completes at the target', (target) => {
    // rng values that would steer the weighted pick away from each target at the root.
    for (const v of [0, 0.5, 0.999]) {
      const rng = fixed(v);
      const { end, visited, statuses } = playOut(startDrill(TREE, BAND, target), rng);
      expect(rng).not.toHaveBeenCalled();
      expect(visited).toEqual(pathTo(BAND, target));
      expect(end.status).toBe('complete');
      expect(end.nodeId).toBe(target);
      expect(end.moves).toEqual([...TRUNK, ...target.split('.')]);
      expect(end.fen).toBe(BAND.nodes[target].fen);
      expect(end.fen).toBe(fenAfter(end.moves));
      // 'complete' only once, on the last transition: never early on an ancestor.
      expect(statuses.filter((st) => st === 'complete')).toHaveLength(1);
      expect(statuses[statuses.length - 1]).toBe('complete');
    }
  });

  it('the start state is the same initial position as without a target', () => {
    const s = startDrill(TREE, BAND, A1);
    expect(s.fen).toBe(START_FEN);
    expect(s.moves).toEqual([]);
    expect(s.nodeId).toBeNull();
    expect(s.status).toBe('your-move');
    expect(s.wrongAttempts).toBe(0);
    expect(s.lastResult).toBeNull();
    expect(s.trunk).toEqual(TRUNK);
    expect(expectedMove(s)).toBe('e2e4');
  });

  it('the target survives wrong and illegal attempts along the way', () => {
    const rng = fixed(0); // would pick A at the root
    const { end, visited } = playOut(startDrill(TREE, BAND, B1), rng, true);
    expect(rng).not.toHaveBeenCalled();
    expect(visited).toEqual([B, B1]);
    expect(end.nodeId).toBe(B1);
    expect(end.status).toBe('complete');
  });

  it('target A1 (learner move ends the line): your-move at A1, then complete on 5.d4', () => {
    const rng = fixed(0.999); // would pick C at the root
    let s = startDrill(TREE, BAND, A1);
    for (const m of ['e2e4', 'g1f3']) s = playOpponentMove(submitMove(s, m), rng);
    s = submitMove(s, 'f1c4');
    s = playOpponentMove(s, rng);
    expect(s.nodeId).toBe(A);
    expect(s.status).toBe('your-move');
    s = playOpponentMove(submitMove(s, 'c2c3'), rng);
    expect(s.nodeId).toBe(A1);
    expect(s.status).toBe('your-move');
    expect(expectedMove(s)).toBe('d2d4');
    s = submitMove(s, 'd2d4');
    expect(s.status).toBe('complete');
    expect(rng).not.toHaveBeenCalled();
  });

  it.each([
    ['nope', 'unknown id'],
    ['', 'empty id'],
    ['root', 'root that has children'],
    [A, 'inner node A'],
    [B, 'inner node B'],
    ['f8c5', 'a prefix of a real id'],
    [`${A1}.e8g8`, 'an extension of a leaf id'],
  ])('throws for %j (%s)', (target, _why) => {
    expect(() => startDrill(TREE, BAND, target)).toThrow();
  });

  it('throws for a leaf id that exists only in another band', () => {
    expect(() => startDrill(BARE_TREE, BARE_BAND, A1)).toThrow();
  });

  it("'root' is a valid target only for a root with no children; the trunk then completes at root", () => {
    const rng = fixed(0.5);
    const { end, visited } = playOut(startDrill(BARE_TREE, BARE_BAND, 'root'), rng);
    expect(end.status).toBe('complete');
    expect(end.nodeId).toBe('root');
    expect(end.moves).toEqual(TRUNK);
    expect(visited).toEqual([]);
    expect(rng).not.toHaveBeenCalled();
  });

  it('without a target (omitted or undefined) behaviour is unchanged: weighted pick with one rng call', () => {
    expect(startDrill(TREE, BAND, undefined)).toEqual(startDrill(TREE, BAND));
    for (const s0 of [startDrill(TREE, BAND), startDrill(TREE, BAND, undefined)]) {
      const rng = fixed(0.999);
      let s = s0;
      for (const m of ['e2e4', 'g1f3']) s = playOpponentMove(submitMove(s, m), rng);
      s = submitMove(s, 'f1c4');
      expect(s.nodeId).toBe('root');
      s = playOpponentMove(s, rng);
      expect(rng).toHaveBeenCalledTimes(1);
      expect(s.nodeId).toBe(C);
      expect(s.status).toBe('complete');
    }
  });

  it('two drills on the same band with different targets do not interfere', () => {
    const rng = fixed(0);
    const toC = playOut(startDrill(TREE, BAND, C), rng);
    const toB1 = playOut(startDrill(TREE, BAND, B1), rng);
    expect(toC.end.nodeId).toBe(C);
    expect(toB1.end.nodeId).toBe(B1);
    expect(rng).not.toHaveBeenCalled();
  });

  it('deep-frozen tree and band are not mutated by a targeted drill', () => {
    const band = deepFreeze(buildBand(
      [A, B, C],
      [
        { id: A, share: 0.25, games: 2500, children: [A1] },
        { id: A1, share: 0.5, games: 1250, children: [] },
        { id: B, share: 0.125, games: 1250, children: [B1] },
        { id: B1, share: 0.5, games: 625, children: [] },
        { id: C, share: 0.125, games: 1250, children: [] },
      ],
    ));
    const tree = deepFreeze(treeOf(band));
    const bandSnap = structuredClone(band);
    const treeSnap = structuredClone(tree);
    let s = deepFreeze(startDrill(tree, band, B1));
    for (let step = 0; step < 60 && s.status !== 'complete'; step++) {
      s = deepFreeze(s.status === 'your-move' ? submitMove(s, expectedMove(s)!) : playOpponentMove(s, () => 0));
    }
    expect(s.nodeId).toBe(B1);
    expect(band).toEqual(bandSnap);
    expect(tree).toEqual(treeSnap);
  });
});

// ---------------------------------------------------------------------------
// Black: the drill generalised by side to move (black-side spec "Drill")
// ---------------------------------------------------------------------------

/** 3…Bc5, your first move after the trunk: the band line is the trunk plus it. */
const FIRST = 'f8c5';
const BAND_LINE = [...TRUNK, FIRST];
// Ids are paths after the band line. White's replies at the root, each answered by your move (or not).
const W1 = 'c2c3.g8f6'; //            4.c3 → you 4…Nf6; has one child
const W1a = 'c2c3.g8f6.d2d4.e5d4'; // 5.d4 → you 5…exd4; childless (your move completes)
const W2 = 'b2b4.c5b4'; //            4.b4 → you 4…Bxb4; childless (your move completes)
const W3 = 'd2d3'; //                 4.d3, learnerMove null (completes on White's move)

const BLACK_BAND = buildBand(
  [W1, W2, W3],
  [
    { id: W1, share: 0.25, games: 2500, children: [W1a] },
    { id: W1a, share: 0.5, games: 1250, children: [] },
    { id: W2, share: 0.125, games: 1250, children: [] },
    { id: W3, share: 0.125, games: 1250, children: [] },
  ],
  FIRST,
);
const BLACK_TREE = treeOf(BLACK_BAND, 'black');

describe('a Black drill', () => {
  it('starts in the initial position with the opponent to move; its trunk field holds the band line', () => {
    const s = startDrill(BLACK_TREE, BLACK_BAND);
    expect(s.side).toBe('black');
    expect(s.trunk).toEqual(BAND_LINE);
    expect(s.fen).toBe(START_FEN);
    expect(s.moves).toEqual([]);
    expect(s.nodeId).toBeNull();
    expect(s.status).toBe('opponent-to-move');
    expect(expectedMove(s)).toBeNull();
  });

  it('the band line alternates: White plays e4, Nf3, Bc4 without rng; you play e5, Nc6, then your first move', () => {
    const rng = fixed(0.5);
    let s = startDrill(BLACK_TREE, BLACK_BAND);
    const yours: string[] = [];
    const theirs: string[] = [];
    for (let i = 0; i < 3; i++) {
      expect(s.status).toBe('opponent-to-move');
      s = playOpponentMove(s, rng);
      theirs.push(s.moves[s.moves.length - 1]);
      expect(s.fen).toBe(fenAfter(s.moves));
      expect(s.nodeId).toBeNull();
      expect(s.status).toBe('your-move');
      const exp = expectedMove(s)!;
      yours.push(exp);
      s = submitMove(s, exp);
      expect(s.lastResult).toBe('correct');
      expect(s.fen).toBe(fenAfter(s.moves));
    }
    expect(theirs).toEqual(['e2e4', 'g1f3', 'f1c4']);
    expect(yours).toEqual(['e7e5', 'b8c6', FIRST]);
    expect(rng).not.toHaveBeenCalled();
    // After your first move the node is the root, and White's replies come next.
    expect(s.moves).toEqual(BAND_LINE);
    expect(s.nodeId).toBe('root');
    expect(s.status).toBe('opponent-to-move');
    expect(s.fen).toBe(BLACK_BAND.nodes.root.fen);
  });

  it('a root leaf (no first move, no replies) completes when White plays the last trunk move', () => {
    const band = buildBand([], []); // a thin trunk position: the root is the trunk end, with Black to move
    const tree = treeOf(band, 'black');
    for (const target of [undefined, 'root']) {
      const rng = fixed(0);
      let s = startDrill(tree, band, target);
      expect(s.trunk).toEqual(TRUNK);
      s = playOpponentMove(s, rng); // 1.e4
      s = submitMove(s, 'e7e5');
      s = playOpponentMove(s, rng); // 2.Nf3
      s = submitMove(s, 'b8c6');
      expect(s.status).toBe('opponent-to-move');
      s = playOpponentMove(s, rng); // 3.Bc4 ends the trunk
      expect(s.moves).toEqual(TRUNK);
      expect(s.fen).toBe(ROOT_FEN);
      expect(s.nodeId).toBe('root');
      expect(s.status).toBe('complete');
      expect(expectedMove(s)).toBeNull();
      expect(rng).not.toHaveBeenCalled();
    }
  });

  it('your first move is yours to find: another legal move is wrong, a White move illegal, then 3…Bc5 reaches the root', () => {
    let s = startDrill(BLACK_TREE, BLACK_BAND);
    for (const m of ['e7e5', 'b8c6']) s = submitMove(playOpponentMove(s, fixed(0)), m);
    s = playOpponentMove(s, fixed(0)); // 3.Bc4
    expect(expectedMove(s)).toBe(FIRST);
    const wrong = submitMove(s, 'g8f6'); // 3…Nf6: legal, but not this level's first move
    expect(wrong).toEqual({ ...s, wrongAttempts: 1, lastResult: 'wrong' });
    const illegal = submitMove(wrong, 'd2d4'); // a White move with Black to move
    expect(illegal).toEqual({ ...wrong, lastResult: 'illegal' });
    const ok = submitMove(illegal, FIRST);
    expect(ok.lastResult).toBe('correct');
    expect(ok.wrongAttempts).toBe(0);
    expect(ok.nodeId).toBe('root');
    expect(ok.status).toBe('opponent-to-move');
  });

  it.each([W1a, W2, W3])('target %s: White follows the path without rng and the line completes there', (target) => {
    for (const v of [0, 0.5, 0.999]) {
      const rng = fixed(v);
      const { end, visited, statuses } = playOut(startDrill(BLACK_TREE, BLACK_BAND, target), rng);
      expect(rng).not.toHaveBeenCalled();
      expect(visited).toEqual(pathTo(BLACK_BAND, target));
      expect(end.status).toBe('complete');
      expect(end.nodeId).toBe(target);
      expect(end.moves).toEqual([...BAND_LINE, ...target.split('.')]);
      expect(end.fen).toBe(BLACK_BAND.nodes[target].fen);
      expect(statuses.filter((st) => st === 'complete')).toHaveLength(1);
    }
  });

  it('a whole line: you answer each White reply with the node\'s move; the last one completes it', () => {
    let s = startDrill(BLACK_TREE, BLACK_BAND, W1a);
    for (const m of ['e7e5', 'b8c6', FIRST]) s = submitMove(playOpponentMove(s, fixed(0)), m);
    s = playOpponentMove(s, fixed(0)); // 4.c3
    expect(s.nodeId).toBe(W1);
    expect(s.status).toBe('your-move');
    expect(expectedMove(s)).toBe('g8f6');
    s = playOpponentMove(submitMove(s, 'g8f6'), fixed(0)); // 5.d4
    expect(s.nodeId).toBe(W1a);
    expect(expectedMove(s)).toBe('e5d4');
    s = submitMove(s, 'e5d4');
    expect(s.status).toBe('complete');
    expect(s.moves).toEqual([...BAND_LINE, 'c2c3', 'g8f6', 'd2d4', 'e5d4']);
  });

  it('without a target, White picks its reply at the root by share with one rng call', () => {
    for (const [v, child] of [[0, W1], [0.5, W2], [0.999, W3]] as const) {
      const rng = fixed(v);
      let s = startDrill(BLACK_TREE, BLACK_BAND);
      for (const m of ['e7e5', 'b8c6', FIRST]) s = submitMove(playOpponentMove(s, rng), m);
      expect(rng).not.toHaveBeenCalled();
      s = playOpponentMove(s, rng);
      expect(rng).toHaveBeenCalledTimes(1);
      expect(s.nodeId).toBe(child);
      expect(s.status).toBe(child === W3 ? 'complete' : 'your-move');
    }
  });
});

describe('side defaults to White', () => {
  it('a White drill records its side', () => {
    expect(startDrill(TREE, BAND).side).toBe('white');
  });

  it('a state without `side` drills as White: you play the trunk and reach the root', () => {
    const { side: _side, ...noSide } = startDrill(TREE, BAND);
    let s: DrillState = noSide;
    expect(s.side).toBeUndefined();
    for (const m of ['e2e4', 'g1f3']) {
      s = submitMove(s, m);
      expect(s.status).toBe('opponent-to-move');
      s = playOpponentMove(s, fixed(0));
      expect(s.status).toBe('your-move');
    }
    s = submitMove(s, 'f1c4');
    expect(s.nodeId).toBe('root');
    expect(s.status).toBe('opponent-to-move');
  });
});
