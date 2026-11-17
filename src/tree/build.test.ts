import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { addMistakes, buildTree, buildOpeningTree } from './build';
import { ITALIAN, MISTAKE_RATINGS, SPEEDS, TREE_PARAMS, TREE_RATINGS, treeParams } from '../openings';
import type { TreeParams } from '../openings';
import type { BandTree, Evaluation, ExplorerClient, ExplorerMove, ExplorerPosition, Opening, PositionEvaluator, TreeNode } from './types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** The spec's tuned params (§4.1), spelled out so the tests don't depend on TREE_PARAMS being right. */
const BASE: TreeParams = {
  minShare: 0.05,
  maxChildren: 5,
  minPathShare: 0.05,
  minGames: 300,
  maxDepth: 6,
  minLearnerShare: 0.05,
  pickMargin: 20,
  minMistakeShare: 0.02,
  minMistakeGain: 100,
  maxMistakes: 3,
};
const params =(over: Partial<TreeParams> = {}): TreeParams => ({ ...BASE, ...over });

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
/** The nine Lichess rating groups, pooled (spelled out so the tests don't depend on TREE_RATINGS being right). */
const RATINGS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500];
/** The groups under 1400, where the mistakes come from (spelled out like RATINGS). */
const LOW = [0, 1000, 1200];

/** 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move. */
const ROOT_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

/** Trunk reaching a position where Black can castle short (…Bc5 4.c3 Nf6 5.d3). */
const CASTLE: Parameters<typeof buildTree>[0] = {
  id: 'castle-test',
  name: 'Castle Test',
  learner: 'white',
  trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3'],
};

/**
 * The Italian as Black: you're to move after the trunk, so the root carries your first move. A fixture since no
 * shipped opening does this any more (ADR 0002); the builder keeps supporting it for "as White" versions.
 */
const ITALIAN_BLACK: Parameters<typeof buildTree>[0] = {
  id: 'italian-black',
  name: 'Italian Game',
  learner: 'black',
  trunk: TRUNK,
};

/** Trunk reaching a position where Black's b2 pawn can capture-promote on a1 or c1. */
const PROMO: Parameters<typeof buildTree>[0] = {
  id: 'promo-test',
  name: 'Promo Test',
  learner: 'white',
  trunk: ['g1f3', 'a7a5', 'f3g1', 'a5a4', 'g1f3', 'a4a3', 'f3g1', 'a3b2', 'g1f3'],
};

const O_ROOT: Opening = { eco: 'C50', name: 'Italian Game' };

/** Explorer position whose total (white + draws + black) is exactly `total`, split over all three fields. */
function P(total: number, moves: ExplorerMove[], opening: Opening | null = null): ExplorerPosition {
  const white = Math.floor(total * 0.4);
  const draws = Math.floor(total * 0.25);
  return { white, draws, black: total - white - draws, moves, opening };
}

/** Explorer move with `games` games and learnerScore ≈ `score` (no draws). */
function M(uci: string, san: string, games: number, score = 0.5, opening: Opening | null = null): ExplorerMove {
  const white = Math.round(games * score);
  return { uci, san, white, draws: 0, black: games - white, opening };
}

/** Explorer move with explicit W/D/L counts. */
function W(uci: string, san: string, white: number, draws: number, black: number): ExplorerMove {
  return { uci, san, white, draws, black, opening: null };
}

function playUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

function replay(play: string[]): Chess {
  const chess = new Chess();
  for (const uci of play) playUci(chess, uci);
  return chess;
}

/**
 * Builds the fake's Map keyed by play.join(','). Every key path and every move's SAN is checked
 * against chess.js so a fixture can't silently contain an illegal line (pass check=false to
 * deliberately plant an illegal SAN).
 */
function fixtures(trunk: string[]) {
  const map = new Map<string, ExplorerPosition>();
  function add(post: string[], pos: ExplorerPosition, check = true) {
    const play = [...trunk, ...post];
    const chess = replay(play);
    if (check) {
      for (const m of pos.moves) {
        const probe = new Chess(chess.fen());
        const r = probe.move(m.san);
        const std = r.from + r.to + (r.promotion ?? '');
        if (std !== m.uci && !r.san.startsWith('O-O')) {
          throw new Error(`fixture bug: ${m.san} is ${std}, not ${m.uci}`);
        }
      }
    }
    map.set(play.join(','), pos);
  }
  return { map, add };
}

interface Call {
  play: string[];
  ratings: number[];
}

/** Fake ExplorerClient: Map keyed by play.join(','), records every call, unknown key throws. */
function fakeClient(map: Map<string, ExplorerPosition>, events?: string[]) {
  const calls: Call[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const client: ExplorerClient = {
    async position(play, ratings) {
      calls.push({ play: [...play], ratings: [...ratings] });
      events?.push(`call:${ratings.join(',')}`);
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await new Promise((resolve) => setTimeout(resolve, 0));
        const pos = map.get(play.join(','));
        if (!pos) throw new Error(`fake explorer: unexpected position ${play.join(',')}`);
        return structuredClone(pos);
      } finally {
        inFlight--;
      }
    },
  };
  return {
    client,
    calls,
    keys: () => calls.map((c) => c.play.join(',')),
    maxInFlight: () => maxInFlight,
  };
}

const keyOf = (trunk: string[]) => (...post: string[]) => [...trunk, ...post].join(',');
const k = keyOf(TRUNK);

function node(band: BandTree, id: string): TreeNode {
  const n = band.nodes[id];
  if (!n) throw new Error(`no node ${id}; have ${Object.keys(band.nodes).join(' | ')}`);
  return n;
}

const ids = (band: BandTree) => Object.keys(band.nodes).sort();

/** chess.js FEN after TRUNK + post (standard UCI). */
const fenAt = (...post: string[]): string => replay([...TRUNK, ...post]).fen();

/** Evaluations keyed by the chess.js FEN after TRUNK + post. */
function evalMap(entries: Array<[string[], Evaluation]>): Map<string, Evaluation> {
  return new Map(entries.map(([post, ev]): [string, Evaluation] => [fenAt(...post), ev]));
}

/** Fake PositionEvaluator: Map fen → Evaluation; records each evaluateMany call's fens; an unknown fen throws. */
function fakeEvaluator(evals: Map<string, Evaluation>) {
  const calls: string[][] = [];
  const evaluator: PositionEvaluator = {
    async evaluateMany(fens) {
      calls.push([...fens]);
      await new Promise((resolve) => setTimeout(resolve, 0));
      return fens.map((fen) => {
        const ev = evals.get(fen);
        if (!ev) throw new Error(`fake evaluator: unexpected fen ${fen}`);
        return structuredClone(ev);
      });
    },
  };
  return { evaluator, calls };
}

function logSink() {
  const lines: string[] = [];
  return {
    lines,
    log: (msg: string) => {
      lines.push(msg);
    },
    picks: () => lines.filter((l) => l.startsWith('[pick] ')),
  };
}


// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe('openings constants', () => {
  it('ITALIAN, TREE_RATINGS (the nine groups, pooled), SPEEDS and TREE_PARAMS match the spec', () => {
    expect(ITALIAN).toEqual({ id: 'italian', name: 'Italian Game', learner: 'white', trunk: TRUNK, blurb: expect.any(String) });
    expect(TREE_RATINGS).toEqual(RATINGS);
    expect(MISTAKE_RATINGS).toEqual(LOW);
    expect(SPEEDS).toEqual(['blitz', 'rapid', 'classical']);
    expect(TREE_PARAMS).toEqual(BASE);
  });
});

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

describe('buildTree: root', () => {
  it('first call is the trunk with the pooled ratings; the tree is the all-ratings entry; root fields come from the trunk position', async () => {
    const fx = fixtures(TRUNK);
    // 299 < minGames, so the root is a leaf and nothing else is fetched.
    fx.add([], P(299, [M('f8c5', 'Bc5', 200)], O_ROOT));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params());

    expect(fake.calls).toEqual([{ play: TRUNK, ratings: RATINGS }]);
    expect(band.bandId).toBe('all');
    expect(band.label).toBe('All ratings');
    expect(band.ratings).toEqual(RATINGS);
    expect(band.rootId).toBe('root');
    expect(ids(band)).toEqual(['root']);
    expect(band.nodes.root).toEqual({
      id: 'root',
      parentId: null,
      depth: 0,
      ply: 5,
      fen: ROOT_FEN,
      opponentMove: null,
      learnerMove: null,
      pathShare: 1,
      games: 299, // total(rootPos) = white + draws + black
      opening: O_ROOT,
      children: [],
    });
  });

  it('a root position with exactly minGames games is expanded', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(300, [M('f8c5', 'Bc5', 300)]));
    fx.add(['f8c5'], P(0, []));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params());

    expect(node(band, 'root').children).toEqual(['f8c5']);
    expect(fake.keys()).toEqual([k(), k('f8c5')]);
  });

  it('maxDepth 0 makes the root a leaf without any further call', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 600), M('g8f6', 'Nf6', 400)]));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 0 }));

    expect(ids(band)).toEqual(['root']);
    expect(node(band, 'root').children).toEqual([]);
    expect(fake.keys()).toEqual([k()]);
  });
});

// ---------------------------------------------------------------------------
// Candidate filtering / ordering
// ---------------------------------------------------------------------------

/** Root total 1000; the listed moves only sum to 900 (shares must use total(pos), not the listed sum). */
function filteringFixture() {
  const fx = fixtures(TRUNK);
  fx.add(
    [],
    P(1000, [
      M('h7h6', 'h6', 150),
      M('f8c5', 'Bc5', 300),
      M('g8f6', 'Nf6', 150), // ties with h6; h6 is first in explorer order
      M('d7d6', 'd6', 100),
      M('c6d4', 'Nd4', 60),
      M('f8e7', 'Be7', 50), // share exactly 0.05 -> kept
      M('a7a6', 'a6', 49), // share 0.049 -> dropped
      M('g7g6', 'g6', 41), // dropped
    ]),
  );
  for (const opp of ['h7h6', 'f8c5', 'g8f6', 'd7d6', 'c6d4', 'f8e7']) {
    fx.add([opp], P(500, [M('d2d3', 'd3', 500)]));
  }
  return fx;
}

describe('buildTree: candidate filtering and ordering', () => {
  it('keeps moves with share >= minShare (0.05 kept, 0.049 dropped), shares computed against total(pos)', async () => {
    const fake = fakeClient(filteringFixture().map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxChildren: 10, maxDepth: 1 }));

    const root = node(band, 'root');
    expect(root.children).toEqual([
      'f8c5.d2d3',
      'h7h6.d2d3',
      'g8f6.d2d3',
      'd7d6.d2d3',
      'c6d4.d2d3',
      'f8e7.d2d3',
    ]);
    const shares = root.children.map((id) => node(band, id).opponentMove!.share);
    const expected = [0.3, 0.15, 0.15, 0.1, 0.06, 0.05];
    shares.forEach((s, i) => expect(s).toBeCloseTo(expected[i], 12));
    // a6 / g6 are never fetched (the fake would throw on them anyway).
    expect(fake.keys()).toEqual([k(), k('f8c5'), k('h7h6'), k('g8f6'), k('d7d6'), k('c6d4'), k('f8e7')]);
  });

  it('orders children by games descending, ties keep the explorer order (h6 before Nf6)', async () => {
    const fake = fakeClient(filteringFixture().map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxChildren: 10, maxDepth: 1 }));

    const sans = node(band, 'root').children.map((id) => node(band, id).opponentMove!.san);
    expect(sans).toEqual(['Bc5', 'h6', 'Nf6', 'd6', 'Nd4', 'Be7']);
    const games = node(band, 'root').children.map((id) => node(band, id).games);
    expect(games).toEqual([300, 150, 150, 100, 60, 50]);
  });

  it('caps children at maxChildren after sorting and never fetches the cut moves', async () => {
    const fake = fakeClient(filteringFixture().map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxChildren: 3, maxDepth: 1 }));

    expect(node(band, 'root').children).toEqual(['f8c5.d2d3', 'h7h6.d2d3', 'g8f6.d2d3']);
    expect(ids(band)).toEqual(['f8c5.d2d3', 'g8f6.d2d3', 'h7h6.d2d3', 'root']);
    expect(fake.keys()).toEqual([k(), k('f8c5'), k('h7h6'), k('g8f6')]);
  });

  it('with the default maxChildren of 5, the sixth qualifying move (Be7 at exactly 5%) is cut', async () => {
    const fake = fakeClient(filteringFixture().map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 1 }));

    expect(node(band, 'root').children).toEqual([
      'f8c5.d2d3',
      'h7h6.d2d3',
      'g8f6.d2d3',
      'd7d6.d2d3',
      'c6d4.d2d3',
    ]);
    expect(fake.calls).toHaveLength(6);
  });
});

