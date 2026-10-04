/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { AVAILABLE, ITALIAN, LONDON, OPENINGS, QUEENS_GAMBIT, RUY_LOPEZ, SCOTCH, openingById } from './openings';
import type { OpeningConfig } from './openings';

// multi-opening spec §4.1 (`src/openings.ts`) and §5 (`openings.test.ts`).

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** Lichess's king-takes-rook castling encoding — must never be stored (CLAUDE.md gotcha). */
const ROOK_CASTLING = ['e1h1', 'e1a1', 'e8h8', 'e8a8'];

/** The spec §1 table: id, export, name, standard-UCI trunk and its SAN. */
const EXPECTED = [
  { id: 'italian', cfg: () => ITALIAN, name: 'Italian Game', trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'], san: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { id: 'ruy-lopez', cfg: () => RUY_LOPEZ, name: 'Ruy Lopez', trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'], san: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { id: 'scotch', cfg: () => SCOTCH, name: 'Scotch Game', trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4'], san: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { id: 'london', cfg: () => LONDON, name: 'London System', trunk: ['d2d4', 'd7d5', 'c1f4'], san: ['d4', 'd5', 'Bf4'] },
  { id: 'queens-gambit', cfg: () => QUEENS_GAMBIT, name: "Queen's Gambit", trunk: ['d2d4', 'd7d5', 'c2c4'], san: ['d4', 'd5', 'c4'] },
] as const;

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
// The 5 configs
// ---------------------------------------------------------------------------

describe('OPENINGS', () => {
  it('is exactly [ITALIAN, RUY_LOPEZ, SCOTCH, LONDON, QUEENS_GAMBIT], in that order (same objects)', () => {
    expect(OPENINGS).toHaveLength(5);
    expect(OPENINGS[0]).toBe(ITALIAN);
    expect(OPENINGS[1]).toBe(RUY_LOPEZ);
    expect(OPENINGS[2]).toBe(SCOTCH);
    expect(OPENINGS[3]).toBe(LONDON);
    expect(OPENINGS[4]).toBe(QUEENS_GAMBIT);
    expect(OPENINGS.map((o) => o.id)).toEqual(['italian', 'ruy-lopez', 'scotch', 'london', 'queens-gambit']);
  });

  it.each(EXPECTED)('$id: exact id, name, learner and trunk, plus a blurb — and no other fields', ({ id, cfg, name, trunk }) => {
    const c = cfg();
    expect(c).toEqual({ id, name, learner: 'white', trunk: [...trunk], blurb: expect.any(String) });
    expect(Object.keys(c).sort()).toEqual(['blurb', 'id', 'learner', 'name', 'trunk']);
  });

  it('ids are unique', () => {
    const ids = OPENINGS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('names are unique', () => {
    const names = OPENINGS.map((o) => o.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('trunks are pairwise distinct', () => {
    const trunks = OPENINGS.map((o) => o.trunk.join(' '));
    expect(new Set(trunks).size).toBe(trunks.length);
  });

  it('every learner is white', () => {
    for (const o of OPENINGS) expect(o.learner, o.id).toBe('white');
  });
});

// ---------------------------------------------------------------------------
// Trunk validation: odd length, legal, ends on White's move
// ---------------------------------------------------------------------------

describe.each(EXPECTED)('$id trunk', ({ id, cfg, san }) => {
  it('has odd length (ends on White, so the root has Black to move)', () => {
    const c = cfg();
    expect(c.trunk.length, id).toBeGreaterThan(0);
    expect(c.trunk.length % 2, `${id} trunk length ${c.trunk.length}`).toBe(1);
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
    expect(r.chess.turn(), `${id}: root side to move`).toBe('b');
    expect(r.chess.isGameOver()).toBe(false);
  });

  it(`replays to the spec's SAN`, () => {
    expect(replay(cfg().trunk, id).san).toEqual([...san]);
  });
});

describe('trunk validation holds for every OPENINGS entry (not just the 5 named exports)', () => {
  it('odd length and legal', () => {
    for (const o of OPENINGS) {
      expect(o.trunk.length % 2, o.id).toBe(1);
      expect(() => replay(o.trunk, o.id)).not.toThrow();
      expect(replay(o.trunk, o.id).chess.turn(), o.id).toBe('b');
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
