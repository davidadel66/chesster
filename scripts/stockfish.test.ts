import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import { evaluateAll, startEngine } from './stockfish';
import type { Engine } from './stockfish';
import { positionKey } from '../src/tree/annotations';
import type { Evaluation } from '../src/tree/types';

// REAL Stockfish 19 (npm stockfish@19.0.0), no mocks — spec §4.2, §5.1.
// depth 10 / workers 2 unless a case says otherwise.

const SLOW = { timeout: 60_000 };
const HOOK_TIMEOUT = 60_000;
const DEPTH = 10;

// ---------------------------------------------------------------------------
// Positions (built with chess.js; mating moves asserted to exist)
// ---------------------------------------------------------------------------

function fenAfterSan(sans: string[]): string {
  const chess = new Chess();
  for (const s of sans) chess.move(s);
  return chess.fen();
}

/** 1.e4, Black to move. */
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
/** The 4.Nxe5 trap: Black to move and better (−71 at depth 20, but +47 at depth 10). */
const NXE5_TRAP = 'r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4';
/** 1.e4 e5 2.Nf3 Nc6 3.Bc4 (the tree root), Black to move. */
const ROOT = fenAfterSan(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
/** 3…Bc5, White to move. */
const GIUOCO = fenAfterSan(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
/** Scholar's mate setup: White to move, 4.Qxf7#. */
const SCHOLAR_PRE_MATE = fenAfterSan(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']);
/** Fool's mate setup: Black to move, 2…Qh4#. */
const FOOL_PRE_MATE = fenAfterSan(['f3', 'e5', 'g4']);
/** Fool's mate delivered: White is checkmated (game over). */
const FOOL_MATED = fenAfterSan(['f3', 'e5', 'g4', 'Qh4#']);
/** Black to move, stalemated (game over, not mate): Kh8 vs Qf7 + Kg6. */
const STALEMATE = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Asserts `ev` is exactly `{ cp: <integer> }` and returns the cp. */
function cpOf(ev: Evaluation): number {
  expect(Object.keys(ev)).toEqual(['cp']);
  const cp = (ev as { cp: number }).cp;
  expect(Number.isInteger(cp), `cp ${cp} is an integer`).toBe(true);
  return cp;
}

/** Live child process ids of this test process (pgrep exits 1 when there are none). */
function childPids(): number[] {
  try {
    return execFileSync('pgrep', ['-P', String(process.pid)], { encoding: 'utf8' })
      .split('\n')
      .filter((s) => s.trim() !== '')
      .map(Number);
  } catch {
    return [];
  }
}

/** Child pids that were not alive in `before`. */
function newChildren(before: Set<number>): number[] {
  return childPids().filter((p) => !before.has(p));
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Rejects if `p` doesn't settle within `ms` (so a hang fails fast with a clear message). */
function within<T>(ms: number, p: Promise<T>, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not settle within ${ms}ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

// ---------------------------------------------------------------------------
// Fixture sanity (chess.js, no engine)
// ---------------------------------------------------------------------------

describe('stockfish test fixtures', () => {
  it('Scholar setup: White to move and 4.Qxf7# is legal', () => {
    const chess = new Chess(SCHOLAR_PRE_MATE);
    expect(chess.turn()).toBe('w');
    expect(chess.moves()).toContain('Qxf7#');
  });

  it("Fool's setup: Black to move and 2…Qh4# is legal", () => {
    const chess = new Chess(FOOL_PRE_MATE);
    expect(chess.turn()).toBe('b');
    expect(chess.moves()).toContain('Qh4#');
  });

  it("Fool's mate delivered is checkmate; the stalemate fixture is stalemate", () => {
    expect(new Chess(FOOL_MATED).isCheckmate()).toBe(true);
    const stale = new Chess(STALEMATE);
    expect(stale.isStalemate()).toBe(true);
    expect(stale.isCheckmate()).toBe(false);
  });

  it('the trap and 1.e4 FENs are Black to move', () => {
    expect(new Chess(NXE5_TRAP).turn()).toBe('b');
    expect(new Chess(AFTER_E4).turn()).toBe('b');
  });
});

// ---------------------------------------------------------------------------
// Single engine
// ---------------------------------------------------------------------------

describe('startEngine / evaluate (real Stockfish 19)', SLOW, () => {
  let engine: Engine;

  beforeAll(async () => {
    engine = await startEngine({ depth: DEPTH });
  }, HOOK_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  }, HOOK_TIMEOUT);

  it('exposes the pid of a live child process', () => {
    expect(Number.isInteger(engine.pid)).toBe(true);
    expect(engine.pid).toBeGreaterThan(0);
    expect(isAlive(engine.pid)).toBe(true);
    expect(childPids()).toContain(engine.pid);
  });

  it('start position (White to move) at depth 10: cp in (0, 100)', async () => {
    const cp = cpOf(await engine.evaluate(DEFAULT_POSITION));
    expect(cp).toBeGreaterThan(0);
    expect(cp).toBeLessThan(100);
  });

  it("after 1.e4 (Black to move) at depth 10: cp > 0 in White's view", async () => {
    const cp = cpOf(await engine.evaluate(AFTER_E4));
    expect(cp).toBeGreaterThan(0);
  });

  it('White to move with Qxf7# available → exactly { mate: 1 }', async () => {
    expect(await engine.evaluate(SCHOLAR_PRE_MATE)).toStrictEqual({ mate: 1 });
  });

  it("Fool's mate, Black to move with Qh4# available → exactly { mate: -1 } (White's view)", async () => {
    expect(await engine.evaluate(FOOL_PRE_MATE)).toStrictEqual({ mate: -1 });
  });

  it('concurrent calls on one engine are serialized and each gets its own result', async () => {
    const [start, mate, fool] = await Promise.all([
      engine.evaluate(DEFAULT_POSITION),
      engine.evaluate(SCHOLAR_PRE_MATE),
      engine.evaluate(FOOL_PRE_MATE),
    ]);
    const cp = cpOf(start);
    expect(cp).toBeGreaterThan(0);
    expect(cp).toBeLessThan(100);
    expect(mate).toStrictEqual({ mate: 1 });
    expect(fool).toStrictEqual({ mate: -1 });
  });

  it('is deterministic: the same FEN twice gives the same evaluation', async () => {
    const a = await engine.evaluate(ROOT);
    const b = await engine.evaluate(ROOT);
    expect(b).toStrictEqual(a);
  });
});

// Each game-over case gets its own engine, so these tests don't assume an engine stays usable after a rejection.
describe('evaluate on game-over positions (real Stockfish 19)', SLOW, () => {
  it('a checkmated (game-over) position rejects with an Error', async () => {
    const engine = await startEngine({ depth: DEPTH });
    try {
      await expect(engine.evaluate(FOOL_MATED)).rejects.toBeInstanceOf(Error);
    } finally {
      await engine.close();
    }
  });

  it('a stalemated (game-over, bestmove (none)) position rejects with an Error', async () => {
    const engine = await startEngine({ depth: DEPTH });
    try {
      await expect(engine.evaluate(STALEMATE)).rejects.toBeInstanceOf(Error);
    } finally {
      await engine.close();
    }
  });
});

describe('evaluate at depth 20 (real Stockfish 19)', SLOW, () => {
  it('the 4.Nxe5 trap (Black to move) gives cp < 0 at depth 20', async () => {
    const engine = await startEngine({ depth: 20 });
    try {
      const cp = cpOf(await engine.evaluate(NXE5_TRAP));
      expect(cp).toBeLessThan(0);
    } finally {
      await engine.close();
    }
  });
});

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

describe('Engine lifecycle (real Stockfish 19)', SLOW, () => {
  it('after close() the child process has exited (process.kill(pid, 0) throws)', async () => {
    const engine = await startEngine({ depth: DEPTH });
    const pid = engine.pid;
    expect(isAlive(pid)).toBe(true);
    await within(10_000, engine.close(), 'close()');
    expect(() => process.kill(pid, 0)).toThrow();
    expect(childPids()).not.toContain(pid);
  });

  it('close() is idempotent: a second call resolves', async () => {
    const engine = await startEngine({ depth: DEPTH });
    await within(10_000, engine.close(), 'first close()');
    await expect(within(10_000, engine.close(), 'second close()')).resolves.toBeUndefined();
  });

  it('an unexpected exit rejects the pending and future calls with an Error; close() still resolves', async () => {
    const engine = await startEngine({ depth: 30 });
    const pid = engine.pid;
    const pending = engine.evaluate(DEFAULT_POSITION); // depth 30 single-threaded: still in flight
    pending.catch(() => {});
    process.kill(pid, 'SIGKILL');
    await expect(within(10_000, pending, 'pending evaluate()')).rejects.toBeInstanceOf(Error);
    await expect(within(10_000, engine.evaluate(AFTER_E4), 'future evaluate()')).rejects.toBeInstanceOf(Error);
    await within(10_000, engine.close(), 'close() after the process died');
    expect(isAlive(pid)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// evaluateAll (pool)
// ---------------------------------------------------------------------------

describe('evaluateAll (real Stockfish 19)', SLOW, () => {
  const SIX = [DEFAULT_POSITION, AFTER_E4, ROOT, GIUOCO, NXE5_TRAP, SCHOLAR_PRE_MATE];

  it('fixture: the 6 FENs have 6 distinct position keys', () => {
    expect(new Set(SIX.map(positionKey)).size).toBe(6);
  });

  it('6 FENs with 2 workers: Map of 6 keyed by positionKey, equal to sequential evaluate; onResult done 1..6 of 6', async () => {
    // Sequential reference with a single engine.
    const ref = await startEngine({ depth: DEPTH });
    const sequential = new Map<string, Evaluation>();
    try {
      for (const fen of SIX) sequential.set(positionKey(fen), await ref.evaluate(fen));
    } finally {
      await ref.close();
    }

    const before = new Set(childPids());
    let maxLiveEngines = 0;
    const calls: { fen: string; ev: Evaluation; done: number; total: number }[] = [];
    const result = await evaluateAll(SIX, {
      depth: DEPTH,
      workers: 2,
      onResult: (fen, ev, done, total) => {
        calls.push({ fen, ev, done, total });
        maxLiveEngines = Math.max(maxLiveEngines, newChildren(before).length);
      },
    });

    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(6);
    expect([...result.keys()].sort()).toEqual(SIX.map(positionKey).sort());
    for (const fen of SIX) {
      expect(result.get(positionKey(fen)), fen).toStrictEqual(sequential.get(positionKey(fen)));
    }

    expect(calls).toHaveLength(6);
    expect(calls.map((c) => c.done)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const c of calls) expect(c.total).toBe(6);
    expect(calls.map((c) => c.fen).sort()).toEqual([...SIX].sort());
    for (const c of calls) expect(c.ev, c.fen).toStrictEqual(result.get(positionKey(c.fen)));

    // Pool size is min(workers, fens.length) = 2, and every engine is closed on success.
    expect(maxLiveEngines).toBeGreaterThanOrEqual(1);
    expect(maxLiveEngines).toBeLessThanOrEqual(2);
    expect(newChildren(before)).toEqual([]);
  });

  it('starts min(workers, fens.length) engines: 1 FEN with 4 workers runs a single engine', async () => {
    const before = new Set(childPids());
    let liveAtResult = -1;
    const result = await evaluateAll([AFTER_E4], {
      depth: DEPTH,
      workers: 4,
      onResult: () => {
        liveAtResult = newChildren(before).length;
      },
    });
    expect(result.size).toBe(1);
    expect(cpOf(result.get(positionKey(AFTER_E4)) as Evaluation)).toBeGreaterThan(0);
    expect(liveAtResult).toBe(1);
    expect(newChildren(before)).toEqual([]);
  });

  it('evaluateAll([]) resolves to an empty Map without calling onResult', async () => {
    const calls: unknown[] = [];
    const result = await evaluateAll([], { depth: DEPTH, workers: 2, onResult: (...args) => calls.push(args) });
    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(0);
    expect(calls).toEqual([]);
  });

  it('fail-fast: a game-over FEN rejects with an Error, no further FENs are handed out, and all engines are closed', async () => {
    const before = new Set(childPids());
    const done: string[] = [];
    // 1 worker: the first FEN fails, so none of the rest may be evaluated.
    await expect(
      evaluateAll([FOOL_MATED, DEFAULT_POSITION, AFTER_E4, ROOT], {
        depth: DEPTH,
        workers: 1,
        onResult: (fen) => done.push(fen),
      }),
    ).rejects.toBeInstanceOf(Error);
    expect(done).toEqual([]);
    expect(newChildren(before)).toEqual([]);
  });

  it('fail-fast with 2 workers: rejects with an Error and leaves no engine running', async () => {
    const before = new Set(childPids());
    await expect(
      evaluateAll([DEFAULT_POSITION, FOOL_MATED, AFTER_E4, ROOT, GIUOCO], { depth: DEPTH, workers: 2 }),
    ).rejects.toBeInstanceOf(Error);
    expect(newChildren(before)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Timeouts (review fix): a wedged engine must not hang build-evals
// ---------------------------------------------------------------------------

describe('startEngine timeout (silent fixture engine)', SLOW, () => {
  it("an engine that never answers: startEngine rejects with 'timed out' and no child process remains", async () => {
    const before = new Set(childPids());
    const enginePath = decodeURIComponent(new URL('./__fixtures__/silent-engine.mjs', import.meta.url).pathname);
    await expect(within(10_000, startEngine({ depth: DEPTH, enginePath, timeoutMs: 500 }), 'startEngine')).rejects.toThrow(
      /timed out/,
    );
    expect(newChildren(before)).toEqual([]);
  });
});

// auto-level 04: Stockfish's wasm build now and then never finishes a search on a long run (a fresh process
// finishes the same position in seconds), so the pool retries a timed-out position on a fresh engine.
describe('evaluateAll: a search that hangs (flaky fixture engine)', SLOW, () => {
  const enginePath = decodeURIComponent(new URL('./__fixtures__/flaky-engine.mjs', import.meta.url).pathname);
  const withMarker = async <T>(marker: string | undefined, run: () => Promise<T>): Promise<T> => {
    const saved = process.env.FLAKY_ENGINE_MARKER;
    if (marker === undefined) delete process.env.FLAKY_ENGINE_MARKER;
    else process.env.FLAKY_ENGINE_MARKER = marker;
    try {
      return await run();
    } finally {
      if (saved === undefined) delete process.env.FLAKY_ENGINE_MARKER;
      else process.env.FLAKY_ENGINE_MARKER = saved;
    }
  };
  const tmpMarker = () => `${execFileSync('mktemp', ['-u']).toString().trim()}.flaky`;

  it('retries a timed-out position on a fresh engine, and no child process remains', async () => {
    const before = new Set(childPids());
    const result = await withMarker(tmpMarker(), () =>
      within(10_000, evaluateAll([DEFAULT_POSITION], { depth: DEPTH, workers: 1, enginePath, timeoutMs: 500 }), 'evaluateAll'),
    );
    expect(result).toEqual(new Map([[positionKey(DEFAULT_POSITION), { cp: 12 }]]));
    expect(newChildren(before)).toEqual([]);
  });

  it('gives up after its retries: a search that always hangs rejects with "timed out"', async () => {
    const before = new Set(childPids());
    await expect(
      withMarker(undefined, () =>
        within(10_000, evaluateAll([DEFAULT_POSITION], { depth: DEPTH, workers: 1, enginePath, timeoutMs: 300, retries: 2 }), 'evaluateAll'),
      ),
    ).rejects.toThrow(/timed out/);
    expect(newChildren(before)).toEqual([]);
  });
});