// ---------------------------------------------------------------------------
// share / pathShare / games
// ---------------------------------------------------------------------------

describe('buildTree: share, pathShare and games', () => {
  it('share = games(m)/total(pos) counting draws; pathShare multiplies down; games = games(m)', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], {
      white: 400,
      draws: 100,
      black: 500, // total 1000
      moves: [W('f8c5', 'Bc5', 150, 50, 200) /* 400 */, W('g8f6', 'Nf6', 100, 60, 90) /* 250 */],
      opening: null,
    });
    fx.add(['f8c5'], P(395, [M('c2c3', 'c3', 300)])); // reply total differs from games(m)=400 on purpose
    fx.add(['f8c5', 'c2c3'], {
      white: 300,
      draws: 200,
      black: 300, // total 800
      moves: [W('g8f6', 'Nf6', 250, 100, 250) /* 600 */, W('d7d6', 'd6', 80, 40, 80) /* 200 */],
      opening: null,
    });
    fx.add(['f8c5', 'c2c3', 'g8f6'], P(600, [M('d2d4', 'd4', 600)]));
    fx.add(['f8c5', 'c2c3', 'd7d6'], P(200, [M('d2d4', 'd4', 200)])); // < minGames -> learnerMove null
    fx.add(['g8f6'], P(250, [M('d2d3', 'd3', 250)])); // < minGames -> learnerMove null
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 2 }));

    expect(ids(band)).toEqual(['f8c5.c2c3', 'f8c5.c2c3.d7d6', 'f8c5.c2c3.g8f6.d2d4', 'g8f6', 'root']);

    const root = node(band, 'root');
    expect(root.games).toBe(1000);
    expect(root.pathShare).toBe(1);
    expect(root.children).toEqual(['f8c5.c2c3', 'g8f6']);

    const a = node(band, 'f8c5.c2c3');
    expect(a.opponentMove).toEqual({ san: 'Bc5', uci: 'f8c5', share: expect.closeTo(0.4, 12), games: 400 });
    expect(a.learnerMove).toEqual({ san: 'c3', uci: 'c2c3', games: 300 });
    expect(a.games).toBe(400);
    expect(a.pathShare).toBeCloseTo(0.4, 12);
    expect(a.children).toEqual(['f8c5.c2c3.g8f6.d2d4', 'f8c5.c2c3.d7d6']);

    const a1 = node(band, 'f8c5.c2c3.g8f6.d2d4');
    expect(a1.opponentMove).toEqual({ san: 'Nf6', uci: 'g8f6', share: expect.closeTo(0.75, 12), games: 600 });
    expect(a1.learnerMove).toEqual({ san: 'd4', uci: 'd2d4', games: 600 });
    expect(a1.games).toBe(600);
    expect(a1.pathShare).toBeCloseTo(0.3, 12);

    const a2 = node(band, 'f8c5.c2c3.d7d6');
    expect(a2.opponentMove).toEqual({ san: 'd6', uci: 'd7d6', share: expect.closeTo(0.25, 12), games: 200 });
    expect(a2.learnerMove).toBeNull();
    expect(a2.games).toBe(200);
    expect(a2.pathShare).toBeCloseTo(0.1, 12);

    const b = node(band, 'g8f6');
    expect(b.opponentMove).toEqual({ san: 'Nf6', uci: 'g8f6', share: expect.closeTo(0.25, 12), games: 250 });
    expect(b.learnerMove).toBeNull();
    expect(b.games).toBe(250);
    expect(b.pathShare).toBeCloseTo(0.25, 12);
  });
});

// ---------------------------------------------------------------------------
// Leaves
// ---------------------------------------------------------------------------

describe('buildTree: leaves', () => {
  it('a child whose next position has < minGames games keeps its learnerMove but gets no children', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 700)]));
    fx.add(['f8c5'], P(700, [M('c2c3', 'c3', 500)]));
    fx.add(['f8c5', 'c2c3'], P(299, [M('g8f6', 'Nf6', 200)])); // 299 < 300: stop here
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params());

    expect(ids(band)).toEqual(['f8c5.c2c3', 'root']);
    const child = node(band, 'f8c5.c2c3');
    expect(child.learnerMove).toEqual({ san: 'c3', uci: 'c2c3', games: 500 });
    expect(child.children).toEqual([]);
    expect(fake.keys()).toEqual([k(), k('f8c5'), k('f8c5', 'c2c3')]);
  });

  it('a reply position with < minGames games or no moves gives learnerMove null and a leaf, with no further call', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 400), M('g8f6', 'Nf6', 300), M('h7h6', 'h6', 200)]));
    fx.add(['f8c5'], P(299, [M('c2c3', 'c3', 299)])); // one game short
    fx.add(['g8f6'], P(5000, [])); // plenty of games but no moves
    fx.add(['h7h6'], P(300, [M('d2d3', 'd3', 300)])); // exactly minGames -> learner reply set
    fx.add(['h7h6', 'd2d3'], P(0, []));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params());

    expect(node(band, 'root').children).toEqual(['f8c5', 'g8f6', 'h7h6.d2d3']);

    const bc5 = node(band, 'f8c5');
    expect(bc5.learnerMove).toBeNull();
    expect(bc5.children).toEqual([]);
    expect(bc5.parentId).toBe('root');
    expect(bc5.depth).toBe(1);
    expect(bc5.ply).toBe(6);
    expect(bc5.fen).toBe('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4');

    const nf6 = node(band, 'g8f6');
    expect(nf6.learnerMove).toBeNull();
    expect(nf6.children).toEqual([]);
    expect(nf6.ply).toBe(6);
    expect(nf6.fen).toBe('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4');

    const h6 = node(band, 'h7h6.d2d3');
    expect(h6.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 300 });
    expect(h6.ply).toBe(7);

    expect(fake.keys()).toEqual([k(), k('f8c5'), k('g8f6'), k('h7h6'), k('h7h6', 'd2d3')]);
  });

  it('minPathShare stops expansion (product of shares, >= keeps going) but learnerMove is still set and no extra call is made', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 600), M('g8f6', 'Nf6', 250), M('h7h6', 'h6', 150)]));
    // Bc5: pathShare 0.6 -> expanded
    fx.add(['f8c5'], P(600, [M('c2c3', 'c3', 600)]));
    fx.add(['f8c5', 'c2c3'], P(1000, [M('g8f6', 'Nf6', 300)])); // share 0.3 but pathShare 0.18 < 0.25
    fx.add(['f8c5', 'c2c3', 'g8f6'], P(300, [M('d2d4', 'd4', 300)]));
    // Nf6: pathShare exactly 0.25 -> expanded
    fx.add(['g8f6'], P(500, [M('d2d3', 'd3', 500)]));
    fx.add(['g8f6', 'd2d3'], P(0, []));
    // h6: pathShare 0.15 < 0.25 -> not expanded
    fx.add(['h7h6'], P(400, [M('d2d3', 'd3', 400)]));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ minPathShare: 0.25 }));

    const h6 = node(band, 'h7h6.d2d3');
    expect(h6.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 400 });
    expect(h6.children).toEqual([]);
    expect(h6.pathShare).toBeCloseTo(0.15, 12);

    const deep = node(band, 'f8c5.c2c3.g8f6.d2d4');
    expect(deep.learnerMove).toEqual({ san: 'd4', uci: 'd2d4', games: 300 });
    expect(deep.children).toEqual([]);
    expect(deep.pathShare).toBeCloseTo(0.18, 12);

    expect(node(band, 'g8f6.d2d3').children).toEqual([]);

    expect(fake.keys()).toEqual([
      k(),
      k('f8c5'),
      k('f8c5', 'c2c3'),
      k('f8c5', 'c2c3', 'g8f6'),
      k('g8f6'),
      k('g8f6', 'd2d3'),
      k('h7h6'),
    ]);
  });

  it('maxDepth: children at maxDepth get a learnerMove but are never expanded', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    fx.add(['g8f6'], P(1000, [M('d2d3', 'd3', 1000)]));
    fx.add(['g8f6', 'd2d3'], P(1000, [M('f8e7', 'Be7', 1000)]));
    fx.add(['g8f6', 'd2d3', 'f8e7'], P(1000, [M('c2c3', 'c3', 1000)]));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 2 }));

    expect(ids(band)).toEqual(['g8f6.d2d3', 'g8f6.d2d3.f8e7.c2c3', 'root']);
    const leaf = node(band, 'g8f6.d2d3.f8e7.c2c3');
    expect(leaf.depth).toBe(2);
    expect(leaf.learnerMove).toEqual({ san: 'c3', uci: 'c2c3', games: 1000 });
    expect(leaf.children).toEqual([]);
    expect(Math.max(...Object.values(band.nodes).map((n) => n.depth))).toBe(2);
    expect(fake.keys()).toEqual([k(), k('g8f6'), k('g8f6', 'd2d3'), k('g8f6', 'd2d3', 'f8e7')]);
  });

  it('maxDepth 1: the root children are leaves with a learnerMove and no next-position call', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    fx.add(['g8f6'], P(1000, [M('d2d3', 'd3', 1000)]));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 1 }));

    const child = node(band, 'g8f6.d2d3');
    expect(child.depth).toBe(1);
    expect(child.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 1000 });
    expect(child.children).toEqual([]);
    expect(fake.keys()).toEqual([k(), k('g8f6')]);
  });
});

// ---------------------------------------------------------------------------
// Your move (ADR 0009): the engine's best of the moves played, near-ties to the more popular
// ---------------------------------------------------------------------------

/** After 3…Nf6, White's moves in explorer order (total 10000): 4.d3 is the most played. */
const NF6_REPLIES = (): ExplorerMove[] => [
  M('d2d3', 'd3', 4000),
  M('f3g5', 'Ng5', 2500),
  M('b1c3', 'Nc3', 2000),
  M('d2d4', 'd4', 1000),
];
const D3 = { san: 'd3', uci: 'd2d3', games: 4000 };
const NG5 = { san: 'Ng5', uci: 'f3g5', games: 2500 };
const NC3 = { san: 'Nc3', uci: 'b1c3', games: 2000 };

/**
 * Root's only move is 3…Nf6; your move is picked in the position after it (total `total`) from `replies`, scored by
 * `evals` (White's view, keyed by White's standard uci after 3…Nf6). maxDepth 1 makes the child a leaf (the line
 * doesn't continue), so it's two client calls and one decision; `continues` sets maxDepth 2 and stubs every
 * position after your move with a thin one. `evaluator` replaces the fake built from `evals`.
 */
async function pickAfterNf6(
  replies: ExplorerMove[],
  evals: Record<string, Evaluation> | null,
  opts: { total?: number; over?: Partial<TreeParams>; continues?: boolean; evaluator?: PositionEvaluator } = {},
) {
  const fx = fixtures(TRUNK);
  fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
  fx.add(['g8f6'], P(opts.total ?? 10000, replies));
  if (opts.continues) for (const m of replies) fx.add(['g8f6', m.uci], P(100, []));
  const fake = fakeClient(fx.map);
  const ev = evals && fakeEvaluator(evalMap(Object.entries(evals).map(([uci, e]): [string[], Evaluation] => [['g8f6', uci], e])));
  const sink = logSink();
  const p = params({ maxDepth: opts.continues ? 2 : 1, ...opts.over });
  const tree = await buildTree(ITALIAN, RATINGS, fake.client, p, sink.log, opts.evaluator ?? ev?.evaluator);
  const [childId] = node(tree, 'root').children;
  return { tree, child: node(tree, childId), fake, calls: ev?.calls ?? [], sink };
}

