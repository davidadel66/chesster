import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { buildBandTree, buildOpeningTree } from './build';
import { ITALIAN, BANDS, SPEEDS, DEFAULT_BAND, TREE_PARAMS, treeParams } from '../openings';
import type { BandConfig, TreeParams } from '../openings';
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
  minLearnerScore: 0.45,
  minLearnerShare: 0.05,
  maxLearnerLoss: 100,
  minCandidateShare: 0.02,
  minMistakeShare: 0.02,
  minMistakeGain: 100,
  maxMistakes: 3,
};
const params =(over: Partial<TreeParams> = {}): TreeParams => ({ ...BASE, ...over });

const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
const BAND: BandConfig = { id: '1800plus', label: '1800+', ratings: [1800, 2000, 2200, 2500], min: 1800, botRating: 2000 };

/** 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move. */
const ROOT_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

/** Trunk reaching a position where Black can castle short (…Bc5 4.c3 Nf6 5.d3). */
const CASTLE: Parameters<typeof buildBandTree>[0] = {
  id: 'castle-test',
  name: 'Castle Test',
  learner: 'white',
  trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3'],
};

/**
 * The Italian as Black: you're to move after the trunk, so the root carries your first move. A fixture since no
 * shipped opening does this any more (ADR 0002); the builder keeps supporting it for "as White" versions.
 */
const ITALIAN_BLACK: Parameters<typeof buildBandTree>[0] = {
  id: 'italian-black',
  name: 'Italian Game',
  learner: 'black',
  trunk: TRUNK,
};

/** Trunk reaching a position where Black's b2 pawn can capture-promote on a1 or c1. */
const PROMO: Parameters<typeof buildBandTree>[0] = {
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

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe('openings constants', () => {
  it('ITALIAN, BANDS, DEFAULT_BAND, SPEEDS and TREE_PARAMS match the spec', () => {
    expect(ITALIAN).toEqual({ id: 'italian', name: 'Italian Game', learner: 'white', trunk: TRUNK, blurb: expect.any(String) });
    expect(BANDS).toEqual([
      { id: 'u1000', label: 'Under 1000', ratings: [0], min: 0, botRating: 1000 },
      { id: '1000-1200', label: '1000–1200', ratings: [1000], min: 1000, botRating: 1100 },
      { id: '1200-1400', label: '1200–1400', ratings: [1200], min: 1200, botRating: 1300 },
      { id: '1400-1600', label: '1400–1600', ratings: [1400], min: 1400, botRating: 1500 },
      { id: '1600-1800', label: '1600–1800', ratings: [1600], min: 1600, botRating: 1700 },
      { id: '1800plus', label: '1800+', ratings: [1800, 2000, 2200, 2500], min: 1800, botRating: 2000 },
    ]);
    expect(DEFAULT_BAND).toBe('1000-1200');
    expect(SPEEDS).toEqual(['blitz', 'rapid', 'classical']);
    expect(TREE_PARAMS).toEqual(BASE);
  });
});

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

describe('buildBandTree: root', () => {
  it('first call is the trunk with the band ratings; root fields come from the trunk position', async () => {
    const fx = fixtures(TRUNK);
    // 299 < minGames, so the root is a leaf and nothing else is fetched.
    fx.add([], P(299, [M('f8c5', 'Bc5', 200)], O_ROOT));
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params());

    expect(fake.calls).toEqual([{ play: TRUNK, ratings: [1800, 2000, 2200, 2500] }]);
    expect(band.bandId).toBe('1800plus');
    expect(band.label).toBe('1800+');
    expect(band.ratings).toEqual([1800, 2000, 2200, 2500]);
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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params());

    expect(node(band, 'root').children).toEqual(['f8c5']);
    expect(fake.keys()).toEqual([k(), k('f8c5')]);
  });

  it('maxDepth 0 makes the root a leaf without any further call', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 600), M('g8f6', 'Nf6', 400)]));
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 0 }));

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

describe('buildBandTree: candidate filtering and ordering', () => {
  it('keeps moves with share >= minShare (0.05 kept, 0.049 dropped), shares computed against total(pos)', async () => {
    const fake = fakeClient(filteringFixture().map);

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxChildren: 10, maxDepth: 1 }));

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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxChildren: 10, maxDepth: 1 }));

    const sans = node(band, 'root').children.map((id) => node(band, id).opponentMove!.san);
    expect(sans).toEqual(['Bc5', 'h6', 'Nf6', 'd6', 'Nd4', 'Be7']);
    const games = node(band, 'root').children.map((id) => node(band, id).games);
    expect(games).toEqual([300, 150, 150, 100, 60, 50]);
  });

  it('caps children at maxChildren after sorting and never fetches the cut moves', async () => {
    const fake = fakeClient(filteringFixture().map);

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxChildren: 3, maxDepth: 1 }));

    expect(node(band, 'root').children).toEqual(['f8c5.d2d3', 'h7h6.d2d3', 'g8f6.d2d3']);
    expect(ids(band)).toEqual(['f8c5.d2d3', 'g8f6.d2d3', 'h7h6.d2d3', 'root']);
    expect(fake.keys()).toEqual([k(), k('f8c5'), k('h7h6'), k('g8f6')]);
  });

  it('with the default maxChildren of 5, the sixth qualifying move (Be7 at exactly 5%) is cut', async () => {
    const fake = fakeClient(filteringFixture().map);

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 1 }));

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

describe('buildBandTree: share, pathShare and games', () => {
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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 2 }));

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

describe('buildBandTree: leaves', () => {
  it('a child whose next position has < minGames games keeps its learnerMove but gets no children', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 700)]));
    fx.add(['f8c5'], P(700, [M('c2c3', 'c3', 500)]));
    fx.add(['f8c5', 'c2c3'], P(299, [M('g8f6', 'Nf6', 200)])); // 299 < 300: stop here
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params());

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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params());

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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ minPathShare: 0.25 }));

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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 2 }));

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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 1 }));

    const child = node(band, 'g8f6.d2d3');
    expect(child.depth).toBe(1);
    expect(child.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 1000 });
    expect(child.children).toEqual([]);
    expect(fake.keys()).toEqual([k(), k('g8f6')]);
  });
});

// ---------------------------------------------------------------------------
// Learner reply
// ---------------------------------------------------------------------------

/** Root has a single move 3…Nd4; the reply position is supplied by the test. maxDepth 1 keeps it to 2 calls. */
async function learnerAfterNd4(replies: ExplorerMove[]) {
  const fx = fixtures(TRUNK);
  fx.add([], P(1000, [M('c6d4', 'Nd4', 1000)]));
  fx.add(['c6d4'], P(5000, replies));
  const fake = fakeClient(fx.map);
  const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 1 }));
  const [childId] = node(band, 'root').children;
  return { band, child: node(band, childId) };
}

