import { Chess } from 'chess.js';
import type { Page } from '@playwright/test';
import { ANALYSIS_NODES } from '../../src/analysis/queue';
import { finishedEval } from '../../src/game/finished';
import { playUci } from '../../src/tree/format';
import type { Evaluation } from '../../src/tree/types';

/**
 * A fake engine worker for the analysis queue (game-analysis spec "Testing Decisions"): a generated UCI
 * responder served by `page.route` at FAKE_ENGINE_URL, which the app loads through `?engine=`. For `go nodes N`
 * at the expected node limit it answers each fixture position from a table built here with chess.js (a material
 * count, and the first legal move as the best); any other `go` gets `bestmove (none)`, which fails the game.
 * Real Stockfish never loads in e2e: `installFakeSupabase` answers its script with a 404.
 */
export const FAKE_ENGINE_URL = '/e2e-fake-engine.js';

const VALUES: Record<string, number> = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 };

/** The fake's answer for a position that isn't over: White's view cp, and its best move. */
function answer(chess: Chess): { cp: number; best: string } {
  let cp = 0;
  for (const row of chess.board()) for (const sq of row) if (sq) cp += (sq.color === 'w' ? 1 : -1) * VALUES[sq.type];
  const best = chess
    .moves({ verbose: true })
    .map((m) => m.from + m.to + (m.promotion ?? ''))
    .sort()[0];
  return { cp: cp + 10, best };
}

/** The evals the fake gives along a game (White's view), as the app should store them: a finished position by chess.js. */
export function fakeEvals(moves: string[]): Evaluation[] {
  const chess = new Chess();
  const out: Evaluation[] = [];
  for (let ply = 0; ; ply++) {
    out.push(finishedEval(chess.fen()) ?? { cp: answer(chess).cp });
    if (ply === moves.length) return out;
    playUci(chess, moves[ply]);
  }
}

/** What the fake workers did: how many loaded, and each `go` they started and answered, in order. */
export interface FakeEngineLog {
  loads: number;
  events: { worker: string; ev: 'go' | 'answer'; at: number }[];
}

const LOG_URL = '/e2e-fake-engine-log';

/**
 * The most `go`s under way at once in the log: how many workers searched side by side. By the workers' own clock
 * (the reports can arrive out of order), an answer before a `go` at the same moment.
 */
export function mostAtOnce(log: FakeEngineLog): number {
  let now = 0;
  let most = 0;
  const events = [...log.events].sort((a, b) => a.at - b.at || (a.ev === 'answer' ? -1 : 1));
  for (const e of events) {
    now += e.ev === 'go' ? 1 : -1;
    most = Math.max(most, now);
  }
  return most;
}

/**
 * Routes the fake worker for these games' positions; each answer comes `delayMs` after its `go`. Every `new Worker`
 * loads the script again (no-store), so `loads` counts the pool's workers; with `log`, each worker reports its
 * `go`s and answers to a route, so a test sees them run side by side and stop. `cores` sets
 * `navigator.hardwareConcurrency`, which sizes the pool (`poolSize`).
 */
export async function installFakeEngine(page: Page, games: string[][], opts: { delayMs?: number; log?: boolean; cores?: number } = {}): Promise<FakeEngineLog> {
  const table: Record<string, { cp: number; best: string }> = {};
  for (const moves of games) {
    const chess = new Chess();
    for (let ply = 0; ; ply++) {
      if (!chess.isGameOver()) {
        const { cp, best } = answer(chess);
        table[chess.fen()] = { cp: chess.turn() === 'w' ? cp : -cp, best }; // UCI scores are the side to move's
      }
      if (ply === moves.length) break;
      playUci(chess, moves[ply]);
    }
  }
  const script = `
const TABLE = ${JSON.stringify(table)};
const GO = 'go nodes ${ANALYSIS_NODES}';
const DELAY = ${opts.delayMs ?? 0};
const LOG = ${opts.log ? JSON.stringify(LOG_URL) : 'null'};
const ID = Math.random().toString(36).slice(2);
const log = (ev) => LOG && fetch(LOG, { method: 'POST', body: JSON.stringify({ worker: ID, ev, at: performance.timeOrigin + performance.now() }) });
let fen = null;
onmessage = (e) => {
  const cmd = String(e.data);
  if (cmd === 'uci') postMessage('uciok');
  else if (cmd === 'isready') postMessage('readyok');
  else if (cmd.startsWith('position fen ')) fen = cmd.slice('position fen '.length);
  else if (cmd.startsWith('go ')) {
    const entry = cmd === GO ? TABLE[fen] : undefined;
    log('go');
    setTimeout(() => {
      log('answer');
      if (!entry) return postMessage('bestmove (none)');
      postMessage('info depth 12 score cp ' + entry.cp + ' nodes ' + GO.slice(9) + ' pv ' + entry.best);
      postMessage('bestmove ' + entry.best);
    }, DELAY);
  }
};`;
  const log: FakeEngineLog = { loads: 0, events: [] };
  // By path: a glob would also match the page's own URL, whose `?engine=` names the script.
  await page.route(
    (url) => url.pathname === FAKE_ENGINE_URL,
    (route) => {
      log.loads++;
      return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body: script });
    },
  );
  await page.route(
    (url) => url.pathname === LOG_URL,
    (route) => {
      log.events.push(JSON.parse(route.request().postData() ?? '{}'));
      return route.fulfill({ status: 204 });
    },
  );
  if (opts.cores !== undefined) {
    await page.addInitScript((cores) => {
      Object.defineProperty(Object.getPrototypeOf(navigator), 'hardwareConcurrency', { configurable: true, get: () => cores });
    }, opts.cores);
  }
  return log;
}