describe('buildTree: your move is the engine’s best played move', () => {
  it('the best candidate wins, from one evaluateMany over every candidate in explorer order, with a [pick] line', async () => {
    const { child, calls, sink } = await pickAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: 0 },
      f3g5: { cp: 100 },
      b1c3: { cp: 30 },
      d2d4: { cp: -10 },
    });

    expect(child.learnerMove).toEqual(NG5);
    expect(child.id).toBe('g8f6.f3g5');
    expect(child.fen).toBe(fenAt('g8f6', 'f3g5'));
    expect(calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5'), fenAt('g8f6', 'b1c3'), fenAt('g8f6', 'd2d4')]]);
    expect(sink.picks()).toEqual(['[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6: d3 → Ng5']);
  });

  it('a candidate within 20 cp of the best that has more games wins, and no [pick] line when it is the most played', async () => {
    const { child, sink } = await pickAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: 0 },
      f3g5: { cp: 15 },
      b1c3: { cp: -40 },
      d2d4: { cp: -40 },
    });

    expect(child.learnerMove).toEqual(D3);
    expect(sink.picks()).toEqual([]);
  });

  it('exactly 20 cp counts as within; 21 cp does not', async () => {
    const at20 = await pickAfterNf6(NF6_REPLIES(), { d2d3: { cp: 0 }, f3g5: { cp: 20 }, b1c3: { cp: 0 }, d2d4: { cp: 0 } });
    expect(at20.child.learnerMove).toEqual(D3);

    const at21 = await pickAfterNf6(NF6_REPLIES(), { d2d3: { cp: 0 }, f3g5: { cp: 21 }, b1c3: { cp: 0 }, d2d4: { cp: 0 } });
    expect(at21.child.learnerMove).toEqual(NG5);
  });

  it('the margin holds in negative territory too (−120 vs −100 within, −121 not)', async () => {
    const within = await pickAfterNf6(NF6_REPLIES(), { d2d3: { cp: -120 }, f3g5: { cp: -100 }, b1c3: { cp: -300 }, d2d4: { cp: -300 } });
    expect(within.child.learnerMove).toEqual(D3);

    const outside = await pickAfterNf6(NF6_REPLIES(), { d2d3: { cp: -121 }, f3g5: { cp: -100 }, b1c3: { cp: -300 }, d2d4: { cp: -300 } });
    expect(outside.child.learnerMove).toEqual(NG5);
  });

  it('the near set is anchored at the best, never chained: A best, B −15 more popular, C −30 most popular → B', async () => {
    const { child, sink } = await pickAfterNf6(NF6_REPLIES(), {
      b1c3: { cp: 40 }, // A: the best, 2000 games
      f3g5: { cp: 25 }, // B: 15 below A, 2500 games
      d2d3: { cp: 10 }, // C: 30 below A (within 20 of B), 4000 games
      d2d4: { cp: 39 },
    });

    expect(child.learnerMove).toEqual(NG5);
    expect(sink.picks()).toEqual(['[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6: d3 → Ng5']);
  });

  it('the most played of the near set wins even when the explorer lists it later', async () => {
    const { child } = await pickAfterNf6([M('b1c3', 'Nc3', 2000), M('f3g5', 'Ng5', 2500), M('d2d3', 'd3', 4000)], {
      b1c3: { cp: 30 },
      f3g5: { cp: 20 },
      d2d3: { cp: -50 },
    });

    expect(child.learnerMove).toEqual(NG5);
  });

  it('equal games in the near set go to explorer order', async () => {
    const evals: Record<string, Evaluation> = { d2d3: { cp: 0 }, d2d4: { cp: 100 }, b1c3: { cp: 90 } };

    const a = await pickAfterNf6([M('d2d3', 'd3', 4000), M('d2d4', 'd4', 2000), M('b1c3', 'Nc3', 2000)], evals);
    expect(a.child.learnerMove).toEqual({ san: 'd4', uci: 'd2d4', games: 2000 });

    const b = await pickAfterNf6([M('d2d3', 'd3', 4000), M('b1c3', 'Nc3', 2000), M('d2d4', 'd4', 2000)], evals);
    expect(b.child.learnerMove).toEqual(NC3);
  });
});

describe('buildTree: candidates for your move', () => {
  it('a 4% move is never a candidate, however good: it is not even evaluated', async () => {
    // d4's 400 of 10000 is 4%; the fake throws if its position is evaluated.
    const { child, calls } = await pickAfterNf6([M('d2d3', 'd3', 4000), M('f3g5', 'Ng5', 3000), M('d2d4', 'd4', 400)], {
      d2d3: { cp: 0 },
      f3g5: { cp: 10 },
    });

    expect(calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5')]]);
    expect(child.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 4000 });
  });

  it("the share is against the position's total games: exactly 5% is a candidate, 4.98% is not", async () => {
    // The listed moves sum to 2250 of 5000: c3's 249 would be 11% of the listed sum.
    const at5 = await pickAfterNf6([M('d2d3', 'd3', 2000), M('c2c3', 'c3', 250)], { d2d3: { cp: 0 }, c2c3: { cp: 100 } }, { total: 5000 });
    expect(at5.child.learnerMove).toEqual({ san: 'c3', uci: 'c2c3', games: 250 });

    const under = await pickAfterNf6([M('d2d3', 'd3', 2000), M('c2c3', 'c3', 249)], { d2d3: { cp: 0 } }, { total: 5000 });
    expect(under.child.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 2000 });
  });

  it('where the line continues, a 6%-share move under minGames loses to a 300+-game move (it is not evaluated)', async () => {
    // Total 4000: Ng5's 240 games are 6%, under minGames (300).
    const replies = [M('d2d3', 'd3', 3000), M('f3g5', 'Ng5', 240)];
    const { child, calls, fake } = await pickAfterNf6(replies, { d2d3: { cp: 0 } }, { total: 4000, continues: true });

    expect(child.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 3000 });
    expect(calls).toEqual([[fenAt('g8f6', 'd2d3')]]);
    expect(fake.keys()).toEqual([k(), k('g8f6'), k('g8f6', 'd2d3')]);
  });

  it('at a leaf (maxDepth, or a path share under minPathShare) the same 6% move under minGames may win', async () => {
    const replies = [M('d2d3', 'd3', 3000), M('f3g5', 'Ng5', 240)];
    const evals = { d2d3: { cp: 0 }, f3g5: { cp: 200 } };

    const atDepth = await pickAfterNf6(replies, evals, { total: 4000 });
    expect(atDepth.child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 240 });
    expect(atDepth.child.children).toEqual([]);

    const rare = await pickAfterNf6(replies, evals, { total: 4000, continues: true, over: { minPathShare: 1.01 } });
    expect(rare.child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 240 });
    expect(rare.fake.keys()).toEqual([k(), k('g8f6')]);
  });

  it('where the line continues and no candidate has minGames games, every 5% move is a candidate', async () => {
    // Total 2000: d3 280 (14%) and Ng5 250 (12.5%), both under 300.
    const { child, calls } = await pickAfterNf6(
      [M('d2d3', 'd3', 280), M('f3g5', 'Ng5', 250)],
      { d2d3: { cp: 0 }, f3g5: { cp: 50 } },
      { total: 2000, continues: true },
    );

    expect(calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5')]]);
    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 250 });
  });

  it('no move at 5%: the most played move alone is taught', async () => {
    const { child, calls } = await pickAfterNf6([M('d2d3', 'd3', 400), M('f3g5', 'Ng5', 300), M('b1c3', 'Nc3', 200)], { d2d3: { cp: -50 } });

    expect(calls).toEqual([[fenAt('g8f6', 'd2d3')]]);
    expect(child.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 400 });
  });
});

describe('buildTree: scores for your move', () => {
  it('a non-finite score never wins: the best finite one does', async () => {
    const { child } = await pickAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: Number.NaN },
      f3g5: { cp: -500 },
      b1c3: { cp: Number.POSITIVE_INFINITY },
      d2d4: { cp: -600 },
    });

    expect(child.learnerMove).toEqual(NG5);
  });

  it('a missing score never wins; all missing → the most played candidate', async () => {
    const missingFor = (skip: Set<string>): PositionEvaluator => ({
      async evaluateMany(fens) {
        return fens.map((fen) => (skip.has(fen) ? (undefined as unknown as Evaluation) : { cp: 0 }));
      },
    });
    const some = await pickAfterNf6(NF6_REPLIES(), null, { evaluator: missingFor(new Set([fenAt('g8f6', 'd2d3')])) });
    expect(some.child.learnerMove).toEqual(NG5);

    const none = await pickAfterNf6(NF6_REPLIES(), null, { evaluator: { evaluateMany: async () => [] } });
    expect(none.child.learnerMove).toEqual(D3);
  });

  it('a mate for you beats any cp, and a game won beats a mate', async () => {
    const mate = await pickAfterNf6(NF6_REPLIES(), { d2d3: { cp: 5000 }, f3g5: { mate: 15 }, b1c3: { cp: 0 }, d2d4: { cp: 0 } });
    expect(mate.child.learnerMove).toEqual(NG5);

    const won = await pickAfterNf6(NF6_REPLIES(), { d2d3: { mate: 1 }, f3g5: { cp: 0 }, b1c3: { result: '1-0' }, d2d4: { cp: 0 } });
    expect(won.child.learnerMove).toEqual(NC3);
  });

  it('being mated is worse than any cp, and a draw scores 0', async () => {
    const mated = await pickAfterNf6(NF6_REPLIES(), { d2d3: { mate: -2 }, f3g5: { cp: -900 }, b1c3: { mate: -1 }, d2d4: { result: '0-1' } });
    expect(mated.child.learnerMove).toEqual(NG5);

    const draw = await pickAfterNf6(NF6_REPLIES(), { d2d3: { cp: -100 }, f3g5: { result: '1/2-1/2' }, b1c3: { cp: -300 }, d2d4: { cp: -300 } });
    expect(draw.child.learnerMove).toEqual(NG5);
  });

  it('a much faster mate wins; mates a few moves apart are within the margin, so the more popular is taught', async () => {
    const faster = await pickAfterNf6(NF6_REPLIES(), { d2d3: { mate: 30 }, f3g5: { mate: 1 }, b1c3: { cp: 0 }, d2d4: { cp: 0 } });
    expect(faster.child.learnerMove).toEqual(NG5);

    const close = await pickAfterNf6(NF6_REPLIES(), { d2d3: { mate: 5 }, f3g5: { mate: 1 }, b1c3: { cp: 0 }, d2d4: { cp: 0 } });
    expect(close.child.learnerMove).toEqual(D3);
  });
});