describe('buildBandTree: learner reply', () => {
  it('skips the most-played trap scoring 0.23 for the second-most-played reply scoring 0.55', async () => {
    const { child } = await learnerAfterNd4([
      W('f3e5', 'Nxe5', 230, 0, 770), // 1000 games, scores 0.23
      W('f3d4', 'Nxd4', 400, 80, 320), // 800 games, scores (400 + 40) / 800 = 0.55
      W('c2c3', 'c3', 90, 0, 10), // qualifies but fewer games
    ]);

    expect(child.learnerMove).toEqual({ san: 'Nxd4', uci: 'f3d4', games: 800 });
    expect(child.id).toBe('c6d4.f3d4');
    expect(child.fen).toBe('r1bqkbnr/pppp1ppp/8/4p3/2BNP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4');
  });

  it('falls back to the most-played reply when every reply scores below minLearnerScore', async () => {
    const { child } = await learnerAfterNd4([
      W('f3e5', 'Nxe5', 230, 0, 770), // 0.23
      W('f3d4', 'Nxd4', 320, 0, 480), // 0.40
      W('c2c3', 'c3', 44, 0, 56), // 0.44
    ]);

    expect(child.learnerMove).toEqual({ san: 'Nxe5', uci: 'f3e5', games: 1000 });
    expect(child.id).toBe('c6d4.f3e5');
    expect(child.fen).toBe('r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4');
  });

  it('a score of exactly minLearnerScore qualifies, with draws counting half', async () => {
    const { child } = await learnerAfterNd4([
      W('f3e5', 'Nxe5', 230, 0, 770), // 0.23
      W('f3d4', 'Nxd4', 320, 80, 400), // (320 + 80/2) / 800 = 0.45 exactly
      W('c2c3', 'c3', 90, 0, 10), // 0.9 but only 100 games
    ]);

    expect(child.learnerMove).toEqual({ san: 'Nxd4', uci: 'f3d4', games: 800 });
  });

  it('draws count half, not fully: 0.4375 does not qualify even though (white + draws) / games = 0.5', async () => {
    const { child } = await learnerAfterNd4([
      W('f3e5', 'Nxe5', 230, 0, 770), // 0.23
      W('f3d4', 'Nxd4', 300, 100, 400), // (300 + 50) / 800 = 0.4375
      W('c2c3', 'c3', 270, 0, 30), // 0.9, 300 games (6%, above minLearnerShare)
    ]);

    expect(child.learnerMove).toEqual({ san: 'c3', uci: 'c2c3', games: 300 });
  });

  it('ties on games among qualified replies go to the first in explorer order', async () => {
    const run = async (replies: ExplorerMove[]) => {
      const fx = fixtures(TRUNK);
      fx.add([], P(1000, [M('f8c5', 'Bc5', 1000)]));
      fx.add(['f8c5'], P(5000, replies));
      const fake = fakeClient(fx.map);
      const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 1 }));
      return node(band, node(band, 'root').children[0]).learnerMove;
    };

    expect(await run([M('d2d3', 'd3', 500, 0.5), M('c2c3', 'c3', 500, 0.6), M('b2b4', 'b4', 100, 0.9)])).toEqual({
      san: 'd3',
      uci: 'd2d3',
      games: 500,
    });
    expect(await run([M('c2c3', 'c3', 500, 0.6), M('d2d3', 'd3', 500, 0.5), M('b2b4', 'b4', 100, 0.9)])).toEqual({
      san: 'c3',
      uci: 'c2c3',
      games: 500,
    });
  });
});

// ---------------------------------------------------------------------------
// Share floor for your move (ADR 0001)
// ---------------------------------------------------------------------------

describe('buildBandTree: share floor for your move (minLearnerShare)', () => {
  // learnerAfterNd4's reply position has 5000 games, so 5% is 250 games.
  it('a 46%-scoring move with 3% share loses to a 44% main move', async () => {
    const { child } = await learnerAfterNd4([
      W('f3d4', 'Nxd4', 1320, 0, 1680), // 3000 games (60%), scores 0.44
      W('c2c3', 'c3', 69, 0, 81), // 150 games (3%), scores 0.46
    ]);

    expect(child.learnerMove).toEqual({ san: 'Nxd4', uci: 'f3d4', games: 3000 });
  });

  it('a 6%-share move scoring 50% beats a 42% main move', async () => {
    const { child } = await learnerAfterNd4([
      W('f3d4', 'Nxd4', 1260, 0, 1740), // 3000 games (60%), scores 0.42
      W('c2c3', 'c3', 150, 0, 150), // 300 games (6%), scores 0.5
    ]);

    expect(child.learnerMove).toEqual({ san: 'c3', uci: 'c2c3', games: 300 });
  });

  it('with no qualifying move, the pick falls back to the most-played move', async () => {
    const { child } = await learnerAfterNd4([
      W('f3e5', 'Nxe5', 400, 0, 600), // 1000 games (20%), scores 0.4: most played
      W('f3d4', 'Nxd4', 344, 0, 456), // 800 games (16%), scores 0.43
      W('c2c3', 'c3', 180, 0, 20), // 200 games (4%), scores 0.9: under the floor
      W('d2d3', 'd3', 120, 0, 30), // 150 games (3%), scores 0.8: under the floor
    ]);

    expect(child.learnerMove).toEqual({ san: 'Nxe5', uci: 'f3e5', games: 1000 });
  });

  it("the share is against the position's total games: exactly 5% qualifies, 4.98% does not", async () => {
    // The listed moves sum to 2250 of 5000: c3's 250 would be 11% of the listed sum.
    const at5 = await learnerAfterNd4([W('f3d4', 'Nxd4', 800, 0, 1200), W('c2c3', 'c3', 150, 0, 100)]);
    expect(at5.child.learnerMove).toEqual({ san: 'c3', uci: 'c2c3', games: 250 });

    const under = await learnerAfterNd4([W('f3d4', 'Nxd4', 800, 0, 1200), W('c2c3', 'c3', 149, 0, 100)]);
    expect(under.child.learnerMove).toEqual({ san: 'Nxd4', uci: 'f3d4', games: 2000 });
  });

  it("the engine veto's 2% candidate floor is unchanged: a 3% move can still be vetoed in", async () => {
    const { child } = await vetoAfterNf6([M('d2d3', 'd3', 4000), M('f3g5', 'Ng5', 300, 0.3)], {
      d2d3: { cp: 0 },
      f3g5: { cp: 150 },
    });

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 300 });
  });
});

// ---------------------------------------------------------------------------
// Standard UCI derivation
// ---------------------------------------------------------------------------

