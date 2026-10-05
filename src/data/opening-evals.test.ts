/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import { AVAILABLE, OPENINGS } from '../openings';
import type { OpeningConfig } from '../openings';
import { positionKey, showablePositions } from '../tree/annotations';
import { bandLine } from '../tree/format';
import type { EvalTable, OpeningTree } from '../tree/types';

// Invariants on the REAL committed evals (study-board spec §4.5 "Evals", §4.3 output format), for
// every OPENINGS entry whose `src/data/<id>.tree.json` exists (multi-opening spec §5).

const ENGINE_LABEL = 'Stockfish 19 (npm stockfish@19.0.0, single-threaded NNUE)';
const RESULTS = ['1-0', '0-1', '1/2-1/2'];
/** Root (the band-line end) cp range, the same for every opening (multi-opening spec §5). */
const ROOT_CP_MIN = -120;
const ROOT_CP_MAX = 160;

const dataUrl = (id: string, kind: 'tree' | 'evals'): URL => new URL(`./${id}.${kind}.json`, import.meta.url);
/** OPENINGS entries with a committed tree file. */
const PRESENT: OpeningConfig[] = OPENINGS.filter((o) => existsSync(dataUrl(o.id, 'tree')));

function readJson<T>(url: URL): T {
  return JSON.parse(readFileSync(url, 'utf8')) as T;
}

function rootFen(trunk: string[]): string {
  const chess = new Chess();
  for (const uci of trunk) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess.fen();
}

function isInt(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x);
}

describe('evals files checked', () => {
  it('every AVAILABLE opening has a tree file (so its evals are checked below)', () => {
    const present = new Set<string>(PRESENT.map((o) => o.id));
    for (const id of AVAILABLE) expect(present.has(id), `${id}.tree.json`).toBe(true);
    expect(present.has('italian')).toBe(true);
  });
});