describe('buildTree: your move without an evaluator', () => {
  it('the most played candidate is taught, with no [pick] line', async () => {
    const { child, sink } = await pickAfterNf6([M('d2d3', 'd3', 3000), M('f3g5', 'Ng5', 4000, 0.9)], null);

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 4000 });
    expect(sink.picks()).toEqual([]);
  });

  it('equal games go to the first in explorer order', async () => {
    const run = async (replies: ExplorerMove[]) => (await pickAfterNf6(replies, null, { total: 5000 })).child.learnerMove;

    expect(await run([M('d2d3', 'd3', 500), M('c2c3', 'c3', 500), M('b2b4', 'b4', 100)])).toEqual({ san: 'd3', uci: 'd2d3', games: 500 });
    expect(await run([M('c2c3', 'c3', 500), M('d2d3', 'd3', 500), M('b2b4', 'b4', 100)])).toEqual({ san: 'c3', uci: 'c2c3', games: 500 });
  });

  it('output is identical with the evaluator omitted or undefined, with or without log, whatever pickMargin is', async () => {
    const run = (p: TreeParams, ...rest: unknown[]) =>
      (buildTree as (...a: unknown[]) => Promise<BandTree>)(ITALIAN, RATINGS, fakeClient(identityFixture().map).client, p, ...rest);
    const sink = logSink();

    const omitted = await run(params({ maxDepth: 3 }));
    const withLog = await run(params({ maxDepth: 3 }), sink.log);
    const undef = await run(params({ maxDepth: 3 }), sink.log, undefined);
    const margin = await run(params({ maxDepth: 3, pickMargin: 0 }));

    expect(withLog).toEqual(omitted);
    expect(undef).toEqual(omitted);
    expect(margin).toEqual(omitted);
    expect(sink.picks()).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Standard UCI derivation
// ---------------------------------------------------------------------------

describe('buildTree: standard UCI from SAN', () => {
  it("castling: Lichess king-takes-rook uci (e8h8 / e1h1) is stored as e8g8 / e1g1 and used in the next play paths", async () => {
    const fx = fixtures(CASTLE.trunk);
    fx.add([], P(1000, [W('e8h8', 'O-O', 250, 100, 250) /* 600 */]));
    fx.add(['e8g8'], P(600, [W('e1h1', 'O-O', 300, 0, 200) /* 500 */]));
    fx.add(['e8g8', 'e1g1'], P(0, []));
    const fake = fakeClient(fx.map);

    const band = await buildTree(CASTLE, RATINGS, fake.client, params());

    const root = node(band, 'root');
    expect(root.ply).toBe(9);
    expect(root.fen).toBe('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5');
    expect(root.children).toEqual(['e8g8.e1g1']);

    const child = node(band, 'e8g8.e1g1');
    expect(child.opponentMove).toEqual({ san: 'O-O', uci: 'e8g8', share: expect.closeTo(0.6, 12), games: 600 });
    expect(child.learnerMove).toEqual({ san: 'O-O', uci: 'e1g1', games: 500 });
    expect(child.ply).toBe(11);
    expect(child.fen).toBe('r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 b - - 2 6');

    expect(fake.calls.map((c) => c.play)).toEqual([
      CASTLE.trunk,
      [...CASTLE.trunk, 'e8g8'],
      [...CASTLE.trunk, 'e8g8', 'e1g1'],
    ]);
    const stored = JSON.stringify(band);
    expect(stored).not.toContain('e8h8');
    expect(stored).not.toContain('e1h1');
  });

  it('promotion: the promotion piece is appended to the stored uci (b2c1q, b2a1n)', async () => {
    const fx = fixtures(PROMO.trunk);
    fx.add([], P(1000, [M('b2c1q', 'bxc1=Q', 600), M('b2a1n', 'bxa1=N', 400)]));
    fx.add(['b2c1q'], P(600, [M('d1c1', 'Qxc1', 600)]));
    fx.add(['b2a1n'], P(0, []));
    const fake = fakeClient(fx.map);

    const band = await buildTree(PROMO, RATINGS, fake.client, params({ maxDepth: 1 }));

    expect(node(band, 'root').children).toEqual(['b2c1q.d1c1', 'b2a1n']);
    const q = node(band, 'b2c1q.d1c1');
    expect(q.opponentMove).toEqual({ san: 'bxc1=Q', uci: 'b2c1q', share: expect.closeTo(0.6, 12), games: 600 });
    expect(q.learnerMove).toEqual({ san: 'Qxc1', uci: 'd1c1', games: 600 });
    expect(q.fen).toBe('rnbqkbnr/1ppppppp/8/8/8/5N2/P1PPPPPP/RNQ1KB1R b KQkq - 0 6');
    const n = node(band, 'b2a1n');
    expect(n.opponentMove).toEqual({ san: 'bxa1=N', uci: 'b2a1n', share: expect.closeTo(0.4, 12), games: 400 });
    expect(n.learnerMove).toBeNull();
    expect(n.fen).toBe('rnbqkbnr/1ppppppp/8/8/8/5N2/P1PPPPPP/nNBQKB1R w Kkq - 0 6');
    expect(fake.keys()).toEqual([keyOf(PROMO.trunk)(), keyOf(PROMO.trunk)('b2c1q'), keyOf(PROMO.trunk)('b2a1n')]);
  });

  it('an opponent SAN that chess.js rejects makes buildTree reject', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('d8h4', 'Qxh7', 600)]), false);
    const fake = fakeClient(fx.map);

    await expect(buildTree(ITALIAN, RATINGS, fake.client, params())).rejects.toThrow();
  });

  it('a learner SAN that chess.js rejects makes buildTree reject', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 600)]));
    fx.add(['f8c5'], P(600, [M('d1f7', 'Qxf7', 600)]), false);
    const fake = fakeClient(fx.map);

    await expect(buildTree(ITALIAN, RATINGS, fake.client, params())).rejects.toThrow();
  });

  it('an explorer client error propagates', async () => {
    const fake = fakeClient(new Map()); // even the trunk position is unknown -> throws

    await expect(buildTree(ITALIAN, RATINGS, fake.client, params())).rejects.toThrow(/unexpected position/);
  });
});

// ---------------------------------------------------------------------------
// Identity fields + call order (shared 3-level fixture)
// ---------------------------------------------------------------------------

function identityFixture() {
  const fx = fixtures(TRUNK);
  fx.add([], P(1000, [M('f8c5', 'Bc5', 500), M('g8f6', 'Nf6', 400)], O_ROOT));
  fx.add(['f8c5'], P(500, [M('c2c3', 'c3', 500)]));
  fx.add(['f8c5', 'c2c3'], P(800, [M('g8f6', 'Nf6', 600), M('d7d6', 'd6', 200)]));
  fx.add(['f8c5', 'c2c3', 'g8f6'], P(600, [M('d2d4', 'd4', 600)]));
  fx.add(['f8c5', 'c2c3', 'g8f6', 'd2d4'], P(0, []));
  fx.add(['f8c5', 'c2c3', 'd7d6'], P(200, [M('d2d4', 'd4', 200)])); // < minGames -> no learner
  fx.add(['g8f6'], P(400, [M('d2d3', 'd3', 400)]));
  fx.add(['g8f6', 'd2d3'], P(1000, [M('f8e7', 'Be7', 700), M('f8c5', 'Bc5', 300)]));
  fx.add(['g8f6', 'd2d3', 'f8e7'], P(700, [M('c2c3', 'c3', 700)]));
  fx.add(['g8f6', 'd2d3', 'f8e7', 'c2c3'], P(0, []));
  fx.add(['g8f6', 'd2d3', 'f8c5'], P(300, [M('c2c3', 'c3', 300)]));
  fx.add(['g8f6', 'd2d3', 'f8c5', 'c2c3'], P(50, []));
  return fx;
}

describe('buildTree: identity fields', () => {
  it('ids are the post-trunk UCI path joined by ".", and parentId / depth / ply / fen match a chess.js replay', async () => {
    const fake = fakeClient(identityFixture().map);

    const band = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 3 }));

    const expected: Record<string, { parentId: string | null; depth: number; ply: number; fen: string }> = {
      root: { parentId: null, depth: 0, ply: 5, fen: ROOT_FEN },
      'f8c5.c2c3': {
        parentId: 'root',
        depth: 1,
        ply: 7,
        fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R b KQkq - 0 4',
      },
      'f8c5.c2c3.g8f6.d2d4': {
        parentId: 'f8c5.c2c3',
        depth: 2,
        ply: 9,
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2BPP3/2P2N2/PP3PPP/RNBQK2R b KQkq - 0 5',
      },
      'f8c5.c2c3.d7d6': {
        parentId: 'f8c5.c2c3',
        depth: 2,
        ply: 8,
        fen: 'r1bqk1nr/ppp2ppp/2np4/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R w KQkq - 0 5',
      },
      'g8f6.d2d3': {
        parentId: 'root',
        depth: 1,
        ply: 7,
        fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R b KQkq - 0 4',
      },
      'g8f6.d2d3.f8e7.c2c3': {
        parentId: 'g8f6.d2d3',
        depth: 2,
        ply: 9,
        fen: 'r1bqk2r/ppppbppp/2n2n2/4p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5',
      },
      'g8f6.d2d3.f8c5.c2c3': {
        parentId: 'g8f6.d2d3',
        depth: 2,
        ply: 9,
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5',
      },
    };

    expect(ids(band)).toEqual(Object.keys(expected).sort());
    for (const [id, want] of Object.entries(expected)) {
      const n = node(band, id);
      expect(n.id, id).toBe(id);
      expect({ parentId: n.parentId, depth: n.depth, ply: n.ply, fen: n.fen }, id).toEqual(want);
    }

    expect(node(band, 'root').children).toEqual(['f8c5.c2c3', 'g8f6.d2d3']);
    expect(node(band, 'f8c5.c2c3').children).toEqual(['f8c5.c2c3.g8f6.d2d4', 'f8c5.c2c3.d7d6']);
    expect(node(band, 'g8f6.d2d3').children).toEqual(['g8f6.d2d3.f8e7.c2c3', 'g8f6.d2d3.f8c5.c2c3']);

    // Generic cross-check: every node's id / ply / fen is reproducible by replaying its line with chess.js,
    // and every child is listed by its parent.
    for (const n of Object.values(band.nodes)) {
      const post: string[] = [];
      let cur: TreeNode = n;
      while (cur.parentId !== null) {
        const opp = cur.opponentMove!.uci;
        post.unshift(...(cur.learnerMove ? [opp, cur.learnerMove.uci] : [opp]));
        cur = node(band, cur.parentId);
      }
      const chess = replay([...TRUNK, ...post]);
      expect(n.fen, n.id).toBe(chess.fen());
      expect(n.ply, n.id).toBe(TRUNK.length + post.length);
      expect(n.id).toBe(post.length ? post.join('.') : 'root');
      if (n.parentId !== null) {
        expect(node(band, n.parentId).children).toContain(n.id);
        expect(n.depth).toBe(node(band, n.parentId).depth + 1);
      }
    }
  });
});

describe('buildTree: call order', () => {
  it("calls are strictly sequential and depth-first: a child's subtree is fetched before its next sibling", async () => {
    const fake = fakeClient(identityFixture().map);

    await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 3 }));

    expect(fake.keys()).toEqual([
      k(),
      k('f8c5'),
      k('f8c5', 'c2c3'),
      k('f8c5', 'c2c3', 'g8f6'),
      k('f8c5', 'c2c3', 'g8f6', 'd2d4'),
      k('f8c5', 'c2c3', 'd7d6'),
      k('g8f6'),
      k('g8f6', 'd2d3'),
      k('g8f6', 'd2d3', 'f8e7'),
      k('g8f6', 'd2d3', 'f8e7', 'c2c3'),
      k('g8f6', 'd2d3', 'f8c5'),
      k('g8f6', 'd2d3', 'f8c5', 'c2c3'),
    ]);
    expect(fake.maxInFlight()).toBe(1);
    for (const c of fake.calls) expect(c.ratings).toEqual(RATINGS);
  });
});

// ---------------------------------------------------------------------------
// Opening inheritance
// ---------------------------------------------------------------------------