describe('buildBandTree: standard UCI from SAN', () => {
  it("castling: Lichess king-takes-rook uci (e8h8 / e1h1) is stored as e8g8 / e1g1 and used in the next play paths", async () => {
    const fx = fixtures(CASTLE.trunk);
    fx.add([], P(1000, [W('e8h8', 'O-O', 250, 100, 250) /* 600 */]));
    fx.add(['e8g8'], P(600, [W('e1h1', 'O-O', 300, 0, 200) /* 500 */]));
    fx.add(['e8g8', 'e1g1'], P(0, []));
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(CASTLE, BAND, fake.client, params());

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

    const band = await buildBandTree(PROMO, BAND, fake.client, params({ maxDepth: 1 }));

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

  it('an opponent SAN that chess.js rejects makes buildBandTree reject', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('d8h4', 'Qxh7', 600)]), false);
    const fake = fakeClient(fx.map);

    await expect(buildBandTree(ITALIAN, BAND, fake.client, params())).rejects.toThrow();
  });

  it('a learner SAN that chess.js rejects makes buildBandTree reject', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('f8c5', 'Bc5', 600)]));
    fx.add(['f8c5'], P(600, [M('d1f7', 'Qxf7', 600)]), false);
    const fake = fakeClient(fx.map);

    await expect(buildBandTree(ITALIAN, BAND, fake.client, params())).rejects.toThrow();
  });

  it('an explorer client error propagates', async () => {
    const fake = fakeClient(new Map()); // even the trunk position is unknown -> throws

    await expect(buildBandTree(ITALIAN, BAND, fake.client, params())).rejects.toThrow(/unexpected position/);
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

describe('buildBandTree: identity fields', () => {
  it('ids are the post-trunk UCI path joined by ".", and parentId / depth / ply / fen match a chess.js replay', async () => {
    const fake = fakeClient(identityFixture().map);

    const band = await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 3 }));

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

describe('buildBandTree: call order', () => {
  it("calls are strictly sequential and depth-first: a child's subtree is fetched before its next sibling", async () => {
    const fake = fakeClient(identityFixture().map);

    await buildBandTree(ITALIAN, BAND, fake.client, params({ maxDepth: 3 }));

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
    for (const c of fake.calls) expect(c.ratings).toEqual([1800, 2000, 2200, 2500]);
  });
});

// ---------------------------------------------------------------------------
// Opening inheritance
// ---------------------------------------------------------------------------

describe('buildBandTree: opening inheritance', () => {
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

    const band = await buildBandTree(
      ITALIAN,
      BAND,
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
// buildOpeningTree
// ---------------------------------------------------------------------------

/** One fixture Map per band (keyed by ratings), each keyed by play.join(','). */
function bandAwareClient(byRatings: Record<string, Map<string, ExplorerPosition>>, events: string[]) {
  const calls: Call[] = [];
  const client: ExplorerClient = {
    async position(play, ratings) {
      calls.push({ play: [...play], ratings: [...ratings] });
      events.push(`call:${ratings.join(',')}`);
      await new Promise((resolve) => setTimeout(resolve, 0));
      const pos = byRatings[ratings.join(',')]?.get(play.join(','));
      if (!pos) throw new Error(`fake explorer: unexpected position ${ratings.join(',')} ${play.join(',')}`);
      return structuredClone(pos);
    },
  };
  return { client, calls };
}

/** Three of the levels (Under 1000, 1400–1600, 1800+), lowest first, for the three-band fixtures below. */
const THREE_BANDS: BandConfig[] = [BANDS[0], BANDS[3], BANDS[5]];

function threeBandFixtures() {
  // Under 1000: root too small -> 1 node, 1 leaf, max depth 0
  const low = fixtures(TRUNK);
  low.add([], P(200, [M('f8c5', 'Bc5', 150)]));

  // 1400–1600: root + 'f8c5.c2c3' (learner, leaf) + 'g8f6' (no learner) -> 3 nodes, 2 leaves, max depth 1
  const mid = fixtures(TRUNK);
  mid.add([], P(1000, [M('f8c5', 'Bc5', 600), M('g8f6', 'Nf6', 400)], O_ROOT));
  mid.add(['f8c5'], P(500, [M('c2c3', 'c3', 500)]));
  mid.add(['f8c5', 'c2c3'], P(100, []));
  mid.add(['g8f6'], P(100, [M('d2d3', 'd3', 100)]));

  // 1800+: a single chain to depth 2 -> 3 nodes, 1 leaf, max depth 2
  const high = fixtures(TRUNK);
  high.add([], P(2000, [M('g8f6', 'Nf6', 2000)]));
  high.add(['g8f6'], P(1500, [M('d2d3', 'd3', 1500)]));
  high.add(['g8f6', 'd2d3'], P(1000, [M('f8e7', 'Be7', 1000)]));
  high.add(['g8f6', 'd2d3', 'f8e7'], P(1000, [M('c2c3', 'c3', 1000)]));
  high.add(['g8f6', 'd2d3', 'f8e7', 'c2c3'], P(0, []));

  return {
    '0': low.map,
    '1400': mid.map,
    '1800,2000,2200,2500': high.map,
  };
}

describe('buildOpeningTree', () => {
  it('builds the bands in order with their own ratings and returns the opening metadata', async () => {
    const events: string[] = [];
    const fake = bandAwareClient(threeBandFixtures(), events);
    const speeds = ['blitz', 'rapid', 'classical'];

    const before = Date.now();
    const tree = await buildOpeningTree(ITALIAN, THREE_BANDS, fake.client, params(), speeds);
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

    expect(tree.bands.map((b) => b.bandId)).toEqual(['u1000', '1400-1600', '1800plus']);
    expect(tree.bands.map((b) => b.label)).toEqual(['Under 1000', '1400–1600', '1800+']);
    expect(tree.bands.map((b) => b.ratings)).toEqual([[0], [1400], [1800, 2000, 2200, 2500]]);
    expect(tree.bands.map((b) => b.rootId)).toEqual(['root', 'root', 'root']);
    expect(tree.bands.map((b) => b.nodes.root.games)).toEqual([200, 1000, 2000]);
    expect(tree.bands.map((b) => ids(b))).toEqual([
      ['root'],
      ['f8c5.c2c3', 'g8f6', 'root'],
      ['g8f6.d2d3', 'g8f6.d2d3.f8e7.c2c3', 'root'],
    ]);

    // Bands are built one after another: every call of band i precedes every call of band i+1.
    expect(fake.calls.map((c) => c.ratings.join(','))).toEqual([
      '0',
      '1400',
      '1400',
      '1400',
      '1400',
      '1800,2000,2200,2500',
      '1800,2000,2200,2500',
      '1800,2000,2200,2500',
      '1800,2000,2200,2500',
      '1800,2000,2200,2500',
    ]);
  });

  it('logs exactly two lines per band: before it, then a nodes / leaves / max depth summary', async () => {
    const events: string[] = [];
    const fake = bandAwareClient(threeBandFixtures(), events);
    const log = (msg: string) => {
      events.push(`log:${msg}`);
    };

    await buildOpeningTree(ITALIAN, THREE_BANDS, fake.client, params(), ['blitz', 'rapid', 'classical'], log);

    const logs = events.filter((e) => e.startsWith('log:'));
    expect(logs).toEqual([
      'log:Building band Under 1000…',
      'log:Under 1000: 1 nodes, 1 leaves, max depth 0',
      'log:Building band 1400–1600…',
      'log:1400–1600: 3 nodes, 2 leaves, max depth 1',
      'log:Building band 1800+…',
      'log:1800+: 3 nodes, 1 leaves, max depth 2',
    ]);
    // "Before each band" / "after it": the log lines bracket that band's client calls.
    expect(events).toEqual([
      'log:Building band Under 1000…',
      'call:0',
      'log:Under 1000: 1 nodes, 1 leaves, max depth 0',
      'log:Building band 1400–1600…',
      'call:1400',
      'call:1400',
      'call:1400',
      'call:1400',
      'log:1400–1600: 3 nodes, 2 leaves, max depth 1',
      'log:Building band 1800+…',
      'call:1800,2000,2200,2500',
      'call:1800,2000,2200,2500',
      'call:1800,2000,2200,2500',
      'call:1800,2000,2200,2500',
      'call:1800,2000,2200,2500',
      'log:1800+: 3 nodes, 1 leaves, max depth 2',
    ]);
  });

  it('log is optional, and trunkSan is derived from whatever trunk the opening has', async () => {
    const fx = fixtures(CASTLE.trunk);
    fx.add([], P(10, []));
    const events: string[] = [];
    const fake = bandAwareClient({ '1400': fx.map }, events);
    const band: BandConfig = { id: '1400-1600', label: '1400–1600', ratings: [1400], min: 1400, botRating: 1500 };

    const tree = await buildOpeningTree(CASTLE, [band], fake.client, params(), ['rapid']);

    expect(tree.openingId).toBe('castle-test');
    expect(tree.name).toBe('Castle Test');
    expect(tree.trunk).toEqual(CASTLE.trunk);
    expect(tree.trunkSan).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3']);
    expect(tree.speeds).toEqual(['rapid']);
    expect(tree.bands).toHaveLength(1);
    expect(tree.bands[0].nodes.root.ply).toBe(9);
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
    const deep = await buildOpeningTree(DEEP, [BAND], fakeClient(threePercentPath()).client, treeParams(DEEP), ['rapid']);
    const shallow = await buildOpeningTree(ITALIAN, [BAND], fakeClient(threePercentPath()).client, treeParams(ITALIAN), ['rapid']);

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
    const tree = await buildOpeningTree(DEEP, [BAND], fakeClient(threePercentPath()).client, treeParams(DEEP), ['rapid']);

    expect(tree.params).toEqual({
      minShare: 0.05,
      maxChildren: 5,
      minPathShare: 0.02,
      minGames: 300,
      maxDepth: 6,
      minLearnerScore: 0.45,
      minLearnerShare: 0.05,
      maxLearnerLoss: 100,
      minCandidateShare: 0.02,
      minMistakeShare: 0.02,
      minMistakeGain: 100,
      maxMistakes: 3,
    });
  });
});

// ---------------------------------------------------------------------------
// Engine veto (docs/active/engine-veto.spec.md)
// ---------------------------------------------------------------------------

/** BASE plus the engine-veto fields: maxLearnerLoss 100 cp, minCandidateShare 0.02. */
const VBASE: TreeParams = { ...BASE, maxLearnerLoss: 100, minCandidateShare: 0.02, minMistakeShare: 0.02, minMistakeGain: 100, maxMistakes: 3 };
const vparams = (over: Partial<TreeParams> = {}): TreeParams => ({ ...VBASE, ...over });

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
    vetoes: () => lines.filter((l) => l.startsWith('[veto] ')),
  };
}

/** After 3…Nf6, White's replies in explorer order; all score 0.5, so 4.d3 (most played) is the usual pick. */
const NF6_REPLIES = (): ExplorerMove[] => [
  M('d2d3', 'd3', 4000),
  M('f3g5', 'Ng5', 2500),
  M('b1c3', 'Nc3', 2000),
  M('d2d4', 'd4', 1000),
];
const D3 = { san: 'd3', uci: 'd2d3', games: 4000 };

/**
 * Root's only move is 3…Nf6; the reply position (total 10000) has `replies`. `evals` is keyed by White's
 * standard uci after 3…Nf6. maxDepth 1 keeps it to two client calls and one learner decision.
 */
async function vetoAfterNf6(replies: ExplorerMove[], evals: Record<string, Evaluation>, over: Partial<TreeParams> = {}) {
  const fx = fixtures(TRUNK);
  fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
  fx.add(['g8f6'], P(10000, replies));
  const fake = fakeClient(fx.map);
  const ev = fakeEvaluator(evalMap(Object.entries(evals).map(([uci, e]): [string[], Evaluation] => [['g8f6', uci], e])));
  const sink = logSink();
  const band = await buildBandTree(ITALIAN, BAND, fake.client, vparams({ maxDepth: 1, ...over }), sink.log, ev.evaluator);
  const [childId] = node(band, 'root').children;
  return { band, child: node(band, childId), fake, ev, sink };
}

describe('engine veto: params', () => {
  it('TREE_PARAMS sets maxLearnerLoss 100 and minCandidateShare 0.02', () => {
    expect(TREE_PARAMS).toMatchObject({ maxLearnerLoss: 100, minCandidateShare: 0.02 });
  });
});

describe('buildBandTree: engine veto threshold', () => {
  it('keeps the usual pick when the best candidate is exactly 99 cp better', async () => {
    const { child, sink, ev } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: 20 },
      f3g5: { cp: 119 },
      b1c3: { cp: 0 },
      d2d4: { cp: -50 },
    });

    expect(child.id).toBe('g8f6.d2d3');
    expect(child.learnerMove).toEqual(D3);
    expect(child.fen).toBe(fenAt('g8f6', 'd2d3'));
    expect(sink.vetoes()).toEqual([]);
    expect(ev.calls).toHaveLength(1); // the evaluator was consulted
  });

  it('keeps the usual pick at 99 cp in negative territory (−179 vs −80)', async () => {
    const { child, ev } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: -179 },
      f3g5: { cp: -80 },
      b1c3: { cp: -300 },
      d2d4: { cp: -400 },
    });

    expect(child.learnerMove).toEqual(D3);
    expect(ev.calls).toHaveLength(1);
  });

  it('vetoes at exactly 100 cp better: 4.Ng5 (120) replaces 4.d3 (20)', async () => {
    const { child } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: 20 },
      f3g5: { cp: 120 },
      b1c3: { cp: 0 },
      d2d4: { cp: -50 },
    });

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
    expect(child.id).toBe('g8f6.f3g5');
  });

  it('vetoes at exactly 100 cp in negative territory (−180 → −80)', async () => {
    const { child } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: -180 },
      f3g5: { cp: -80 },
      b1c3: { cp: -300 },
      d2d4: { cp: -400 },
    });

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
  });

  it('above the threshold the learner move is the best candidate, not the first one that clears the bar', async () => {
    const { child } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: 20 },
      f3g5: { cp: 150 },
      b1c3: { cp: 400 },
      d2d4: { cp: 300 },
    });

    expect(child.learnerMove).toEqual({ san: 'Nc3', uci: 'b1c3', games: 2000 });
    expect(child.id).toBe('g8f6.b1c3');
    expect(child.fen).toBe(fenAt('g8f6', 'b1c3'));
  });
});

