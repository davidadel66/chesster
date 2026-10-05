/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  AVAILABLE,
  CARO_KANN,
  DUTCH,
  FRENCH,
  ITALIAN,
  ITALIAN_BLACK,
  KINGS_PAWN,
  LONDON,
  LONDON_BLACK,
  OPENINGS,
  QUEENS_GAMBIT,
  QUEENS_GAMBIT_BLACK,
  QUEENS_PAWN,
  RUY_LOPEZ,
  RUY_LOPEZ_BLACK,
  SCANDINAVIAN,
  SCOTCH,
  SCOTCH_BLACK,
  SICILIAN,
  openingById,
} from './openings';
import type { OpeningConfig, Side } from './openings';

// multi-opening spec §4.1 (`src/openings.ts`) and §5 (`openings.test.ts`).

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** Lichess's king-takes-rook castling encoding — must never be stored (CLAUDE.md gotcha). */
const ROOK_CASTLING = ['e1h1', 'e1a1', 'e8h8', 'e8a8'];

/**
 * The spec §1 table (White), the black-openings spec's catalogue (Black's own seven) and the black-side spec's
 * catalogue (the old Black five): id, export, name, side, standard-UCI trunk and its SAN.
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
/** The old Black five (removed once the seven are available): each has its White twin's name and trunk. */
const OLD_BLACK = [
  { ...WHITE[0], id: 'italian-black', cfg: () => ITALIAN_BLACK, learner: 'black' },
  { ...WHITE[1], id: 'ruy-lopez-black', cfg: () => RUY_LOPEZ_BLACK, learner: 'black' },
  { ...WHITE[2], id: 'scotch-black', cfg: () => SCOTCH_BLACK, learner: 'black' },
  { ...WHITE[3], id: 'london-black', cfg: () => LONDON_BLACK, learner: 'black' },
  { ...WHITE[4], id: 'queens-gambit-black', cfg: () => QUEENS_GAMBIT_BLACK, learner: 'black' },
] as const;
const EXPECTED = [...WHITE, ...BLACK, ...OLD_BLACK];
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
// The 17 configs: the White five, then Black's own seven, then the old Black five
// ---------------------------------------------------------------------------

describe('OPENINGS', () => {
  it("is the White five, then Black's own seven, then the old Black five, in that order (same objects)", () => {
    expect(OPENINGS).toHaveLength(17);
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
      'italian-black',
      'ruy-lopez-black',
      'scotch-black',
      'london-black',
      'queens-gambit-black',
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

  it('each old <id>-black opening has the name and trunk of the White opening it mirrors', () => {
    for (const [i, b] of OLD_BLACK.entries()) {
      expect(b.cfg().name, b.id).toBe(WHITE[i].cfg().name);
      expect(b.cfg().trunk, b.id).toEqual(WHITE[i].cfg().trunk);
      expect(b.id).toBe(`${WHITE[i].id}-black`);
    }
  });

  it("Black's own seven: the trunk is White's first move and your answer to it, so White is to move at the root", () => {
    for (const b of BLACK) {
      const { colors, chess } = replay(b.cfg().trunk, b.id);
      expect(colors, b.id).toEqual(['w', 'b']);
      expect(chess.turn(), b.id).toBe('w');
    }
  });

  it('the first five learners are white, the other twelve black', () => {
    expect(OPENINGS.map((o) => o.learner)).toEqual([...Array(5).fill('white'), ...Array(12).fill('black')]);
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