describe('buildTree: opening inheritance', () => {
  it('opening = nextPos.opening ?? replyPos.opening ?? parent.opening; per-move opening fields are ignored', async () => {
    const DECOY: Opening = { eco: 'A00', name: 'Decoy (per-move opening)' };
    const O_A_REPLY: Opening = { eco: 'C50', name: 'Italian Game: Giuoco Piano' };
    const O_A_NEXT: Opening = { eco: 'C53', name: 'Italian Game: Classical Variation' };
    const O_B_REPLY: Opening = { eco: 'C55', name: 'Italian Game: Two Knights Defense' };
    const O_D_REPLY: Opening = { eco: 'C50', name: 'Italian Game: Paris Defense' };
    const O_F_REPLY: Opening = { eco: 'C50', name: 'Italian Game: Hungarian Defense' };
    const d = (m: ExplorerMove): ExplorerMove => ({ ...m, opening: DECOY });

    const fx = fixtures(TRUNK);
    fx.add(
      [],
      P(
        1000,
        [
          d(M('f8c5', 'Bc5', 300)), // A: expanded
          d(M('g8f6', 'Nf6', 250)), // B: expanded
          d(M('h7h6', 'h6', 200)), // C: expanded
          d(M('d7d6', 'd6', 90)), // D: pathShare 0.09 < 0.15, not expanded
          d(M('c6d4', 'Nd4', 60)), // E: pathShare 0.06 < 0.15, not expanded
          d(M('f8e7', 'Be7', 50)), // F: reply position too small -> no learner
          d(M('a7a6', 'a6', 50)), // G: reply position too small -> no learner
        ],
        O_ROOT,
      ),
    );
    // A: nextPos named -> nextPos wins over replyPos
    fx.add(['f8c5'], P(300, [d(M('c2c3', 'c3', 300))], O_A_REPLY));
    fx.add(['f8c5', 'c2c3'], P(100, [], O_A_NEXT));
    // B: nextPos unnamed -> replyPos; B's child inherits B's resolved opening
    fx.add(['g8f6'], P(400, [d(M('d2d3', 'd3', 400))], O_B_REPLY));
    fx.add(['g8f6', 'd2d3'], P(1000, [d(M('f8c5', 'Bc5', 600))], null));
    fx.add(['g8f6', 'd2d3', 'f8c5'], P(600, [d(M('c2c3', 'c3', 600))], null));
    // C: both unnamed -> parent (root)
    fx.add(['h7h6'], P(400, [d(M('d2d3', 'd3', 400))], null));
    fx.add(['h7h6', 'd2d3'], P(50, [], null));
    // D: not expanded, replyPos named
    fx.add(['d7d6'], P(400, [d(M('c2c3', 'c3', 400))], O_D_REPLY));
    // E: not expanded, replyPos unnamed -> parent
    fx.add(['c6d4'], P(400, [d(M('f3d4', 'Nxd4', 400, 0.55))], null));
    // F: learner-less leaf, replyPos named
    fx.add(['f8e7'], P(100, [d(M('d2d3', 'd3', 100))], O_F_REPLY));
    // G: learner-less leaf, replyPos unnamed -> parent
    fx.add(['a7a6'], P(100, [d(M('d2d3', 'd3', 100))], null));
    const fake = fakeClient(fx.map);

    const band = await buildTree(
      ITALIAN,
      RATINGS,
      fake.client,
      params({ maxChildren: 7, minPathShare: 0.15, maxDepth: 2 }),
    );

    expect(node(band, 'root').opening).toEqual(O_ROOT);
    expect(node(band, 'f8c5.c2c3').opening).toEqual(O_A_NEXT);
    expect(node(band, 'g8f6.d2d3').opening).toEqual(O_B_REPLY);
    expect(node(band, 'g8f6.d2d3.f8c5.c2c3').opening).toEqual(O_B_REPLY);
    expect(node(band, 'h7h6.d2d3').opening).toEqual(O_ROOT);
    expect(node(band, 'd7d6.c2c3').opening).toEqual(O_D_REPLY);
    expect(node(band, 'c6d4.f3d4').opening).toEqual(O_ROOT);
    expect(node(band, 'f8e7').opening).toEqual(O_F_REPLY);
    expect(node(band, 'a7a6').opening).toEqual(O_ROOT);
    expect(JSON.stringify(band)).not.toContain('Decoy');

    expect(fake.keys()).toEqual([
      k(),
      k('f8c5'),
      k('f8c5', 'c2c3'),
      k('g8f6'),
      k('g8f6', 'd2d3'),
      k('g8f6', 'd2d3', 'f8c5'),
      k('h7h6'),
      k('h7h6', 'd2d3'),
      k('d7d6'),
      k('c6d4'),
      k('f8e7'),
      k('a7a6'),
    ]);
  });
});

// ---------------------------------------------------------------------------
// The engine's pick through the tree
// ---------------------------------------------------------------------------

describe('buildTree: the engine’s pick flows through', () => {
  it('id, learnerMove (its own san/uci/games), fen, ply, children and the next client path all use the picked move', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    fx.add(['g8f6'], P(10000, [M('d2d3', 'd3', 4000), M('f3g5', 'Ng5', 2500), M('b1c3', 'Nc3', 2000)]));
    fx.add(['g8f6', 'f3g5'], P(2500, [M('d7d5', 'd5', 2500)]));
    fx.add(['g8f6', 'f3g5', 'd7d5'], P(2500, [M('e4d5', 'exd5', 2500)]));
    const fake = fakeClient(fx.map);
    const ev = fakeEvaluator(
      evalMap([
        [['g8f6', 'd2d3'], { cp: 0 }],
        [['g8f6', 'f3g5'], { cp: 150 }],
        [['g8f6', 'b1c3'], { cp: 10 }],
        [['g8f6', 'f3g5', 'd7d5', 'e4d5'], { cp: 140 }],
      ]),
    );

    const tree = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 2 }), undefined, ev.evaluator);

    expect(ids(tree)).toEqual(['g8f6.f3g5', 'g8f6.f3g5.d7d5.e4d5', 'root']);
    expect(node(tree, 'root').children).toEqual(['g8f6.f3g5']);
    expect(node(tree, 'g8f6.f3g5')).toEqual({
      id: 'g8f6.f3g5',
      parentId: 'root',
      depth: 1,
      ply: 7,
      fen: fenAt('g8f6', 'f3g5'),
      opponentMove: { san: 'Nf6', uci: 'g8f6', share: expect.closeTo(1, 12), games: 1000 },
      learnerMove: { san: 'Ng5', uci: 'f3g5', games: 2500 },
      pathShare: expect.closeTo(1, 12),
      games: 1000,
      opening: null,
      children: ['g8f6.f3g5.d7d5.e4d5'],
    });
    const deep = node(tree, 'g8f6.f3g5.d7d5.e4d5');
    expect(deep.parentId).toBe('g8f6.f3g5');
    expect(deep.ply).toBe(9);
    expect(deep.fen).toBe(fenAt('g8f6', 'f3g5', 'd7d5', 'e4d5'));
    expect(deep.learnerMove).toEqual({ san: 'exd5', uci: 'e4d5', games: 2500 });

    // The next position is fetched along the picked move, never along 4.d3.
    expect(fake.keys()).toEqual([k(), k('g8f6'), k('g8f6', 'f3g5'), k('g8f6', 'f3g5', 'd7d5')]);
    expect(JSON.stringify(tree)).not.toContain('d2d3');
  });

  it('a picked castling move (Lichess e1h1) is stored as e1g1 and the next path uses e1g1', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    fx.add(['g8f6'], P(10000, [M('d2d3', 'd3', 4000), W('e1h1', 'O-O', 750, 0, 750)]));
    fx.add(['g8f6', 'e1g1'], P(100, []));
    const fake = fakeClient(fx.map);
    const ev = fakeEvaluator(
      evalMap([
        [['g8f6', 'd2d3'], { cp: 0 }],
        [['g8f6', 'e1g1'], { cp: 200 }],
      ]),
    );
    const sink = logSink();

    const tree = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 2 }), sink.log, ev.evaluator);

    const child = node(tree, 'g8f6.e1g1');
    expect(child.learnerMove).toEqual({ san: 'O-O', uci: 'e1g1', games: 1500 });
    expect(child.fen).toBe(fenAt('g8f6', 'e1g1'));
    expect(fake.keys()).toEqual([k(), k('g8f6'), k('g8f6', 'e1g1')]);
    expect(ev.calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'e1g1')]]);
    expect(JSON.stringify(tree)).not.toContain('e1h1');
    expect(sink.picks()).toEqual(['[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6: d3 → O-O']);
  });
});

/** Three your-move decisions (one with a single candidate) plus two reply positions with no decision. */
function decisionsFixture() {
  const fx = fixtures(TRUNK);
  fx.add([], P(10000, [M('f8c5', 'Bc5', 6000), M('g8f6', 'Nf6', 2500), M('h7h6', 'h6', 1000), M('d7d6', 'd6', 500)]));
  // Decision A: c3, d3, O-O are candidates; b4 (1.67%) is not.
  fx.add(
    ['f8c5'],
    P(6000, [M('c2c3', 'c3', 3000), M('d2d3', 'd3', 2000), W('e1h1', 'O-O', 300, 0, 300), M('b2b4', 'b4', 100)]),
  );
  fx.add(['f8c5', 'c2c3'], P(3000, [M('g8f6', 'Nf6', 3000)]));
  // Decision B: single candidate, at maxDepth.
  fx.add(['f8c5', 'c2c3', 'g8f6'], P(3000, [M('d2d4', 'd4', 3000)]));
  // Decision C.
  fx.add(['g8f6'], P(2500, [M('d2d3', 'd3', 1500), M('f3g5', 'Ng5', 1000)]));
  fx.add(['g8f6', 'd2d3'], P(100, []));
  // No decision: 299 < minGames, and a reply position with no moves.
  fx.add(['h7h6'], P(299, [M('d2d3', 'd3', 299)]));
  fx.add(['d7d6'], P(5000, []));
  return fx;
}

const DECISION_EVALS = (): Map<string, Evaluation> =>
  evalMap([
    [['f8c5', 'c2c3'], { cp: 0 }],
    [['f8c5', 'd2d3'], { cp: 0 }],
    [['f8c5', 'e1g1'], { cp: 0 }],
    [['f8c5', 'c2c3', 'g8f6', 'd2d4'], { cp: 0 }],
    [['g8f6', 'd2d3'], { cp: 0 }],
    [['g8f6', 'f3g5'], { cp: 0 }],
  ]);

describe('buildTree: engine call count', () => {
  it('evaluateMany is called exactly once per your-move position, fens in candidate order, never below minGames or with no moves', async () => {
    const fake = fakeClient(decisionsFixture().map);
    const ev = fakeEvaluator(DECISION_EVALS());

    const tree = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 2 }), undefined, ev.evaluator);

    expect(ev.calls).toEqual([
      [fenAt('f8c5', 'c2c3'), fenAt('f8c5', 'd2d3'), fenAt('f8c5', 'e1g1')],
      [fenAt('f8c5', 'c2c3', 'g8f6', 'd2d4')],
      [fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5')],
    ]);
    expect(node(tree, 'h7h6').learnerMove).toBeNull();
    expect(node(tree, 'd7d6').learnerMove).toBeNull();
  });

  it('with equal scores the tree equals the one built without an evaluator', async () => {
    const plain = await buildTree(ITALIAN, RATINGS, fakeClient(decisionsFixture().map).client, params({ maxDepth: 2 }));
    const fake = fakeClient(decisionsFixture().map);
    const ev = fakeEvaluator(DECISION_EVALS());

    const tree = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 2 }), undefined, ev.evaluator);

    expect(ev.calls).toHaveLength(3);
    expect(tree).toEqual(plain);
    expect(fake.keys()).toEqual([
      k(),
      k('f8c5'),
      k('f8c5', 'c2c3'),
      k('f8c5', 'c2c3', 'g8f6'),
      k('g8f6'),
      k('g8f6', 'd2d3'),
      k('h7h6'),
      k('d7d6'),
    ]);
  });
});

describe('buildTree: [pick] log', () => {
  it("logs one '[pick] <SAN line>: <most played> → <taught>' line per position where they differ", async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [M('f8c5', 'Bc5', 5000), M('g8f6', 'Nf6', 3000), M('h7h6', 'h6', 2000)]));
    fx.add(['f8c5'], P(6000, [M('c2c3', 'c3', 3000), M('d2d3', 'd3', 2000), W('e1h1', 'O-O', 500, 0, 500)]));
    fx.add(['g8f6'], P(4000, [M('d2d3', 'd3', 2500), M('f3g5', 'Ng5', 1500)]));
    fx.add(['h7h6'], P(2000, [M('d2d3', 'd3', 1200), M('d2d4', 'd4', 800)]));
    const ev = fakeEvaluator(
      evalMap([
        [['f8c5', 'c2c3'], { cp: 0 }],
        [['f8c5', 'd2d3'], { cp: 0 }],
        [['f8c5', 'e1g1'], { cp: 30 }], // c3 → O-O
        [['g8f6', 'd2d3'], { cp: 0 }],
        [['g8f6', 'f3g5'], { cp: 20 }], // within the margin: d3 kept
        [['h7h6', 'd2d3'], { cp: -50 }],
        [['h7h6', 'd2d4'], { cp: 60 }], // d3 → d4
      ]),
    );
    const sink = logSink();

    await buildTree(ITALIAN, RATINGS, fakeClient(fx.map).client, params({ maxDepth: 1 }), sink.log, ev.evaluator);

    expect(sink.picks()).toEqual([
      '[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5: c3 → O-O',
      '[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4 h6: d3 → d4',
    ]);
  });
});

// ---------------------------------------------------------------------------
// buildOpeningTree: one tree from the pooled ratings (ADR 0008)
// ---------------------------------------------------------------------------

/** Root + 'f8c5.c2c3' (your move, leaf) + 'g8f6' (no move for you): 3 nodes, 2 leaves, max depth 1. */
function smallFixture() {
  const fx = fixtures(TRUNK);
  fx.add([], P(1000, [M('f8c5', 'Bc5', 600), M('g8f6', 'Nf6', 400)], O_ROOT));
  fx.add(['f8c5'], P(500, [M('c2c3', 'c3', 500)]));
  fx.add(['f8c5', 'c2c3'], P(100, []));
  fx.add(['g8f6'], P(100, [M('d2d3', 'd3', 100)]));
  return fx.map;
}