describe('buildBandTree: engine veto replacement flows through', () => {
  it('id, learnerMove (its own san/uci/games), fen, ply, children and the next client path all use the new move', async () => {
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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, vparams({ maxDepth: 2 }), undefined, ev.evaluator);

    expect(ids(band)).toEqual(['g8f6.f3g5', 'g8f6.f3g5.d7d5.e4d5', 'root']);
    expect(node(band, 'root').children).toEqual(['g8f6.f3g5']);
    expect(node(band, 'g8f6.f3g5')).toEqual({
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
    const deep = node(band, 'g8f6.f3g5.d7d5.e4d5');
    expect(deep.parentId).toBe('g8f6.f3g5');
    expect(deep.ply).toBe(9);
    expect(deep.fen).toBe(fenAt('g8f6', 'f3g5', 'd7d5', 'e4d5'));
    expect(deep.learnerMove).toEqual({ san: 'exd5', uci: 'e4d5', games: 2500 });

    // The next position is fetched along the vetoed-in move, never along 4.d3.
    expect(fake.keys()).toEqual([k(), k('g8f6'), k('g8f6', 'f3g5'), k('g8f6', 'f3g5', 'd7d5')]);
    expect(JSON.stringify(band)).not.toContain('d2d3');
  });

  it('a vetoed-in castling move (Lichess e1h1) is stored as e1g1 and the next path uses e1g1', async () => {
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

    const band = await buildBandTree(ITALIAN, BAND, fake.client, vparams({ maxDepth: 2 }), undefined, ev.evaluator);

    const child = node(band, 'g8f6.e1g1');
    expect(child.learnerMove).toEqual({ san: 'O-O', uci: 'e1g1', games: 1500 });
    expect(child.fen).toBe(fenAt('g8f6', 'e1g1'));
    expect(fake.keys()).toEqual([k(), k('g8f6'), k('g8f6', 'e1g1')]);
    expect(ev.calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'e1g1')]]);
    expect(JSON.stringify(band)).not.toContain('e1h1');
  });
});