describe.each(PRESENT)('$id.evals.json', (cfg) => {
  const TREE = readJson<OpeningTree>(dataUrl(cfg.id, 'tree'));
  const HAS_EVALS = existsSync(dataUrl(cfg.id, 'evals'));
  let cached: EvalTable | undefined;
  /** Loaded lazily so a missing evals file fails the tests below instead of the whole suite. */
  const EVALS = (): EvalTable => (cached ??= readJson<EvalTable>(dataUrl(cfg.id, 'evals')));

  const SHOWABLE_FENS = showablePositions(TREE);
  /** positionKey of every showable position, in showablePositions order. */
  const SHOWABLE_KEYS = SHOWABLE_FENS.map(positionKey);

  it(`exists next to ${cfg.id}.tree.json`, () => {
    expect(HAS_EVALS, `src/data/${cfg.id}.evals.json`).toBe(true);
  });

  describe('top level', () => {
    it('has exactly { engine, depth, evals }', () => {
      expect(Object.keys(EVALS()).sort()).toEqual(['depth', 'engine', 'evals']);
      expect(typeof EVALS().evals).toBe('object');
      expect(EVALS().evals).not.toBeNull();
      expect(Array.isArray(EVALS().evals)).toBe(false);
    });

    it('depth === 20', () => {
      expect(EVALS().depth).toBe(20);
    });

    it('engine is the build-evals ENGINE_LABEL', () => {
      expect(EVALS().engine).toBe(ENGINE_LABEL);
    });
  });

  describe('coverage', () => {
    it('showablePositions(TREE) is non-empty and its position keys are unique', () => {
      expect(SHOWABLE_KEYS.length).toBeGreaterThan(0);
      expect(new Set(SHOWABLE_KEYS).size).toBe(SHOWABLE_KEYS.length);
    });

    it('every showable position key has an eval', () => {
      const missing = SHOWABLE_KEYS.filter((k) => !Object.hasOwn(EVALS().evals, k));
      expect(missing).toEqual([]);
    });

    it('there are no extra keys', () => {
      const showable = new Set(SHOWABLE_KEYS);
      const extra = Object.keys(EVALS().evals).filter((k) => !showable.has(k));
      expect(extra).toEqual([]);
      expect(Object.keys(EVALS().evals)).toHaveLength(SHOWABLE_KEYS.length);
    });

    it('keys are in showablePositions order', () => {
      expect(Object.keys(EVALS().evals)).toEqual(SHOWABLE_KEYS);
    });
  });

  describe('values', () => {
    it("every value is exactly { cp: integer }, { mate: non-zero integer } or { result: '1-0' | '0-1' | '1/2-1/2' }", () => {
      const bad: string[] = [];
      for (const [key, ev] of Object.entries(EVALS().evals)) {
        const v = ev as unknown;
        const fields = v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v) : null;
        const rec = v as Record<string, unknown>;
        const ok =
          fields !== null &&
          fields.length === 1 &&
          ((fields[0] === 'cp' && isInt(rec.cp)) ||
            (fields[0] === 'mate' && isInt(rec.mate) && rec.mate !== 0) ||
            (fields[0] === 'result' && typeof rec.result === 'string' && RESULTS.includes(rec.result)));
        if (!ok) bad.push(`${key} → ${JSON.stringify(v)}`);
      }
      expect(bad).toEqual([]);
    });

    it('start position: cp in [0, 80]', () => {
      const ev = EVALS().evals[positionKey(DEFAULT_POSITION)];
      expect(ev).toBeDefined();
      expect(Object.keys(ev)).toEqual(['cp']);
      const cp = (ev as { cp: number }).cp;
      expect(cp).toBeGreaterThanOrEqual(0);
      expect(cp).toBeLessThanOrEqual(80);
    });

    it(`each level's root (the band-line end: the ${cfg.id} trunk, plus your first move if any): cp in [${ROOT_CP_MIN}, ${ROOT_CP_MAX}]`, () => {
      for (const band of TREE.bands) {
        const key = positionKey(rootFen(bandLine(TREE, band)));
        expect(key, band.bandId).toBe(positionKey(band.nodes.root.fen));
        const ev = EVALS().evals[key];
        expect(ev, band.bandId).toBeDefined();
        expect(Object.keys(ev), band.bandId).toEqual(['cp']);
        const cp = (ev as { cp: number }).cp;
        expect(cp, band.bandId).toBeGreaterThanOrEqual(ROOT_CP_MIN);
        expect(cp, band.bandId).toBeLessThanOrEqual(ROOT_CP_MAX);
      }
    });

    it('a position has a { result } entry iff chess.js says it is game over', () => {
      const bad: string[] = [];
      for (const fen of SHOWABLE_FENS) {
        const ev = EVALS().evals[positionKey(fen)];
        if (ev === undefined) continue; // coverage is asserted separately
        const gameOver = new Chess(fen).isGameOver();
        if (gameOver !== 'result' in ev) bad.push(`${fen}: isGameOver=${gameOver} → ${JSON.stringify(ev)}`);
      }
      expect(bad).toEqual([]);
    });

    it("checkmate results name the side not to move as winner ('1-0' when Black is to move); other game overs are '1/2-1/2'", () => {
      const bad: string[] = [];
      for (const fen of SHOWABLE_FENS) {
        const chess = new Chess(fen);
        if (!chess.isGameOver()) continue;
        const ev = EVALS().evals[positionKey(fen)];
        const expected = chess.isCheckmate() ? (chess.turn() === 'b' ? '1-0' : '0-1') : '1/2-1/2';
        if (ev === undefined || !('result' in ev) || ev.result !== expected) {
          bad.push(`${fen}: expected ${expected} → ${JSON.stringify(ev)}`);
        }
      }
      expect(bad).toEqual([]);
    });

    it('every { mate } value has |mate| ≤ 10', () => {
      const bad = Object.entries(EVALS().evals)
        .filter(([, ev]) => 'mate' in ev && !(Math.abs(ev.mate) <= 10))
        .map(([k, ev]) => `${k} → ${JSON.stringify(ev)}`);
      expect(bad).toEqual([]);
    });
  });
});