describe('buildOpeningTree', () => {
  it('builds one tree, the only entry of bands, from the pooled ratings, with the opening metadata', async () => {
    const fake = fakeClient(smallFixture());
    const speeds = ['blitz', 'rapid', 'classical'];

    const before = Date.now();
    const tree = await buildOpeningTree(ITALIAN, TREE_RATINGS, fake.client, params(), speeds);
    const after = Date.now();

    expect(Object.keys(tree).sort()).toEqual(
      ['bands', 'generatedAt', 'learner', 'name', 'openingId', 'params', 'speeds', 'trunk', 'trunkSan'].sort(),
    );
    expect(tree.openingId).toBe('italian');
    expect(tree.name).toBe('Italian Game');
    expect(tree.learner).toBe('white');
    expect(tree.trunk).toEqual(TRUNK);
    expect(tree.trunkSan).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(tree.speeds).toEqual(speeds);
    expect(tree.params).toEqual(BASE);
    expect(new Date(tree.generatedAt).toISOString()).toBe(tree.generatedAt);
    expect(Date.parse(tree.generatedAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(tree.generatedAt)).toBeLessThanOrEqual(after);

    expect(tree.bands).toHaveLength(1);
    const [one] = tree.bands;
    expect(one.bandId).toBe('all');
    expect(one.label).toBe('All ratings');
    expect(one.ratings).toEqual([0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]);
    expect(one.rootId).toBe('root');
    expect(ids(one)).toEqual(['f8c5.c2c3', 'g8f6', 'root']);

    // Every explorer call asks for the nine groups pooled.
    expect(fake.calls).toHaveLength(4);
    for (const c of fake.calls) expect(c.ratings).toEqual([0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]);
  });

  it('logs a nodes / leaves / max depth summary after the build', async () => {
    const sink = logSink();

    await buildOpeningTree(ITALIAN, TREE_RATINGS, fakeClient(smallFixture()).client, params(), ['rapid'], sink.log);

    expect(sink.lines).toEqual(['3 nodes, 2 leaves, max depth 1']);
  });

  it('log is optional, and trunkSan is derived from whatever trunk the opening has', async () => {
    const fx = fixtures(CASTLE.trunk);
    fx.add([], P(10, []));

    const tree = await buildOpeningTree(CASTLE, TREE_RATINGS, fakeClient(fx.map).client, params(), ['rapid']);

    expect(tree.openingId).toBe('castle-test');
    expect(tree.name).toBe('Castle Test');
    expect(tree.trunk).toEqual(CASTLE.trunk);
    expect(tree.trunkSan).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3']);
    expect(tree.speeds).toEqual(['rapid']);
    expect(tree.bands).toHaveLength(1);
    expect(tree.bands[0].nodes.root.ply).toBe(9);
  });

  it('passes the evaluator through (with or without a log) and logs its [pick] lines', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    fx.add(['g8f6'], P(10000, [M('d2d3', 'd3', 4000), M('f3g5', 'Ng5', 2500)]));
    fx.add(['g8f6', 'f3g5'], P(100, []));
    const evals = evalMap([
      [['g8f6', 'd2d3'], { cp: 0 }],
      [['g8f6', 'f3g5'], { cp: 120 }],
    ]);
    const sink = logSink();
    const ev = fakeEvaluator(evals);

    const tree = await buildOpeningTree(ITALIAN, TREE_RATINGS, fakeClient(fx.map).client, params({ maxDepth: 2 }), ['rapid'], sink.log, ev.evaluator);
    expect(ev.calls).toHaveLength(1);
    expect(node(tree.bands[0], 'g8f6.f3g5').learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
    expect(sink.lines).toEqual(['[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6: d3 → Ng5', '2 nodes, 1 leaves, max depth 1']);

    const quiet = await buildOpeningTree(ITALIAN, TREE_RATINGS, fakeClient(fx.map).client, params({ maxDepth: 2 }), ['rapid'], undefined, fakeEvaluator(evals).evaluator);
    expect(ids(quiet.bands[0])).toEqual(['g8f6.f3g5', 'root']);
  });
});

// ---------------------------------------------------------------------------
// Per-opening tree parameters (black-openings spec "Per-opening tree parameters")
// ---------------------------------------------------------------------------

describe('buildOpeningTree: per-opening tree parameters', () => {
  /** The Italian with a 2% rarity cutoff, as Black's own openings will set it. */
  const DEEP = { ...ITALIAN, params: { minPathShare: 0.02 } };

  /** 3…Nf6 (30%) 4.d3 h6 (10%) 5.c3 reaches a 3% path; after it, 5…Bc5 is a thin leaf. */
  function threePercentPath() {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 700), M('g8f6', 'Nf6', 300)]));
    fx.add(['f8c5'], P(100, []));
    fx.add(['g8f6'], P(300, [M('d2d3', 'd3', 300)]));
    fx.add(['g8f6', 'd2d3'], P(1000, [M('f8e7', 'Be7', 900), M('h7h6', 'h6', 100)]));
    fx.add(['g8f6', 'd2d3', 'f8e7'], P(100, []));
    fx.add(['g8f6', 'd2d3', 'h7h6'], P(300, [M('c2c3', 'c3', 300)]));
    fx.add(['g8f6', 'd2d3', 'h7h6', 'c2c3'], P(1000, [M('f8c5', 'Bc5', 1000)]));
    fx.add(['g8f6', 'd2d3', 'h7h6', 'c2c3', 'f8c5'], P(100, []));
    return fx.map;
  }

  it('a path at 3% share expands with a 2% cutoff and stops at the shared 5%', async () => {
    const deep = await buildOpeningTree(DEEP, TREE_RATINGS, fakeClient(threePercentPath()).client, treeParams(DEEP), ['rapid']);
    const shallow = await buildOpeningTree(ITALIAN, TREE_RATINGS, fakeClient(threePercentPath()).client, treeParams(ITALIAN), ['rapid']);

    const at2 = node(deep.bands[0], 'g8f6.d2d3.h7h6.c2c3');
    expect(at2.pathShare).toBeCloseTo(0.03, 12);
    expect(at2.children).toEqual(['g8f6.d2d3.h7h6.c2c3.f8c5']);

    const at5 = node(shallow.bands[0], 'g8f6.d2d3.h7h6.c2c3');
    expect(at5.pathShare).toBeCloseTo(0.03, 12);
    expect(at5.children).toEqual([]);
  });

  it('the override changes only what it names, and never the shared parameters', () => {
    expect(treeParams(DEEP)).toEqual({ ...BASE, minPathShare: 0.02 });
    expect(treeParams({ params: { maxDepth: 3 } })).toEqual({ ...BASE, maxDepth: 3 });
    expect(treeParams(ITALIAN)).toEqual(BASE);
    expect(TREE_PARAMS).toEqual(BASE);
  });

  it('the tree records the parameters it was built with', async () => {
    const tree = await buildOpeningTree(DEEP, TREE_RATINGS, fakeClient(threePercentPath()).client, treeParams(DEEP), ['rapid']);

    expect(tree.params).toEqual({
      minShare: 0.05,
      maxChildren: 5,
      minPathShare: 0.02,
      minGames: 300,
      maxDepth: 6,
      minLearnerShare: 0.05,
      pickMargin: 20,
      minMistakeShare: 0.02,
      minMistakeGain: 100,
      maxMistakes: 3,
    });
  });
});

// ---------------------------------------------------------------------------
// Black: your first move after the trunk (black-side spec "Tree shape", "The rule for your move")
// ---------------------------------------------------------------------------

/** Explorer move with `games` games scoring ≈ `score` for Black, i.e. (black + draws/2) / games (no draws). */
function Bm(uci: string, san: string, games: number, score = 0.5, opening: Opening | null = null): ExplorerMove {
  const black = Math.round(games * score);
  return { uci, san, white: games - black, draws: 0, black, opening };
}

const O_GIUOCO: Opening = { eco: 'C50', name: 'Italian Game: Giuoco Piano' };

describe('buildTree: Black root carries your first move', () => {
  it("root position, ply and games are after your move; its children are White's replies to it, ids after it", async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000), Bm('g8f6', 'Nf6', 3000)], O_ROOT));
    fx.add(['f8c5'], P(4800, [M('c2c3', 'c3', 2000), M('d2d3', 'd3', 1500), M('b2b4', 'b4', 200)], O_GIUOCO));
    fx.add(['f8c5', 'c2c3'], P(2000, [Bm('g8f6', 'Nf6', 1200)]));
    fx.add(['f8c5', 'd2d3'], P(1500, [Bm('g8f6', 'Nf6', 1000)]));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN_BLACK, RATINGS, fake.client, params({ maxDepth: 1 }));

    expect(band.nodes.root).toEqual({
      id: 'root',
      parentId: null,
      depth: 0,
      ply: 6,
      fen: fenAt('f8c5'),
      opponentMove: null,
      learnerMove: { san: 'Bc5', uci: 'f8c5', games: 5000, share: 0.5 },
      pathShare: 1,
      games: 4800, // total of the position after 3…Bc5
      opening: O_GIUOCO,
      children: ['c2c3.g8f6', 'd2d3.g8f6'], // b4 is 200 / 4800 < 5%
    });
    expect(ids(band)).toEqual(['c2c3.g8f6', 'd2d3.g8f6', 'root']);
    const c3 = node(band, 'c2c3.g8f6');
    expect(c3.opponentMove).toEqual({ san: 'c3', uci: 'c2c3', share: 2000 / 4800, games: 2000 });
    expect(c3.learnerMove).toEqual({ san: 'Nf6', uci: 'g8f6', games: 1200 });
    expect(c3.ply).toBe(8);
    expect(c3.fen).toBe(fenAt('f8c5', 'c2c3', 'g8f6'));
    expect(fake.keys()).toEqual([k(), k('f8c5'), k('f8c5', 'c2c3'), k('f8c5', 'd2d3')]);
  });
});

describe('buildTree: the engine compares from your side (Black)', () => {
  /** Root: 3…Bc5 (most played) and 3…Nf6; evals (White's view) keyed by your first move. */
  async function pickFirstMove(evals: Record<string, Evaluation>) {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000), Bm('g8f6', 'Nf6', 3000)]));
    fx.add(['f8c5'], P(100, []));
    fx.add(['g8f6'], P(100, []));
    const ev = fakeEvaluator(evalMap(Object.entries(evals).map(([uci, e]): [string[], Evaluation] => [[uci], e])));
    const sink = logSink();
    const tree = await buildTree(ITALIAN_BLACK, RATINGS, fakeClient(fx.map).client, params(), sink.log, ev.evaluator);
    return { root: tree.nodes.root, sink, ev };
  }

  it("a first move 100 cp worse for Black (+1.20 vs +0.20 in White's view) loses, with a [pick] line", async () => {
    const { root, sink, ev } = await pickFirstMove({ f8c5: { cp: 120 }, g8f6: { cp: 20 } });

    expect(root.learnerMove).toEqual({ san: 'Nf6', uci: 'g8f6', games: 3000, share: 0.3 });
    expect(root.fen).toBe(fenAt('g8f6'));
    expect(ev.calls).toEqual([[fenAt('f8c5'), fenAt('g8f6')]]);
    expect(sink.picks()).toEqual(['[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4: Bc5 → Nf6']);
  });

  it('a move better for White is worse for Black: the most played stands', async () => {
    const { root, sink } = await pickFirstMove({ f8c5: { cp: 20 }, g8f6: { cp: 120 } });

    expect(root.learnerMove?.san).toBe('Bc5');
    expect(sink.picks()).toEqual([]);
  });

  it('within 20 cp for Black the more popular stands; 21 cp does not', async () => {
    expect((await pickFirstMove({ f8c5: { cp: 30 }, g8f6: { cp: 10 } })).root.learnerMove?.san).toBe('Bc5');
    expect((await pickFirstMove({ f8c5: { cp: 31 }, g8f6: { cp: 10 } })).root.learnerMove?.san).toBe('Nf6');
  });

  it('a mate for Black beats any cp; a mate for White loses to any cp', async () => {
    expect((await pickFirstMove({ f8c5: { cp: -900 }, g8f6: { mate: -3 } })).root.learnerMove?.san).toBe('Nf6');
    expect((await pickFirstMove({ f8c5: { mate: 3 }, g8f6: { cp: 300 } })).root.learnerMove?.san).toBe('Nf6');
  });

  it("a deeper Black move is picked from Black's side too", async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000)]));
    fx.add(['f8c5'], P(5000, [M('c2c3', 'c3', 5000)]));
    fx.add(['f8c5', 'c2c3'], P(5000, [Bm('g8f6', 'Nf6', 3000), Bm('d7d6', 'd6', 1000)]));
    const ev = fakeEvaluator(
      evalMap([
        [['f8c5'], { cp: 30 }],
        [['f8c5', 'c2c3', 'g8f6'], { cp: 150 }],
        [['f8c5', 'c2c3', 'd7d6'], { cp: 40 }],
      ]),
    );
    const sink = logSink();

    const tree = await buildTree(ITALIAN_BLACK, RATINGS, fakeClient(fx.map).client, params({ maxDepth: 1 }), sink.log, ev.evaluator);

    expect(node(tree, 'c2c3.d7d6').learnerMove).toEqual({ san: 'd6', uci: 'd7d6', games: 1000 });
    expect(sink.picks()).toEqual(['[pick] 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3: Nf6 → d6']);
  });

  it('your first move at the root always continues: a 6% move under minGames is not a candidate there', async () => {
    // Root total 4000: …Nf6's 240 games are 6%, under minGames. The root always branches, so it isn't a candidate.
    const fx = fixtures(TRUNK);
    fx.add([], P(4000, [Bm('f8c5', 'Bc5', 3000), Bm('g8f6', 'Nf6', 240)]));
    fx.add(['f8c5'], P(100, []));
    const ev = fakeEvaluator(evalMap([[['f8c5'], { cp: 0 }]]));

    const tree = await buildTree(ITALIAN_BLACK, RATINGS, fakeClient(fx.map).client, params({ maxDepth: 1 }), undefined, ev.evaluator);

    expect(tree.nodes.root.learnerMove?.san).toBe('Bc5');
    expect(ev.calls).toEqual([[fenAt('f8c5')]]);
  });
});