describe('buildBandTree: engine veto candidates (minCandidateShare)', () => {
  it('only moves with games / total(replyPos) >= 0.02 are evaluated (0.02 in, 0.019 out), in explorer order', async () => {
    // total(replyPos) = 10000 but the listed moves sum to 4540: 190/4540 would be 4.2%.
    const { child, ev } = await vetoAfterNf6(
      [
        M('d2d3', 'd3', 4000),
        M('f3g5', 'Ng5', 200), // exactly 0.02 -> candidate
        W('e1h1', 'O-O', 95, 0, 95), // 0.019 -> not evaluated
        M('b1c3', 'Nc3', 150), // 0.015 -> not evaluated
      ],
      { d2d3: { cp: 0 }, f3g5: { cp: 50 } }, // O-O / Nc3 are absent: evaluating them throws
    );

    expect(ev.calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5')]]);
    expect(child.learnerMove).toEqual(D3);
  });

  it('a 1.9% move is never chosen, however good it would be', async () => {
    const { child, ev } = await vetoAfterNf6(
      [M('d2d3', 'd3', 4000), M('f3g5', 'Ng5', 3000), M('d2d4', 'd4', 190)],
      { d2d3: { cp: 0 }, f3g5: { cp: 30 } },
    );

    expect(ev.calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5')]]);
    expect(child.learnerMove).toEqual(D3);
  });

  // These two drop minLearnerShare to 0: under the 5% floor a usual pick below minCandidateShare can only be a fallback.
  it('the usual pick is evaluated even below the share (Nc3 at 1.5%), appended LAST after the share-qualified candidates, and kept', async () => {
    const replies = [
      M('d2d3', 'd3', 4000, 0.4),
      M('b1c3', 'Nc3', 150, 0.6), // usual pick, 1.5% < minCandidateShare; 2nd in explorer order
      M('f3g5', 'Ng5', 3000, 0.4),
    ];
    const { child, ev } = await vetoAfterNf6(
      replies,
      { d2d3: { cp: 30 }, f3g5: { cp: 0 }, b1c3: { cp: 0 } },
      { minLearnerShare: 0 },
    );

    expect(ev.calls).toEqual([[fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5'), fenAt('g8f6', 'b1c3')]]);
    expect(child.learnerMove).toEqual({ san: 'Nc3', uci: 'b1c3', games: 150 });
  });

  it('a below-share usual pick can itself be vetoed', async () => {
    const replies = [M('d2d3', 'd3', 4000, 0.4), M('b1c3', 'Nc3', 150, 0.6), M('f3g5', 'Ng5', 3000, 0.4)];
    const { child, sink } = await vetoAfterNf6(
      replies,
      { d2d3: { cp: 0 }, f3g5: { cp: -40 }, b1c3: { cp: -100 } },
      { minLearnerShare: 0 },
    );

    expect(child.learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 4000 });
    expect(sink.vetoes()).toEqual(['[veto] 1800+ 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6: Nc3 → d3']);
  });
});

describe('buildBandTree: engine veto scoring', () => {
  it('mate beats any cp: mate in 15 replaces +50.00', async () => {
    const { child } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: 5000 },
      f3g5: { mate: 15 },
      b1c3: { cp: 0 },
      d2d4: { cp: 0 },
    });

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
  });

  it("result '1-0' beats mate in 1", async () => {
    const { child } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { mate: 1 },
      f3g5: { cp: 0 },
      b1c3: { result: '1-0' },
      d2d4: { cp: 0 },
    });

    expect(child.learnerMove).toEqual({ san: 'Nc3', uci: 'b1c3', games: 2000 });
  });

  it('being mated is worse than any cp: −9.00 replaces mate in −2', async () => {
    const { child } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { mate: -2 },
      f3g5: { cp: -900 },
      b1c3: { mate: -1 },
      d2d4: { result: '0-1' },
    });

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
  });

  it('a faster mate alone is not 100 better: mate 1 vs the usual pick mate 5 keeps the usual pick', async () => {
    const { child, ev } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { mate: 5 },
      f3g5: { mate: 1 },
      b1c3: { cp: 0 },
      d2d4: { cp: 0 },
    });

    expect(child.learnerMove).toEqual(D3);
    expect(ev.calls).toHaveLength(1);
  });

  it('a drawn result scores 0: it is exactly 100 better than −1.00, so it vetoes', async () => {
    const { child } = await vetoAfterNf6(NF6_REPLIES(), {
      d2d3: { cp: -100 },
      f3g5: { result: '1/2-1/2' },
      b1c3: { cp: -300 },
      d2d4: { cp: -300 },
    });

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
  });

  it('ties on the best score go to more games, even against explorer order', async () => {
    const { child } = await vetoAfterNf6(
      [M('d2d3', 'd3', 4000), M('b1c3', 'Nc3', 2000), M('f3g5', 'Ng5', 2500), M('d2d4', 'd4', 1000)],
      { d2d3: { cp: 0 }, b1c3: { cp: 300 }, f3g5: { cp: 300 }, d2d4: { cp: 0 } },
    );

    expect(child.learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
  });

  it('ties on score and games go to the first in explorer order', async () => {
    const evals: Record<string, Evaluation> = { d2d3: { cp: 0 }, d2d4: { cp: 300 }, b1c3: { cp: 300 } };

    const a = await vetoAfterNf6([M('d2d3', 'd3', 4000), M('d2d4', 'd4', 2000), M('b1c3', 'Nc3', 2000)], evals);
    expect(a.child.learnerMove).toEqual({ san: 'd4', uci: 'd2d4', games: 2000 });

    const b = await vetoAfterNf6([M('d2d3', 'd3', 4000), M('b1c3', 'Nc3', 2000), M('d2d4', 'd4', 2000)], evals);
    expect(b.child.learnerMove).toEqual({ san: 'Nc3', uci: 'b1c3', games: 2000 });
  });
});

