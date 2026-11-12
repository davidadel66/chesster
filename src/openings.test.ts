/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  AVAILABLE,
  BANDS,
  CARO_KANN,
  DEFAULT_BAND,
  DUTCH,
  FRENCH,
  ITALIAN,
  LEGACY_BANDS,
  isLegacyBand,
  mapLegacy,
  resolveBand,
  KINGS_PAWN,
  LONDON,
  OPENINGS,
  QUEENS_GAMBIT,
  QUEENS_PAWN,
  RUY_LOPEZ,
  SCANDINAVIAN,
  SCOTCH,
  SICILIAN,
  bandConfig,
  openingById,
} from './openings';
import type { OpeningConfig, Side } from './openings';

// multi-opening spec §4.1 (`src/openings.ts`) and §5 (`openings.test.ts`).

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** Lichess's king-takes-rook castling encoding — must never be stored (CLAUDE.md gotcha). */
const ROOK_CASTLING = ['e1h1', 'e1a1', 'e8h8', 'e8a8'];

/**
 * The spec §1 table (White) and the black-openings spec's catalogue (Black's own seven): id, export, name, side,
 * standard-UCI trunk and its SAN.
 */
const WHITE = [
  { id: 'italian', cfg: () => ITALIAN, name: 'Italian Game', learner: 'white', trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'], san: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { id: 'ruy-lopez', cfg: () => RUY_LOPEZ, name: 'Ruy Lopez', learner: 'white', trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'], san: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { id: 'scotch', cfg: () => SCOTCH, name: 'Scotch Game', learner: 'white', trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4'], san: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { id: 'london', cfg: () => LONDON, name: 'London System', learner: 'white', trunk: ['d2d4', 'd7d5', 'c1f4'], san: ['d4', 'd5', 'Bf4'] },
  { id: 'queens-gambit', cfg: () => QUEENS_GAMBIT, name: "Queen's Gambit", learner: 'white', trunk: ['d2d4', 'd7d5', 'c2c4'], san: ['d4', 'd5', 'c4'] },
] as const;
/** Black's own openings (ADR 0002): your answer to 1.e4 or 1.d4, so White is to move at the root; 2% rarity cutoff. */
const BLACK_PARAMS = { minPathShare: 0.02 } as const;
const BLACK = [
  { id: 'kings-pawn', cfg: () => KINGS_PAWN, name: "King's Pawn Game", learner: 'black', trunk: ['e2e4', 'e7e5'], san: ['e4', 'e5'], params: BLACK_PARAMS },
  { id: 'sicilian', cfg: () => SICILIAN, name: 'Sicilian Defense', learner: 'black', trunk: ['e2e4', 'c7c5'], san: ['e4', 'c5'], params: BLACK_PARAMS },
  { id: 'french', cfg: () => FRENCH, name: 'French Defense', learner: 'black', trunk: ['e2e4', 'e7e6'], san: ['e4', 'e6'], params: BLACK_PARAMS },
  { id: 'caro-kann', cfg: () => CARO_KANN, name: 'Caro-Kann Defense', learner: 'black', trunk: ['e2e4', 'c7c6'], san: ['e4', 'c6'], params: BLACK_PARAMS },
  { id: 'scandinavian', cfg: () => SCANDINAVIAN, name: 'Scandinavian Defense', learner: 'black', trunk: ['e2e4', 'd7d5'], san: ['e4', 'd5'], params: BLACK_PARAMS },
  { id: 'queens-pawn', cfg: () => QUEENS_PAWN, name: "Queen's Pawn Game", learner: 'black', trunk: ['d2d4', 'd7d5'], san: ['d4', 'd5'], params: BLACK_PARAMS },
  { id: 'dutch', cfg: () => DUTCH, name: 'Dutch Defense', learner: 'black', trunk: ['d2d4', 'f7f5'], san: ['d4', 'f5'], params: BLACK_PARAMS },
] as const;
const EXPECTED = [...WHITE, ...BLACK];
const SIDES: Side[] = ['white', 'black'];
/** A row's tree-parameter override, if its config has one. */
const paramsOf = (row: (typeof EXPECTED)[number]): object | undefined => ('params' in row ? row.params : undefined);

/** Replays a standard-UCI trunk with chess.js (throws with context on an illegal move). */
function replay(trunk: readonly string[], ctx: string): { chess: Chess; san: string[]; colors: string[] } {
  const chess = new Chess();
  const san: string[] = [];
  const colors: string[] = [];
  trunk.forEach((uci, i) => {
    try {
      const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      san.push(mv.san);
      colors.push(mv.color);
    } catch {
      throw new Error(`${ctx}: trunk[${i}] ${uci} is illegal at ${chess.fen()}`);
    }
  });
  return { chess, san, colors };
}

const dataFile = (id: string, kind: 'tree' | 'evals' | 'notes'): URL => new URL(`./data/${id}.${kind}.json`, import.meta.url);

// ---------------------------------------------------------------------------
// The 12 configs: the White five, then Black's own seven
// ---------------------------------------------------------------------------

describe('OPENINGS', () => {
  it("is the White five, then Black's own seven, in that order (same objects)", () => {
    expect(OPENINGS).toHaveLength(12);
    EXPECTED.forEach(({ cfg }, i) => expect(OPENINGS[i]).toBe(cfg()));
    expect(OPENINGS.map((o) => o.id)).toEqual([
      'italian',
      'ruy-lopez',
      'scotch',
      'london',
      'queens-gambit',
      'kings-pawn',
      'sicilian',
      'french',
      'caro-kann',
      'scandinavian',
      'queens-pawn',
      'dutch',
    ]);
  });

  it.each(EXPECTED)('$id: exact id, name, learner, trunk and params override, plus a blurb — and no other fields', (row) => {
    const { id, cfg, name, learner, trunk } = row;
    const params = paramsOf(row);
    const c = cfg();
    expect(c).toEqual({ id, name, learner, trunk: [...trunk], blurb: expect.any(String), ...(params ? { params } : {}) });
    expect(Object.keys(c).sort()).toEqual(['blurb', 'id', 'learner', 'name', ...(params ? ['params'] : []), 'trunk']);
  });

  it('ids are unique', () => {
    const ids = OPENINGS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(SIDES)('names are unique among the %s openings', (side) => {
    const names = OPENINGS.filter((o) => o.learner === side).map((o) => o.name);
    expect(names.length).toBe(EXPECTED.filter((e) => e.learner === side).length);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(SIDES)('trunks are pairwise distinct among the %s openings', (side) => {
    const trunks = OPENINGS.filter((o) => o.learner === side).map((o) => o.trunk.join(' '));
    expect(new Set(trunks).size).toBe(trunks.length);
  });

  it("Black's own seven: the trunk is White's first move and your answer to it, so White is to move at the root", () => {
    for (const b of BLACK) {
      const { colors, chess } = replay(b.cfg().trunk, b.id);
      expect(colors, b.id).toEqual(['w', 'b']);
      expect(chess.turn(), b.id).toBe('w');
    }
  });

  it('the first five learners are white, the other seven black', () => {
    expect(OPENINGS.map((o) => o.learner)).toEqual([...Array(5).fill('white'), ...Array(7).fill('black')]);
  });
});

// ---------------------------------------------------------------------------
// Trunk validation: legal, and it branches (the position after it is not game over)
// ---------------------------------------------------------------------------

describe.each(EXPECTED)('$id trunk', ({ id, cfg, san }) => {
  it('is non-empty', () => {
    expect(cfg().trunk.length, id).toBeGreaterThan(0);
  });

  it('is well-formed standard UCI, never king-takes-rook castling', () => {
    for (const u of cfg().trunk) {
      expect(u, id).toMatch(UCI_RE);
      expect(ROOK_CASTLING, id).not.toContain(u);
    }
  });

  it('is legal when replayed with chess.js from the initial position, alternating White/Black', () => {
    const r = replay(cfg().trunk, id);
    expect(r.colors).toEqual(cfg().trunk.map((_, i) => (i % 2 === 0 ? 'w' : 'b')));
  });

  it('branches: the position after it is not game over and has more than one legal move', () => {
    const r = replay(cfg().trunk, id);
    expect(r.chess.isGameOver(), id).toBe(false);
    expect(r.chess.moves().length, id).toBeGreaterThan(1);
  });

  it(`replays to the spec's SAN`, () => {
    expect(replay(cfg().trunk, id).san).toEqual([...san]);
  });
});

describe('trunk validation holds for every OPENINGS entry (not just the named exports)', () => {
  it('legal, and it branches', () => {
    for (const o of OPENINGS) {
      expect(() => replay(o.trunk, o.id)).not.toThrow();
      const { chess } = replay(o.trunk, o.id);
      expect(chess.isGameOver(), o.id).toBe(false);
      expect(chess.moves().length, o.id).toBeGreaterThan(1);
    }
  });
});

// ---------------------------------------------------------------------------
// Blurbs
// ---------------------------------------------------------------------------

describe.each(EXPECTED)('$id blurb', ({ cfg }) => {
  const blurb = (): string => (cfg() as OpeningConfig).blurb;

  it('is a non-empty, trimmed string', () => {
    expect(typeof blurb()).toBe('string');
    expect(blurb().length).toBeGreaterThan(0);
    expect(blurb().trim()).toBe(blurb());
  });

  it('is at most 120 characters', () => {
    expect(blurb().length, JSON.stringify(blurb())).toBeLessThanOrEqual(120);
  });

  it("is one plain sentence: no newline, ends with '.' or '!', no internal sentence split", () => {
    expect(blurb()).not.toMatch(/[\r\n]/);
    expect(blurb()).toMatch(/[.!]$/);
    expect(blurb()).not.toMatch(/[.!?] [A-Z]/);
  });
});

describe('blurbs across openings', () => {
  it('are unique', () => {
    const blurbs = OPENINGS.map((o) => o.blurb);
    expect(new Set(blurbs).size).toBe(blurbs.length);
  });
});

// ---------------------------------------------------------------------------
// openingById
// ---------------------------------------------------------------------------

describe('openingById', () => {
  it.each(EXPECTED)('openingById($id) is that OPENINGS entry', ({ id, cfg }) => {
    expect(openingById(id)).toBe(cfg());
  });

  it.each(['', 'nope', 'learn/italian', '#/italian', 'italian ', 'ruy_lopez', 'queens gambit', 'constructor', 'toString', '__proto__'])(
    'openingById(%j) is undefined',
    (id) => {
      expect(openingById(id)).toBeUndefined();
    },
  );

  it.each(['italian-black', 'ruy-lopez-black', 'scotch-black', 'london-black', 'queens-gambit-black'])(
    'the removed old Black opening %s is unknown (ADR 0002)',
    (id) => {
      expect(openingById(id)).toBeUndefined();
    },
  );
});

// ---------------------------------------------------------------------------
// AVAILABLE
// ---------------------------------------------------------------------------

describe('AVAILABLE', () => {
  it('is a subset of the OPENINGS ids, without duplicates', () => {
    const ids = new Set<string>(OPENINGS.map((o) => o.id));
    for (const id of AVAILABLE) expect(ids.has(id), `${id} is an OPENINGS id`).toBe(true);
    expect(new Set(AVAILABLE).size).toBe(AVAILABLE.length);
  });

  it('includes italian', () => {
    expect(AVAILABLE).toContain('italian');
  });

  it('is exactly the ids whose tree, evals AND notes files all exist in src/data (O1: just italian)', () => {
    const complete = OPENINGS.map((o) => o.id).filter((id) =>
      (['tree', 'evals', 'notes'] as const).every((kind) => existsSync(dataFile(id, kind))),
    );
    expect([...AVAILABLE].sort()).toEqual([...complete].sort());
  });
});

// auto-level spec "Phase 2: six levels" (ADR 0007): the six Lichess explorer groups, lowest first.
describe('BANDS: the six levels', () => {
  it('lists the six explorer groups with their ids, labels, ratings, mins and bot ratings', () => {
    expect(BANDS).toEqual([
      { id: 'u1000', label: 'Under 1000', ratings: [0], min: 0, botRating: 1000 },
      { id: '1000-1200', label: '1000–1200', ratings: [1000], min: 1000, botRating: 1100 },
      { id: '1200-1400', label: '1200–1400', ratings: [1200], min: 1200, botRating: 1300 },
      { id: '1400-1600', label: '1400–1600', ratings: [1400], min: 1400, botRating: 1500 },
      { id: '1600-1800', label: '1600–1800', ratings: [1600], min: 1600, botRating: 1700 },
      { id: '1800plus', label: '1800+', ratings: [1800, 2000, 2200, 2500], min: 1800, botRating: 2000 },
    ]);
  });
  it('covers every explorer group once', () => {
    expect(BANDS.flatMap((b) => b.ratings)).toEqual([0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]);
  });
  it('defaults to 1000–1200, and an unknown id reads as the default', () => {
    expect(DEFAULT_BAND).toBe('1000-1200');
    expect(bandConfig('u1400' as never).id).toBe('1000-1200');
  });
});

// auto-level ticket 06 (ADR 0007): the two retired ids read as one new level each.
describe('LEGACY_BANDS and mapLegacy', () => {
  it('knows the two retired ids, with their old ranges and fallbacks', () => {
    expect(LEGACY_BANDS).toEqual({
      u1400: { range: [0, 1400], fallback: '1000-1200' },
      '1400-1800': { range: [1400, 1800], fallback: '1400-1600' },
    });
    expect(isLegacyBand('u1400')).toBe(true);
    expect(isLegacyBand('1400-1800')).toBe(true);
    expect(isLegacyBand('1400-1600')).toBe(false);
    expect(isLegacyBand('constructor')).toBe(false);
  });
  it('maps to your level when it lies in the old range, else to the fallback', () => {
    expect(mapLegacy('u1400', 'u1000')).toBe('u1000');
    expect(mapLegacy('u1400', '1000-1200')).toBe('1000-1200');
    expect(mapLegacy('u1400', '1200-1400')).toBe('1200-1400');
    expect(mapLegacy('u1400', '1400-1600')).toBe('1000-1200');
    expect(mapLegacy('u1400', '1600-1800')).toBe('1000-1200');
    expect(mapLegacy('u1400', '1800plus')).toBe('1000-1200');
    expect(mapLegacy('1400-1800', '1400-1600')).toBe('1400-1600');
    expect(mapLegacy('1400-1800', '1600-1800')).toBe('1600-1800');
    expect(mapLegacy('1400-1800', '1200-1400')).toBe('1400-1600');
    expect(mapLegacy('1400-1800', '1800plus')).toBe('1400-1600');
  });
});

describe('resolveBand', () => {
  it("passes a level through and maps a retired one with your level (an old link's band=)", () => {
    expect(resolveBand('1800plus', '1000-1200')).toBe('1800plus');
    expect(resolveBand('u1400', '1200-1400')).toBe('1200-1400');
    expect(resolveBand('u1400', '1600-1800')).toBe('1000-1200');
    expect(resolveBand('1400-1800', '1600-1800')).toBe('1600-1800');
    expect(resolveBand('1400-1800', '1000-1200')).toBe('1400-1600');
  });
});