describe('buildTree: a thin or empty trunk position gives a Black root leaf', () => {
  it.each([
    ['fewer than minGames games', P(299, [Bm('f8c5', 'Bc5', 200)], O_ROOT), 299],
    ['no moves', P(1000, [], O_ROOT), 1000],
  ])('%s: no first move, the trunk position, no further call', async (_, pos, games) => {
    const fx = fixtures(TRUNK);
    fx.add([], pos);
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN_BLACK, RATINGS, fake.client, params());

    expect(band.nodes.root).toEqual({
      id: 'root',
      parentId: null,
      depth: 0,
      ply: 5,
      fen: ROOT_FEN,
      opponentMove: null,
      learnerMove: null,
      pathShare: 1,
      games,
      opening: O_ROOT,
      children: [],
    });
    expect(ids(band)).toEqual(['root']);
    expect(fake.keys()).toEqual([k()]);
  });

  it('a thin position after your first move keeps the first move but has no children', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [Bm('f8c5', 'Bc5', 1000)]));
    fx.add(['f8c5'], P(299, [M('c2c3', 'c3', 299)]));
    const fake = fakeClient(fx.map);

    const band = await buildTree(ITALIAN_BLACK, RATINGS, fake.client, params());

    expect(band.nodes.root.learnerMove).toEqual({ san: 'Bc5', uci: 'f8c5', games: 1000, share: 1 });
    expect(band.nodes.root.games).toBe(299);
    expect(band.nodes.root.children).toEqual([]);
    expect(fake.keys()).toEqual([k(), k('f8c5')]);
  });
});

describe("buildTree: the Black root's opening", () => {
  it("is the one after your first move, falling back to the trunk's", async () => {
    const build = async (after: Opening | null) => {
      const fx = fixtures(TRUNK);
      fx.add([], P(1000, [Bm('f8c5', 'Bc5', 1000)], O_ROOT));
      fx.add(['f8c5'], P(100, [], after));
      return (await buildTree(ITALIAN_BLACK, RATINGS, fakeClient(fx.map).client, params())).nodes.root.opening;
    };

    expect(await build(O_GIUOCO)).toEqual(O_GIUOCO);
    expect(await build(null)).toEqual(O_ROOT);
  });
});

describe('buildOpeningTree: a Black opening', () => {
  it('records side Black and the trunk SAN only, and logs the first move', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(2000, [Bm('g8f6', 'Nf6', 1000), Bm('f8c5', 'Bc5', 800)]));
    fx.add(['g8f6'], P(1000, [M('f3g5', 'Ng5', 600), M('d2d3', 'd3', 400)]));
    fx.add(['g8f6', 'f3g5'], P(100, []));
    fx.add(['g8f6', 'd2d3'], P(100, []));
    const sink = logSink();

    const tree = await buildOpeningTree(ITALIAN_BLACK, TREE_RATINGS, fakeClient(fx.map).client, params(), ['rapid'], sink.log);

    expect(tree.openingId).toBe('italian-black');
    expect(tree.name).toBe('Italian Game');
    expect(tree.learner).toBe('black');
    expect(tree.trunk).toEqual(TRUNK);
    expect(tree.trunkSan).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(tree.bands.map((b) => b.nodes.root.learnerMove?.san)).toEqual(['Nf6']);
    expect(tree.bands[0].nodes.root.children).toEqual(['f3g5', 'd2d3']);
    expect(tree.bands[0].nodes.root.games).toBe(1000);
    expect(sink.lines).toEqual(['First move Nf6', '3 nodes, 2 leaves, max depth 1']);
  });
});

// ---------------------------------------------------------------------------
// Mistakes (gamification spec "Deviation drills")
// ---------------------------------------------------------------------------

/** Fake evaluator with `analyseMany`: fen → { ev, best }; an unknown fen throws. Records each call's fens. */
function fakeAnalyser(table: Map<string, { ev: Evaluation; best: string | null }>) {
  const calls: string[][] = [];
  const evaluator: Required<PositionEvaluator> = {
    async evaluateMany(fens) {
      return fens.map((fen) => {
        const a = table.get(fen);
        if (!a) throw new Error(`fake analyser: unexpected fen ${fen}`);
        return structuredClone(a.ev);
      });
    },
    async analyseMany(fens) {
      calls.push([...fens]);
      return fens.map((fen) => {
        const a = table.get(fen);
        if (!a) throw new Error(`fake analyser: unexpected fen ${fen}`);
        return structuredClone(a);
      });
    },
  };
  return { evaluator, calls };
}

/** Root: Bc5 (60%) and Nf6 (25%) are replies; h6 (10%), d6 (3%), a6 (2%) and f6 (1.5%, below the share) are candidates. */
function mistakesFixture() {
  const fx = fixtures(TRUNK);
  fx.add(
    [],
    P(10000, [
      M('f8c5', 'Bc5', 6000),
      M('g8f6', 'Nf6', 2500),
      M('h7h6', 'h6', 1000),
      M('d7d6', 'd6', 300),
      M('a7a6', 'a6', 200),
      M('f7f6', 'f6', 150),
    ]),
  );
  fx.add(['f8c5'], P(6000, [M('c2c3', 'c3', 6000)]));
  fx.add(['f8c5', 'c2c3'], P(6000, [M('g8f6', 'Nf6', 6000)]));
  fx.add(['g8f6'], P(2500, [M('d2d3', 'd3', 2500)]));
  fx.add(['g8f6', 'd2d3'], P(2500, [M('f8c5', 'Bc5', 2500)]));
  return fx;
}

const analysisTable = (entries: Array<[string[], Evaluation, string | null]>) =>
  new Map(entries.map(([post, ev, best]): [string, { ev: Evaluation; best: string | null }] => [fenAt(...post), { ev, best }]));