/** Three learner decisions (one with a single candidate) plus two reply positions with no decision. */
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

describe('buildBandTree: engine veto call count', () => {
  it('evaluateMany is called exactly once per learner decision, fens in candidate order, never below minGames or with no moves', async () => {
    const fake = fakeClient(decisionsFixture().map);
    const ev = fakeEvaluator(DECISION_EVALS());

    const band = await buildBandTree(ITALIAN, BAND, fake.client, vparams({ maxDepth: 2 }), undefined, ev.evaluator);

    expect(ev.calls).toEqual([
      [fenAt('f8c5', 'c2c3'), fenAt('f8c5', 'd2d3'), fenAt('f8c5', 'e1g1')],
      [fenAt('f8c5', 'c2c3', 'g8f6', 'd2d4')],
      [fenAt('g8f6', 'd2d3'), fenAt('g8f6', 'f3g5')],
    ]);
    expect(node(band, 'h7h6').learnerMove).toBeNull();
    expect(node(band, 'd7d6').learnerMove).toBeNull();
  });

  it('with no veto the tree equals the one built without an evaluator', async () => {
    const plain = await buildBandTree(ITALIAN, BAND, fakeClient(decisionsFixture().map).client, vparams({ maxDepth: 2 }));
    const fake = fakeClient(decisionsFixture().map);
    const ev = fakeEvaluator(DECISION_EVALS());

    const band = await buildBandTree(ITALIAN, BAND, fake.client, vparams({ maxDepth: 2 }), undefined, ev.evaluator);

    expect(ev.calls).toHaveLength(3);
    expect(band).toEqual(plain);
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

describe('buildBandTree: no evaluator', () => {
  it('output is identical with the evaluator omitted or undefined, with or without log, and the veto params are inert', async () => {
    const run = (p: TreeParams, ...rest: unknown[]) =>
      (buildBandTree as (...a: unknown[]) => Promise<BandTree>)(
        ITALIAN,
        BAND,
        fakeClient(identityFixture().map).client,
        p,
        ...rest,
      );
    const sink = logSink();

    const omitted = await run(vparams({ maxDepth: 3 }));
    const withLog = await run(vparams({ maxDepth: 3 }), sink.log);
    const undef = await run(vparams({ maxDepth: 3 }), sink.log, undefined);
    // Extreme veto params would change the picks if anything consulted them without an evaluator.
    const extreme = await run(vparams({ maxDepth: 3, maxLearnerLoss: 0, minCandidateShare: 0.99 }));

    expect(withLog).toEqual(omitted);
    expect(undef).toEqual(omitted);
    expect(extreme).toEqual(omitted);
    expect(sink.vetoes()).toEqual([]);
  });

  it('without an evaluator the usual pick stands even where an engine would veto it', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    fx.add(['g8f6'], P(10000, NF6_REPLIES()));
    const sink = logSink();

    const band = await buildBandTree(ITALIAN, BAND, fakeClient(fx.map).client, vparams({ maxDepth: 1 }), sink.log);

    expect(node(band, 'g8f6.d2d3').learnerMove).toEqual(D3);
    expect(sink.vetoes()).toEqual([]);
  });
});

describe('buildBandTree: engine veto log', () => {
  it("logs one '[veto] <band label> <SAN line>: <popular> → <best>' line per override, none for kept picks", async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [M('f8c5', 'Bc5', 5000), M('g8f6', 'Nf6', 3000), M('h7h6', 'h6', 2000)]));
    fx.add(['f8c5'], P(6000, [M('c2c3', 'c3', 3000), M('d2d3', 'd3', 2000), W('e1h1', 'O-O', 500, 0, 500)]));
    fx.add(['g8f6'], P(4000, [M('d2d3', 'd3', 2500), M('f3g5', 'Ng5', 1500)]));
    fx.add(['h7h6'], P(2000, [M('d2d3', 'd3', 1200), M('d2d4', 'd4', 800)]));
    const ev = fakeEvaluator(
      evalMap([
        [['f8c5', 'c2c3'], { cp: 0 }],
        [['f8c5', 'd2d3'], { cp: 0 }],
        [['f8c5', 'e1g1'], { cp: 150 }], // veto: c3 → O-O
        [['g8f6', 'd2d3'], { cp: 0 }],
        [['g8f6', 'f3g5'], { cp: 80 }], // kept
        [['h7h6', 'd2d3'], { cp: -50 }],
        [['h7h6', 'd2d4'], { cp: 60 }], // veto: d3 → d4
      ]),
    );
    const sink = logSink();

    await buildBandTree(ITALIAN, BAND, fakeClient(fx.map).client, vparams({ maxDepth: 1 }), sink.log, ev.evaluator);

    expect(sink.vetoes()).toEqual([
      '[veto] 1800+ 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5: c3 → O-O',
      '[veto] 1800+ 1.e4 e5 2.Nf3 Nc6 3.Bc4 h6: d3 → d4',
    ]);
  });
});

