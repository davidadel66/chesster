import { describe, it, expect } from 'vitest';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import evalsJson from './italian.evals.json';
import treeJson from './italian.tree.json';
import { positionKey, showablePositions } from '../tree/annotations';
import type { EvalTable, OpeningTree } from '../tree/types';

// Invariants on the REAL committed evals (spec §4.5 "Evals", §4.3 output format).

const TREE = treeJson as OpeningTree;
const EVALS = evalsJson as EvalTable;

const ENGINE_LABEL = 'Stockfish 19 (npm stockfish@19.0.0, single-threaded NNUE)';
const TRUNK_SAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];

const SHOWABLE_FENS = showablePositions(TREE);
/** positionKey of every showable position, in showablePositions order. */
const SHOWABLE_KEYS = SHOWABLE_FENS.map(positionKey);
const RESULTS = ['1-0', '0-1', '1/2-1/2'];

function rootFen(): string {
  const chess = new Chess();
  for (const san of TRUNK_SAN) chess.move(san);
  return chess.fen();
}

function isInt(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x);
}

describe('italian.evals.json — top level', () => {
  it('has exactly { engine, depth, evals }', () => {
    expect(Object.keys(EVALS).sort()).toEqual(['depth', 'engine', 'evals']);
    expect(typeof EVALS.evals).toBe('object');
    expect(EVALS.evals).not.toBeNull();
    expect(Array.isArray(EVALS.evals)).toBe(false);
  });

  it('depth === 20', () => {
    expect(EVALS.depth).toBe(20);
  });

  it('engine is the build-evals ENGINE_LABEL', () => {
    expect(EVALS.engine).toBe(ENGINE_LABEL);
  });
});

describe('italian.evals.json — coverage', () => {
  it('showablePositions(TREE) is non-empty and its position keys are unique', () => {
    expect(SHOWABLE_KEYS.length).toBeGreaterThan(0);
    expect(new Set(SHOWABLE_KEYS).size).toBe(SHOWABLE_KEYS.length);
  });

  it('every showable position key has an eval', () => {
    const missing = SHOWABLE_KEYS.filter((k) => !Object.hasOwn(EVALS.evals, k));
    expect(missing).toEqual([]);
  });

  it('there are no extra keys', () => {
    const showable = new Set(SHOWABLE_KEYS);
    const extra = Object.keys(EVALS.evals).filter((k) => !showable.has(k));
    expect(extra).toEqual([]);
    expect(Object.keys(EVALS.evals)).toHaveLength(SHOWABLE_KEYS.length);
  });

  it('keys are in showablePositions order', () => {
    expect(Object.keys(EVALS.evals)).toEqual(SHOWABLE_KEYS);
  });
});

describe('italian.evals.json — values', () => {
  it("every value is exactly { cp: integer }, { mate: non-zero integer } or { result: '1-0' | '0-1' | '1/2-1/2' }", () => {
    const bad: string[] = [];
    for (const [key, ev] of Object.entries(EVALS.evals)) {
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
    const ev = EVALS.evals[positionKey(DEFAULT_POSITION)];
    expect(ev).toBeDefined();
    expect(Object.keys(ev)).toEqual(['cp']);
    const cp = (ev as { cp: number }).cp;
    expect(cp).toBeGreaterThanOrEqual(0);
    expect(cp).toBeLessThanOrEqual(80);
  });

  it('root (after 3.Bc4): cp in [−80, 120]', () => {
    const key = positionKey(rootFen());
    expect(key).toBe(positionKey(TREE.bands[0].nodes.root.fen));
    const ev = EVALS.evals[key];
    expect(ev).toBeDefined();
    expect(Object.keys(ev)).toEqual(['cp']);
    const cp = (ev as { cp: number }).cp;
    expect(cp).toBeGreaterThanOrEqual(-80);
    expect(cp).toBeLessThanOrEqual(120);
  });

  it('a position has a { result } entry iff chess.js says it is game over', () => {
    const bad: string[] = [];
    for (const fen of SHOWABLE_FENS) {
      const ev = EVALS.evals[positionKey(fen)];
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
      const ev = EVALS.evals[positionKey(fen)];
      const expected = chess.isCheckmate() ? (chess.turn() === 'b' ? '1-0' : '0-1') : '1/2-1/2';
      if (ev === undefined || !('result' in ev) || ev.result !== expected) {
        bad.push(`${fen}: expected ${expected} → ${JSON.stringify(ev)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every { mate } value has |mate| ≤ 10', () => {
    const bad = Object.entries(EVALS.evals)
      .filter(([, ev]) => 'mate' in ev && !(Math.abs(ev.mate) <= 10))
      .map(([k, ev]) => `${k} → ${JSON.stringify(ev)}`);
    expect(bad).toEqual([]);
  });
});