describe('buildTree: mistakes', () => {
  const mparams = params({ maxDepth: 1, maxChildren: 2, minGames: 150 });

  it('keeps the opponent moves that are common, not replies, and at least minMistakeGain worse after the best answer, with that answer as the punish', async () => {
    const fake = fakeClient(mistakesFixture().map);
    const an = fakeAnalyser(
      analysisTable([
        [[], { cp: 20 }, 'f8c5'], // the root position: White's view +0.2
        [['h7h6'], { cp: 160 }, 'd2d4'], // h6: +1.4 after d4 → a mistake (+140)
        [['d7d6'], { cp: 90 }, 'd2d4'], // d6: +0.7 → not enough
        [['a7a6'], { mate: 5 }, 'f3e5'], // a6: a forced mate → gain capped at 1000
        [['f8c5', 'c2c3'], { cp: 0 }, null],
        [['g8f6', 'd2d3'], { cp: 0 }, null],
      ]),
    );
    const band = await buildTree(ITALIAN, RATINGS, fake.client, mparams, undefined, an.evaluator);
    expect(band.nodes.root.mistakes).toEqual([
      { san: 'h6', uci: 'h7h6', share: 0.1, games: 1000, punish: { san: 'd4', uci: 'd2d4' }, gain: 140 },
      { san: 'a6', uci: 'a7a6', share: 0.02, games: 200, punish: { san: 'Nxe5', uci: 'f3e5' }, gain: 1000 },
    ]);
    // One analysis per branching position: the position itself first, then each candidate (f6 is below the share).
    expect(an.calls[0]).toEqual([fenAt(), fenAt('h7h6'), fenAt('d7d6'), fenAt('a7a6')]);
    expect(band.nodes.root.children).toEqual(['f8c5.c2c3', 'g8f6.d2d3']);
  });

  it('caps the mistakes at maxMistakes, most played first, and needs minGames games', async () => {
    const fake = fakeClient(mistakesFixture().map);
    const an = fakeAnalyser(
      analysisTable([
        [[], { cp: 0 }, 'f8c5'],
        [['h7h6'], { cp: 300 }, 'd2d4'],
        [['d7d6'], { cp: 300 }, 'd2d4'],
        [['a7a6'], { cp: 300 }, 'd2d4'],
        [['f8c5', 'c2c3'], { cp: 0 }, null],
        [['g8f6', 'd2d3'], { cp: 0 }, null],
      ]),
    );
    const one = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 1, maxChildren: 2, maxMistakes: 1 }), undefined, an.evaluator);
    expect(one.nodes.root.mistakes?.map((m) => m.san)).toEqual(['h6']);
    const strict = await buildTree(ITALIAN, RATINGS, fake.client, params({ maxDepth: 1, maxChildren: 2, minGames: 250 }), undefined, an.evaluator);
    expect(strict.nodes.root.mistakes?.map((m) => m.san)).toEqual(['h6', 'd6']);
  });

  it('a mistake that reads as a gain for the opponent, or a game-over position, is never kept; without analyseMany a tree carries no mistakes', async () => {
    const fake = fakeClient(mistakesFixture().map);
    const an = fakeAnalyser(
      analysisTable([
        [[], { cp: 0 }, 'f8c5'],
        [['h7h6'], { cp: -200 }, 'd2d4'],
        [['d7d6'], { cp: 500 }, null],
        [['a7a6'], { cp: 50 }, 'd2d4'],
        [['f8c5', 'c2c3'], { cp: 0 }, null],
        [['g8f6', 'd2d3'], { cp: 0 }, null],
      ]),
    );
    const band = await buildTree(ITALIAN, RATINGS, fake.client, mparams, undefined, an.evaluator);
    expect(band.nodes.root.mistakes).toBeUndefined();
    const plain = fakeEvaluator(evalMap([[['f8c5', 'c2c3'], { cp: 0 }], [['g8f6', 'd2d3'], { cp: 0 }]]));
    const none = await buildTree(ITALIAN, RATINGS, fakeClient(mistakesFixture().map).client, mparams, undefined, plain.evaluator);
    expect(none.nodes.root.mistakes).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Mistakes from the games under 1400 (one-tree 07)
// ---------------------------------------------------------------------------

/** Fake explorer with two tables: `low` answers MISTAKE_RATINGS calls, `pooled` every other; records each call. */
function splitClient(pooled: Map<string, ExplorerPosition>, low: Map<string, ExplorerPosition>) {
  const calls: Call[] = [];
  const client: ExplorerClient = {
    async position(play, ratings) {
      calls.push({ play: [...play], ratings: [...ratings] });
      const table = ratings.join(',') === LOW.join(',') ? low : pooled;
      const pos = table.get(play.join(','));
      if (!pos) throw new Error(`fake explorer: unexpected position ${play.join(',')} at ${ratings.join(',')}`);
      return structuredClone(pos);
    },
  };
  return { client, calls, lowKeys: () => calls.filter((c) => c.ratings.join(',') === LOW.join(',')).map((c) => c.play.join(',')) };
}

/**
 * Pooled: 3…h6 is 1% at the root (under the 2% floor), so the pooled games have no mistake candidate. Under 1400
 * it is 10%, 3…Nd4 7.5%; after 3…Bc5 4.c3 4…h6 is 20%; after 3…Nf6 4.d3 4…h6 has too few games (100 < 150).
 */
function lowRatedFixture() {
  const pooled = fixtures(TRUNK);
  pooled.add([], P(10000, [M('f8c5', 'Bc5', 6000), M('g8f6', 'Nf6', 2500), M('h7h6', 'h6', 100)]));
  pooled.add(['f8c5'], P(6000, [M('c2c3', 'c3', 6000)]));
  pooled.add(['f8c5', 'c2c3'], P(6000, [M('g8f6', 'Nf6', 5000), M('d7d6', 'd6', 1000)]));
  pooled.add(['f8c5', 'c2c3', 'g8f6'], P(5000, [M('d2d4', 'd4', 5000)]));
  pooled.add(['f8c5', 'c2c3', 'g8f6', 'd2d4'], P(5000, [M('e5d4', 'exd4', 4900), M('f6e4', 'Nxe4', 100)]));
  pooled.add(['f8c5', 'c2c3', 'd7d6'], P(1000, [M('d2d4', 'd4', 1000)]));
  pooled.add(['f8c5', 'c2c3', 'd7d6', 'd2d4'], P(1000, [M('e5d4', 'exd4', 1000)]));
  pooled.add(['g8f6'], P(2500, [M('d2d3', 'd3', 2500)]));
  pooled.add(['g8f6', 'd2d3'], P(2500, [M('f8c5', 'Bc5', 2500)]));
  pooled.add(['g8f6', 'd2d3', 'f8c5'], P(2500, [M('c2c3', 'c3', 2500)]));
  pooled.add(['g8f6', 'd2d3', 'f8c5', 'c2c3'], P(2500, [M('d7d6', 'd6', 2500)]));
  const low = fixtures(TRUNK);
  low.add([], P(4000, [M('f8c5', 'Bc5', 2000), M('g8f6', 'Nf6', 1000), M('h7h6', 'h6', 400), M('c6d4', 'Nd4', 300)]));
  low.add(['f8c5', 'c2c3'], P(1000, [M('g8f6', 'Nf6', 600), M('h7h6', 'h6', 200), M('d7d6', 'd6', 200)]));
  low.add(['g8f6', 'd2d3'], P(500, [M('f8c5', 'Bc5', 400), M('h7h6', 'h6', 100)]));
  // Leaves after your move: 5…Nxe4 is 30% under 1400 (2% pooled); 5…exd4 would be the tree's reply there.
  low.add(['f8c5', 'c2c3', 'g8f6', 'd2d4'], P(1000, [M('e5d4', 'exd4', 600), M('f6e4', 'Nxe4', 300)]));
  low.add(['f8c5', 'c2c3', 'd7d6', 'd2d4'], P(100, []));
  low.add(['g8f6', 'd2d3', 'f8c5', 'c2c3'], P(100, []));
  return { pooled: pooled.map, low: low.map };
}

/** Your moves' positions (any eval) and the mistakes' analyses; 3…Nf6, a reply, would read as a mistake too. */
const LOW_ANALYSIS = () =>
  analysisTable([
    [[], { cp: 20 }, 'f8c5'],
    [['g8f6'], { cp: 400 }, 'f3g5'], // a reply, never a mistake
    [['h7h6'], { cp: 160 }, 'd2d4'], // +140
    [['c6d4'], { cp: 300 }, 'f3d4'], // +280
    [['f8c5', 'c2c3'], { cp: 30 }, 'g8f6'],
    [['f8c5', 'c2c3', 'h7h6'], { cp: 200 }, 'd2d4'], // +170
    [['f8c5', 'c2c3', 'g8f6', 'd2d4'], { cp: 0 }, null],
    [['f8c5', 'c2c3', 'g8f6', 'd2d4', 'f6e4'], { cp: 250 }, 'd4d5'], // +250 at a leaf
    [['f8c5', 'c2c3', 'd7d6', 'd2d4'], { cp: 0 }, null],
    [['g8f6', 'd2d3'], { cp: 0 }, null],
    [['g8f6', 'd2d3', 'f8c5', 'c2c3'], { cp: 0 }, null],
  ]);

const LEAF_KEYS = [k('f8c5', 'c2c3', 'g8f6', 'd2d4'), k('f8c5', 'c2c3', 'd7d6', 'd2d4'), k('g8f6', 'd2d3', 'f8c5', 'c2c3')];
const LOW_KEYS = [k(), k('f8c5', 'c2c3'), LEAF_KEYS[0], LEAF_KEYS[1], k('g8f6', 'd2d3'), LEAF_KEYS[2]];

/** The band without its mistakes. */
const withoutMistakes = (band: BandTree): BandTree => ({
  ...band,
  nodes: Object.fromEntries(
    Object.entries(band.nodes).map(([id, n]) => {
      const copy = { ...n };
      delete copy.mistakes;
      return [id, copy];
    }),
  ),
});

describe('buildTree: mistakes from the games under 1400', () => {
  const lparams = params({ maxDepth: 2, maxChildren: 2, minGames: 150 });

  it("finds the mistakes in MISTAKE_RATINGS' games wherever the opponent is to move; replies and your moves stay pooled", async () => {
    const fx = lowRatedFixture();
    const fake = splitClient(fx.pooled, fx.low);
    const an = fakeAnalyser(LOW_ANALYSIS());

    const band = await buildTree(ITALIAN, RATINGS, fake.client, lparams, undefined, an.evaluator, LOW);

    expect(band.ratings).toEqual(RATINGS);
    expect(band.nodes.root.mistakes).toEqual([
      { san: 'h6', uci: 'h7h6', share: 0.1, games: 400, punish: { san: 'd4', uci: 'd2d4' }, gain: 140 },
      { san: 'Nd4', uci: 'c6d4', share: 0.075, games: 300, punish: { san: 'Nxd4', uci: 'f3d4' }, gain: 280 },
    ]);
    expect(node(band, 'f8c5.c2c3').mistakes).toEqual([
      { san: 'h6', uci: 'h7h6', share: 0.2, games: 200, punish: { san: 'd4', uci: 'd2d4' }, gain: 170 },
    ]);
    expect(node(band, 'g8f6.d2d3').mistakes).toBeUndefined();
    expect(node(band, 'f8c5.c2c3.g8f6.d2d4').mistakes).toEqual([
      { san: 'Nxe4', uci: 'f6e4', share: 0.3, games: 300, punish: { san: 'd5', uci: 'd4d5' }, gain: 250 },
    ]);

    // The tree is the pooled one: the same as a build without mistakes.
    const plain = await buildTree(ITALIAN, RATINGS, splitClient(fx.pooled, fx.low).client, lparams, undefined, { evaluateMany: an.evaluator.evaluateMany });
    expect(withoutMistakes(band)).toEqual(plain);
    expect(ids(plain)).toEqual(['f8c5.c2c3', 'f8c5.c2c3.d7d6.d2d4', 'f8c5.c2c3.g8f6.d2d4', 'g8f6.d2d3', 'g8f6.d2d3.f8c5.c2c3', 'root']);

    // One low-rated call per position with the opponent to move, leaves after your move included, in tree order.
    expect(fake.lowKeys()).toEqual(LOW_KEYS);
  });

  it('without analyseMany no low-rated call is made; without mistakeRatings the pooled games give the mistakes', async () => {
    const fx = lowRatedFixture();
    const fake = splitClient(fx.pooled, fx.low);
    await buildTree(ITALIAN, RATINGS, fake.client, lparams, undefined, { evaluateMany: fakeAnalyser(LOW_ANALYSIS()).evaluator.evaluateMany }, LOW);
    expect(fake.lowKeys()).toEqual([]);

    const pooledOnly = splitClient(fx.pooled, fx.low);
    const band = await buildTree(ITALIAN, RATINGS, pooledOnly.client, lparams, undefined, fakeAnalyser(LOW_ANALYSIS()).evaluator);
    expect(pooledOnly.lowKeys()).toEqual([]);
    // One call per leaf, not one for the replies and another for the mistakes.
    const keys = pooledOnly.calls.map((c) => c.play.join(','));
    expect(keys.length).toBe(new Set(keys).size);
    expect(band.nodes.root.mistakes).toBeUndefined(); // h6 is 1% pooled
  });

  it('buildOpeningTree passes mistakeRatings through', async () => {
    const fx = lowRatedFixture();
    const tree = await buildOpeningTree(ITALIAN, RATINGS, splitClient(fx.pooled, fx.low).client, lparams, ['rapid'], undefined, fakeAnalyser(LOW_ANALYSIS()).evaluator, LOW);
    expect(tree.bands[0].nodes.root.mistakes?.map((m) => m.san)).toEqual(['h6', 'Nd4']);
  });
});

describe('addMistakes: recomputes the mistakes of a built tree', () => {
  const lparams = params({ maxDepth: 2, maxChildren: 2, minGames: 150 });

  it("gives the tree a fresh build would have, changing nothing but the mistakes, with low-rated calls only", async () => {
    const fx = lowRatedFixture();
    const an = fakeAnalyser(LOW_ANALYSIS());
    const fresh = await buildOpeningTree(ITALIAN, RATINGS, splitClient(fx.pooled, fx.low).client, lparams, ['rapid'], undefined, an.evaluator, LOW);
    const old = await buildOpeningTree(ITALIAN, RATINGS, splitClient(fx.pooled, fx.low).client, lparams, ['rapid'], undefined, { evaluateMany: an.evaluator.evaluateMany });
    // A stale mistake where the low-rated games have none, and one replaced at the root.
    old.bands[0].nodes['g8f6.d2d3'].mistakes = [{ san: 'h6', uci: 'h7h6', share: 0.04, games: 100, punish: { san: 'd4', uci: 'd2d4' }, gain: 120 }];
    old.bands[0].nodes.root.mistakes = [{ san: 'd6', uci: 'd7d6', share: 0.03, games: 300, punish: { san: 'd4', uci: 'd2d4' }, gain: 110 }];
    const before = structuredClone(old);
    const fake = splitClient(fx.pooled, fx.low);

    const out = await addMistakes(old, fake.client, LOW, an.evaluator);

    expect(out).toEqual({ ...fresh, generatedAt: old.generatedAt });
    expect(old).toEqual(before); // the input is left alone
    expect(fake.lowKeys()).toEqual(LOW_KEYS);
    // Pooled calls only at the leaves, for the replies the tree would keep there.
    expect(fake.calls.filter((c) => c.ratings.join(',') !== LOW.join(',')).map((c) => c.play.join(','))).toEqual(LEAF_KEYS);
  });

  it('walks a Black root after your first move: the line includes it', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000)]));
    fx.add(['f8c5'], P(5000, [M('c2c3', 'c3', 4000), M('d2d3', 'd3', 1000)]));
    fx.add(['f8c5', 'c2c3'], P(100, []));
    fx.add(['f8c5', 'd2d3'], P(100, []));
    const low = fixtures(TRUNK);
    low.add(['f8c5'], P(1000, [M('c2c3', 'c3', 500), M('f3g5', 'Ng5', 300)]));
    const an = fakeAnalyser(
      analysisTable([
        [['f8c5'], { cp: 30 }, 'c2c3'],
        [['f8c5', 'f3g5'], { cp: -200 }, 'd8g5'],
      ]),
    );
    const plain = await buildOpeningTree(ITALIAN_BLACK, RATINGS, fakeClient(fx.map).client, params({ maxDepth: 1 }), ['rapid']);

    const out = await addMistakes(plain, splitClient(fx.map, low.map).client, LOW, an.evaluator);

    expect(out.bands[0].nodes.root.mistakes).toEqual([
      { san: 'Ng5', uci: 'f3g5', share: 0.3, games: 300, punish: { san: 'Qxg5', uci: 'd8g5' }, gain: 230 },
    ]);
  });
});