describe('buildOpeningTree: engine veto', () => {
  function twoBands() {
    const mid = fixtures(TRUNK);
    mid.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    mid.add(['g8f6'], P(10000, [M('d2d3', 'd3', 4000), M('f3g5', 'Ng5', 2500)]));
    mid.add(['g8f6', 'f3g5'], P(100, []));
    const high = fixtures(TRUNK);
    high.add([], P(1000, [M('f8c5', 'Bc5', 1000)]));
    high.add(['f8c5'], P(5000, [M('c2c3', 'c3', 3000), M('d2d3', 'd3', 2000)]));
    high.add(['f8c5', 'd2d3'], P(100, []));
    const bands: BandConfig[] = [
      { id: '1400-1600', label: '1400–1600', ratings: [1400], min: 1400, botRating: 1500 },
      { id: '1800plus', label: '1800+', ratings: [1800, 2000, 2200, 2500], min: 1800, botRating: 2000 },
    ];
    const evals = evalMap([
      [['g8f6', 'd2d3'], { cp: 0 }],
      [['g8f6', 'f3g5'], { cp: 120 }], // veto: d3 → Ng5
      [['f8c5', 'c2c3'], { cp: 0 }],
      [['f8c5', 'd2d3'], { cp: 100 }], // veto: c3 → d3
    ]);
    return { maps: { '1400': mid.map, '1800,2000,2200,2500': high.map }, bands, evals };
  }

  it('passes log and evaluator through to every band and logs a [veto] line per override with that band label', async () => {
    const { maps, bands, evals } = twoBands();
    const fake = bandAwareClient(maps, []);
    const ev = fakeEvaluator(evals);
    const sink = logSink();

    const tree = await buildOpeningTree(ITALIAN, bands, fake.client, vparams({ maxDepth: 2 }), ['rapid'], sink.log, ev.evaluator);

    expect(ev.calls).toHaveLength(2);
    expect(node(tree.bands[0], 'g8f6.f3g5').learnerMove).toEqual({ san: 'Ng5', uci: 'f3g5', games: 2500 });
    expect(node(tree.bands[1], 'f8c5.d2d3').learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 2000 });
    expect(tree.params).toEqual(vparams({ maxDepth: 2 }));

    const lines = sink.vetoes();
    expect(lines).toEqual([
      '[veto] 1400–1600 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6: d3 → Ng5',
      '[veto] 1800+ 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5: c3 → d3',
    ]);
    // Each veto line falls inside its own band's build.
    const at = (s: string) => sink.lines.indexOf(s);
    expect(sink.lines.indexOf(lines[0])).toBeGreaterThan(at('Building band 1400–1600…'));
    expect(sink.lines.indexOf(lines[0])).toBeLessThan(at('Building band 1800+…'));
    expect(sink.lines.indexOf(lines[1])).toBeGreaterThan(at('Building band 1800+…'));
  });

  it('the evaluator still applies when log is undefined', async () => {
    const { maps, bands, evals } = twoBands();
    const ev = fakeEvaluator(evals);

    const tree = await buildOpeningTree(
      ITALIAN,
      bands,
      bandAwareClient(maps, []).client,
      vparams({ maxDepth: 2 }),
      ['rapid'],
      undefined,
      ev.evaluator,
    );

    expect(ids(tree.bands[0])).toEqual(['g8f6.f3g5', 'root']);
    expect(ids(tree.bands[1])).toEqual(['f8c5.d2d3', 'root']);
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

describe('buildBandTree: Black root carries your first move', () => {
  it("root position, ply and games are after your move; its children are White's replies to it, ids after it", async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000), Bm('g8f6', 'Nf6', 3000)], O_ROOT));
    fx.add(['f8c5'], P(4800, [M('c2c3', 'c3', 2000), M('d2d3', 'd3', 1500), M('b2b4', 'b4', 200)], O_GIUOCO));
    fx.add(['f8c5', 'c2c3'], P(2000, [Bm('g8f6', 'Nf6', 1200)]));
    fx.add(['f8c5', 'd2d3'], P(1500, [Bm('g8f6', 'Nf6', 1000)]));
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(ITALIAN_BLACK, BAND, fake.client, params({ maxDepth: 1 }));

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

describe('buildBandTree: your move is scored from your side (Black)', () => {
  it("the first move skips the most-played …Bc5 scoring 40% for Black for …Nf6 scoring 50% (wins for Black + draws/2)", async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000, 0.4), W('g8f6', 'Nf6', 1200, 1200, 1200)])); // Nf6: (1200 + 600) / 3600 = 0.5
    fx.add(['g8f6'], P(3500, []));
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(ITALIAN_BLACK, BAND, fake.client, params());

    expect(band.nodes.root.learnerMove).toEqual({ san: 'Nf6', uci: 'g8f6', games: 3600, share: 0.36 });
    expect(band.nodes.root.fen).toBe(fenAt('g8f6'));
    expect(fake.keys()).toEqual([k(), k('g8f6')]);
  });

  it('a deeper Black move skips the most-played reply scoring 40% for Black for one scoring 55% with a 10% share', async () => {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000)]));
    fx.add(['f8c5'], P(5000, [M('c2c3', 'c3', 5000)]));
    fx.add(['f8c5', 'c2c3'], P(5000, [Bm('g8f6', 'Nf6', 3000, 0.4), Bm('d7d6', 'd6', 500, 0.55), Bm('a7a6', 'a6', 200, 0.9)]));
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(ITALIAN_BLACK, BAND, fake.client, params({ maxDepth: 1 }));

    expect(node(band, 'c2c3.d7d6').learnerMove).toEqual({ san: 'd6', uci: 'd7d6', games: 500 });
  });

  it('a White opening still scores from White: the same counts pick the other move', async () => {
    // As White after 3…Nf6: Ng5 scores 0.4 for White (0.6 for Black), d3 0.5 for both.
    const fx = fixtures(TRUNK);
    fx.add([], P(1000, [M('g8f6', 'Nf6', 1000)]));
    fx.add(['g8f6'], P(5000, [M('f3g5', 'Ng5', 3000, 0.4), M('d2d3', 'd3', 1000, 0.5)]));
    const band = await buildBandTree(ITALIAN, BAND, fakeClient(fx.map).client, params({ maxDepth: 1 }));
    expect(node(band, 'g8f6.d2d3').learnerMove).toEqual({ san: 'd3', uci: 'd2d3', games: 1000 });
  });
});

describe('buildBandTree: the engine veto compares from your side (Black)', () => {
  /** Root: 3…Bc5 (most played) and 3…Nf6; evals (White's view) keyed by your first move. */
  async function vetoFirstMove(evals: Record<string, Evaluation>) {
    const fx = fixtures(TRUNK);
    fx.add([], P(10000, [Bm('f8c5', 'Bc5', 5000), Bm('g8f6', 'Nf6', 3000)]));
    fx.add(['f8c5'], P(100, []));
    fx.add(['g8f6'], P(100, []));
    const ev = fakeEvaluator(evalMap(Object.entries(evals).map(([uci, e]): [string[], Evaluation] => [[uci], e])));
    const sink = logSink();
    const band = await buildBandTree(ITALIAN_BLACK, BAND, fakeClient(fx.map).client, vparams(), sink.log, ev.evaluator);
    return { root: band.nodes.root, sink, ev };
  }

  it("a first move that's 100cp worse for Black (+1.20 vs +0.20 in White's view) is vetoed, with a [veto] line", async () => {
    const { root, sink, ev } = await vetoFirstMove({ f8c5: { cp: 120 }, g8f6: { cp: 20 } });

    expect(root.learnerMove).toEqual({ san: 'Nf6', uci: 'g8f6', games: 3000, share: 0.3 });
    expect(root.fen).toBe(fenAt('g8f6'));
    expect(ev.calls).toEqual([[fenAt('f8c5'), fenAt('g8f6')]]);
    expect(sink.vetoes()).toEqual(['[veto] 1800+ 1.e4 e5 2.Nf3 Nc6 3.Bc4: Bc5 → Nf6']);
  });

  it("a candidate 100cp better for White is not a veto for Black: the usual pick stands", async () => {
    const { root, sink } = await vetoFirstMove({ f8c5: { cp: 20 }, g8f6: { cp: 120 } });

    expect(root.learnerMove?.san).toBe('Bc5');
    expect(sink.vetoes()).toEqual([]);
  });

  it('99cp worse for Black keeps the usual pick', async () => {
    const { root } = await vetoFirstMove({ f8c5: { cp: 119 }, g8f6: { cp: 20 } });
    expect(root.learnerMove?.san).toBe('Bc5');
  });

  it('a mate for White after the usual pick is vetoed for a cp move; a mate for Black is never vetoed', async () => {
    expect((await vetoFirstMove({ f8c5: { mate: 3 }, g8f6: { cp: 300 } })).root.learnerMove?.san).toBe('Nf6');
    expect((await vetoFirstMove({ f8c5: { mate: -3 }, g8f6: { cp: -900 } })).root.learnerMove?.san).toBe('Bc5');
  });

  it('a deeper Black move is vetoed from Black\'s side too', async () => {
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

    const band = await buildBandTree(ITALIAN_BLACK, BAND, fakeClient(fx.map).client, vparams({ maxDepth: 1 }), sink.log, ev.evaluator);

    expect(node(band, 'c2c3.d7d6').learnerMove).toEqual({ san: 'd6', uci: 'd7d6', games: 1000 });
    expect(sink.vetoes()).toEqual(['[veto] 1800+ 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3: Nf6 → d6']);
  });
});

describe('buildBandTree: a thin or empty trunk position gives a Black root leaf', () => {
  it.each([
    ['fewer than minGames games', P(299, [Bm('f8c5', 'Bc5', 200)], O_ROOT), 299],
    ['no moves', P(1000, [], O_ROOT), 1000],
  ])('%s: no first move, the trunk position, no further call', async (_, pos, games) => {
    const fx = fixtures(TRUNK);
    fx.add([], pos);
    const fake = fakeClient(fx.map);

    const band = await buildBandTree(ITALIAN_BLACK, BAND, fake.client, params());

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

    const band = await buildBandTree(ITALIAN_BLACK, BAND, fake.client, params());

    expect(band.nodes.root.learnerMove).toEqual({ san: 'Bc5', uci: 'f8c5', games: 1000, share: 1 });
    expect(band.nodes.root.games).toBe(299);
    expect(band.nodes.root.children).toEqual([]);
    expect(fake.keys()).toEqual([k(), k('f8c5')]);
  });
});

describe("buildBandTree: the Black root's opening", () => {
  it("is the one after your first move, falling back to the trunk's", async () => {
    const build = async (after: Opening | null) => {
      const fx = fixtures(TRUNK);
      fx.add([], P(1000, [Bm('f8c5', 'Bc5', 1000)], O_ROOT));
      fx.add(['f8c5'], P(100, [], after));
      return (await buildBandTree(ITALIAN_BLACK, BAND, fakeClient(fx.map).client, params())).nodes.root.opening;
    };

    expect(await build(O_GIUOCO)).toEqual(O_GIUOCO);
    expect(await build(null)).toEqual(O_ROOT);
  });
});

describe('buildOpeningTree: a Black opening', () => {
  it('records side Black and the trunk SAN only; each level picks its own first move', async () => {
    const low = fixtures(TRUNK);
    low.add([], P(2000, [Bm('g8f6', 'Nf6', 1000), Bm('f8c5', 'Bc5', 800, 0.4)]));
    low.add(['g8f6'], P(1000, [M('f3g5', 'Ng5', 600), M('d2d3', 'd3', 400)]));
    low.add(['g8f6', 'f3g5'], P(100, []));
    low.add(['g8f6', 'd2d3'], P(100, []));
    const high = fixtures(TRUNK);
    high.add([], P(2000, [Bm('f8c5', 'Bc5', 1100), Bm('g8f6', 'Nf6', 800)]));
    high.add(['f8c5'], P(1100, [M('c2c3', 'c3', 700), M('d2d3', 'd3', 400)]));
    high.add(['f8c5', 'c2c3'], P(100, []));
    high.add(['f8c5', 'd2d3'], P(100, []));
    const bands: BandConfig[] = [BANDS[0], BANDS[5]];
    const fake = bandAwareClient({ '0': low.map, '1800,2000,2200,2500': high.map }, []);
    const sink = logSink();

    const tree = await buildOpeningTree(ITALIAN_BLACK, bands, fake.client, params(), ['rapid'], sink.log);

    expect(tree.openingId).toBe('italian-black');
    expect(tree.name).toBe('Italian Game');
    expect(tree.learner).toBe('black');
    expect(tree.trunk).toEqual(TRUNK);
    expect(tree.trunkSan).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(tree.bands.map((b) => b.nodes.root.learnerMove?.san)).toEqual(['Nf6', 'Bc5']);
    expect(tree.bands.map((b) => b.nodes.root.children)).toEqual([
      ['f3g5', 'd2d3'],
      ['c2c3', 'd2d3'],
    ]);
    expect(tree.bands.map((b) => b.nodes.root.games)).toEqual([1000, 1100]);
    expect(sink.lines.filter((l) => !l.startsWith('Building'))).toEqual([
      'Under 1000: first move Nf6',
      'Under 1000: 3 nodes, 2 leaves, max depth 1',
      '1800+: first move Bc5',
      '1800+: 3 nodes, 2 leaves, max depth 1',
    ]);
  });
});

// ---------------------------------------------------------------------------
// Mistakes (gamification spec "Deviation drills")
// ---------------------------------------------------------------------------

/** Fake evaluator with `analyseMany`: fen → { ev, best }; an unknown fen throws. Records each call's fens. */
function fakeAnalyser(table: Map<string, { ev: Evaluation; best: string | null }>) {
  const calls: string[][] = [];
  const evaluator: PositionEvaluator = {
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

describe('buildBandTree: mistakes', () => {
  const params = vparams({ maxDepth: 1, maxChildren: 2, minGames: 150 });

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
    const band = await buildBandTree(ITALIAN, BAND, fake.client, params, undefined, an.evaluator);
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
    const one = await buildBandTree(ITALIAN, BAND, fake.client, vparams({ maxDepth: 1, maxChildren: 2, maxMistakes: 1 }), undefined, an.evaluator);
    expect(one.nodes.root.mistakes?.map((m) => m.san)).toEqual(['h6']);
    const strict = await buildBandTree(ITALIAN, BAND, fake.client, vparams({ maxDepth: 1, maxChildren: 2, minGames: 250 }), undefined, an.evaluator);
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
    const band = await buildBandTree(ITALIAN, BAND, fake.client, params, undefined, an.evaluator);
    expect(band.nodes.root.mistakes).toBeUndefined();
    const plain = fakeEvaluator(evalMap([[['f8c5', 'c2c3'], { cp: 0 }], [['g8f6', 'd2d3'], { cp: 0 }]]));
    const none = await buildBandTree(ITALIAN, BAND, fakeClient(mistakesFixture().map).client, params, undefined, plain.evaluator);
    expect(none.nodes.root.mistakes).toBeUndefined();
  });
});
