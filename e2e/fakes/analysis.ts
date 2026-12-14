import { Chess } from 'chess.js';
import { analysisRow } from '../../src/analysis/queue';
import type { AnalysisRow } from '../../src/analysis/queue';
import { stageRange } from '../../src/analysis/stages';
import type { StageName } from '../../src/analysis/stages';
import { LICHESS_GAMES } from '../../src/analysis/__fixtures__/lichessGames';
import { finishedEval } from '../../src/game/finished';
import { fensAlong } from '../../src/analysis/derive';
import { sanToUci } from '../../src/games/lichess';
import type { Side } from '../../src/openings';
import type { GameSpeed, GameSummary } from '../../src/progress/progress';
import { playUci } from '../../src/tree/format';
import type { Evaluation } from '../../src/tree/types';
import type { FakeGame } from './account';

/**
 * Seeded games with their analysis rows for the Games page (game-analysis spec "Fixtures"): real moves (two Lichess
 * games, whole or cut short, so the Divider finds a middlegame and an endgame, or not), scripted evals, and each row
 * built in Node by the real derivation (`analysisRow` → `deriveAnalysis`). Tests assert the page against the pure
 * aggregations over these same games, never against numbers written twice.
 */

const DAY = 86_400_000;
export const LONG = sanToUci(LICHESS_GAMES[0].san.split(' ')); // 91 plies: middlegame at 24, endgame at 74
export const SHORT = sanToUci(LICHESS_GAMES[1].san.split(' ')); // middlegame at 14, endgame at 35

export interface FixtureSpec {
  id: string;
  moves: string[];
  side: Side;
  openingId: string;
  site: 'lichess' | 'chesscom';
  speed: GameSpeed;
  result: GameSummary['result'];
  daysAgo: number;
  book: number;
  /** Your eval's drift across each stage after the book, in pawns. */
  drift: [number, number, number];
  /** A 3-pawn blunder on your first move of this stage. */
  blunder?: StageName;
  /** A 0.8-pawn inaccuracy on your first move of this stage (another stage than the blunder's). */
  inaccuracy?: StageName;
  /** Who left the book (default you) and the tree node where it ended (default none). */
  leftFirst?: GameSummary['leftFirst'];
  nodeId?: string;
}

/**
 * Twelve games: ten in the last 3 months (four of them reach an endgame, so its numbers show "–" by default), two
 * more within the year (with them, six endgames). Both sides, both sites, three speeds, wins, draws and losses.
 */
export const FIXTURES: FixtureSpec[] = [
  { id: 'fa', moves: LONG, side: 'white', openingId: 'queens-gambit', site: 'lichess', speed: 'blitz', result: 'win', daysAgo: 3, book: 10, drift: [-0.3, 0.4, 0.2] },
  { id: 'fb', moves: SHORT, side: 'black', openingId: 'kings-pawn', site: 'chesscom', speed: 'rapid', result: 'loss', daysAgo: 6, book: 6, drift: [-0.2, -0.4, 0.1], blunder: 'middlegame', inaccuracy: 'afterBook' },
  { id: 'fc', moves: LONG.slice(0, 60), side: 'white', openingId: 'queens-gambit', site: 'lichess', speed: 'rapid', result: 'loss', daysAgo: 9, book: 8, drift: [-0.5, 0.2, 0], blunder: 'afterBook' },
  { id: 'fd', moves: SHORT.slice(0, 30), side: 'white', openingId: 'italian', site: 'lichess', speed: 'blitz', result: 'draw', daysAgo: 14, book: 8, drift: [-0.6, 0.3, 0] },
  { id: 'fe', moves: LONG, side: 'black', openingId: 'queens-pawn', site: 'chesscom', speed: 'blitz', result: 'loss', daysAgo: 20, book: 10, drift: [-0.1, 0.2, -0.3], blunder: 'endgame' },
  { id: 'ff', moves: SHORT.slice(0, 12), side: 'black', openingId: 'kings-pawn', site: 'lichess', speed: 'blitz', result: 'win', daysAgo: 25, book: 6, drift: [0.3, 0, 0] },
  { id: 'fg', moves: LONG.slice(0, 60), side: 'black', openingId: 'queens-pawn', site: 'lichess', speed: 'classical', result: 'win', daysAgo: 40, book: 12, drift: [-0.2, 0.5, 0] },
  { id: 'fh', moves: SHORT, side: 'black', openingId: 'kings-pawn', site: 'lichess', speed: 'blitz', result: 'loss', daysAgo: 55, book: 8, drift: [-0.4, -0.6, 0.2], blunder: 'middlegame' },
  { id: 'fi', moves: LONG.slice(0, 60), side: 'white', openingId: 'queens-gambit', site: 'chesscom', speed: 'rapid', result: 'win', daysAgo: 70, book: 10, drift: [-0.2, 0.6, 0] },
  { id: 'fj', moves: LONG.slice(0, 60), side: 'white', openingId: 'italian', site: 'lichess', speed: 'blitz', result: 'draw', daysAgo: 80, book: 8, drift: [-0.3, 0.1, -0.2] },
  { id: 'fk', moves: LONG, side: 'white', openingId: 'queens-gambit', site: 'lichess', speed: 'blitz', result: 'loss', daysAgo: 120, book: 10, drift: [-0.2, 0.1, -0.5], blunder: 'endgame' },
  { id: 'fl', moves: SHORT, side: 'black', openingId: 'kings-pawn', site: 'lichess', speed: 'rapid', result: 'draw', daysAgo: 200, book: 6, drift: [-0.1, 0.2, -0.4] },
];

function summaryOf(spec: FixtureSpec, now: number): GameSummary {
  return {
    source: spec.site,
    playedAt: now - spec.daysAgo * DAY,
    openingId: spec.openingId,
    side: spec.side,
    result: spec.result,
    inBookPlies: spec.book,
    leftFirst: spec.leftFirst ?? 'you',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: spec.nodeId ?? null,
    needed: [],
    moves: spec.moves,
    speed: spec.speed,
    clock: spec.speed === 'blitz' ? '180+2' : spec.speed === 'rapid' ? '600+0' : '1800+0',
    ratings: { white: 1500, black: 1520 },
  };
}

/** The scripted evals (White's view): 0.2 pawns for you through the book, then each stage's drift, the blunder's 3-pawn step and the inaccuracy's 0.8. */
function scripted(spec: FixtureSpec, summary: GameSummary): { evals: Evaluation[]; best: (string | null)[] } {
  // The stage split needs the Divider: derive it once with flat evals, then script the evals along it.
  const flat = analysisRow(spec.id, summary, spec.moves.map(() => ({ cp: 0 })).concat({ cp: 0 }), [...spec.moves, null], 0).stages;
  const fens = fensAlong(spec.moves);
  const yours = spec.side === 'white' ? 1 : -1;
  const later: StageName[] = ['afterBook', 'middlegame', 'endgame'];
  const evals: Evaluation[] = [];
  const best: (string | null)[] = [...spec.moves, null]; // every move the engine's, but the blunder
  // Your first move in a stage, made a mistake: the engine's best is another legal move there.
  const mistakeAt = (stage: StageName | undefined): number => {
    if (!stage) return -1;
    const [start] = stageRange(flat, stage);
    const ply = spec.side === 'white' ? start + (start % 2) : start + ((start + 1) % 2);
    best[ply] = new Chess(fens[ply]).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')).find((uci) => uci !== spec.moves[ply])!;
    return ply;
  };
  const blunderPly = mistakeAt(spec.blunder);
  const inaccuracyPly = mistakeAt(spec.inaccuracy);
  if ((inaccuracyPly >= 0 && inaccuracyPly === blunderPly) || Math.max(blunderPly, inaccuracyPly) >= spec.moves.length) {
    throw new Error(`fixture ${spec.id}: the blunder and the inaccuracy need two of your moves in non-empty stages`);
  }
  for (let pos = 0; pos <= spec.moves.length; pos++) {
    let pawns = 0.2;
    later.forEach((stage, i) => {
      const [start, end] = stageRange(flat, stage);
      if (end > start && pos > start) pawns += (spec.drift[i] * (Math.min(pos, end) - start)) / (end - start);
    });
    if (blunderPly >= 0 && pos > blunderPly) pawns -= 3;
    if (inaccuracyPly >= 0 && pos > inaccuracyPly) pawns -= 0.8;
    evals.push(finishedEval(fens[pos]) ?? { cp: Math.round(yours * pawns * 100) });
  }
  return { evals, best };
}

const lichessBlitz = { site: 'lichess', speed: 'blitz', drift: [0, 0.2, 0] } as const;
/**
 * Nine analysed games on three openings, for My Games' Book & after book body (e2e/games-book.spec.ts) and the
 * `games` and `profile` screens (e2e/screens.ts): a Queen's Gambit habit (5.d5 graded inaccuracy or worse after the
 * book in three games), a King's Pawn Game with two inaccuracies, each seen once (a slip and one more hotspot, no
 * habit), and two Italian games (no hotspot; under 3: no dumbbell row).
 */
export const NINE_GAMES: FixtureSpec[] = [
  { ...lichessBlitz, id: 'qa', moves: LONG, side: 'white', openingId: 'queens-gambit', result: 'loss', daysAgo: 2, book: 8, drift: [-0.6, 0.2, 0], inaccuracy: 'afterBook', nodeId: 'qg-exit-a' },
  { ...lichessBlitz, id: 'qb', moves: LONG, side: 'white', openingId: 'queens-gambit', result: 'draw', daysAgo: 4, book: 8, drift: [-0.4, 0.2, 0], inaccuracy: 'afterBook', nodeId: 'qg-exit-b' },
  { ...lichessBlitz, id: 'qc', moves: LONG, side: 'white', openingId: 'queens-gambit', result: 'win', daysAgo: 6, book: 8, drift: [-0.5, 0.2, 0], blunder: 'afterBook', leftFirst: 'opponent' },
  { ...lichessBlitz, id: 'qd', moves: LONG.slice(0, 60), side: 'white', openingId: 'queens-gambit', result: 'win', daysAgo: 8, book: 10, drift: [-0.2, 0.2, 0], leftFirst: 'line-ended' },
  { ...lichessBlitz, id: 'ka', moves: SHORT, side: 'black', openingId: 'kings-pawn', result: 'loss', daysAgo: 3, book: 6, drift: [0.4, 0, 0], inaccuracy: 'afterBook', nodeId: 'kp-exit' },
  { ...lichessBlitz, id: 'kb', moves: SHORT, side: 'black', openingId: 'kings-pawn', result: 'win', daysAgo: 5, book: 6, drift: [0.3, 0, 0] },
  { ...lichessBlitz, id: 'kc', moves: SHORT, side: 'black', openingId: 'kings-pawn', result: 'win', daysAgo: 7, book: 8, drift: [0.5, 0, 0], inaccuracy: 'afterBook', leftFirst: 'opponent', nodeId: 'kp-exit-c' },
  { ...lichessBlitz, id: 'ia', moves: SHORT.slice(0, 30), side: 'white', openingId: 'italian', result: 'draw', daysAgo: 9, book: 8, drift: [-0.1, 0, 0] },
  { ...lichessBlitz, id: 'ib', moves: SHORT.slice(0, 30), side: 'white', openingId: 'italian', result: 'win', daysAgo: 10, book: 8, drift: [0.1, 0, 0] },
];

/** The fixtures as the fake Supabase stores them: the games and their analysis rows. */
export function analysedFixtures(now = Date.now(), specs: FixtureSpec[] = FIXTURES): { games: FakeGame[]; analysis: AnalysisRow[]; summaries: Record<string, GameSummary>; rows: Record<string, AnalysisRow> } {
  const games: FakeGame[] = [];
  const analysis: AnalysisRow[] = [];
  const summaries: Record<string, GameSummary> = {};
  const rows: Record<string, AnalysisRow> = {};
  for (const spec of specs) {
    const summary = summaryOf(spec, now);
    const { evals, best } = scripted(spec, summary);
    const row = analysisRow(spec.id, summary, evals, best, now);
    games.push({ id: spec.id, platform: spec.site, summary });
    analysis.push(row);
    summaries[spec.id] = summary;
    rows[spec.id] = row;
  }
  return { games, analysis, summaries, rows };
}

// ---- A realistic load (perf: the Book body's click) ----

/** A small seeded generator (mulberry32), so the load is the same every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `prefix` then seeded legal moves up to `plies` (shorter when the game ends first). */
function playedOut(prefix: string[], plies: number, seed: number): string[] {
  const chess = new Chess();
  const moves: string[] = [];
  for (const uci of prefix) {
    playUci(chess, uci);
    moves.push(uci);
  }
  const next = seeded(seed);
  while (moves.length < plies && !chess.isGameOver()) {
    const legal = chess.moves(); // SAN: the verbose list is far slower to build
    const m = chess.move(legal[Math.floor(next() * legal.length)]);
    moves.push(m.from + m.to + (m.promotion ?? ''));
  }
  return moves;
}

/** The load's openings with their games: nine openings, the biggest with 121 games, 256 in all. */
export const LOAD_OPENINGS: [id: string, side: Side, games: number][] = [
  ['kings-pawn', 'black', 121],
  ['italian', 'white', 40],
  ['queens-pawn', 'black', 30],
  ['sicilian', 'black', 20],
  ['queens-gambit', 'white', 15],
  ['london', 'white', 12],
  ['french', 'black', 8],
  ['ruy-lopez', 'white', 6],
  ['caro-kann', 'black', 4],
];

/**
 * 256 games in the last 3 months, as a real account has them: each opening's games share a few 12-ply starts
 * (so its hotspots repeat) and then go their own seeded way for 60 plies; most carry a move of yours graded
 * inaccuracy or worse just after the book.
 */
export function loadSpecs(): FixtureSpec[] {
  const results: GameSummary['result'][] = ['win', 'loss', 'draw', 'win', 'loss'];
  const speeds: GameSpeed[] = ['blitz', 'rapid', 'blitz', 'classical'];
  const left: GameSummary['leftFirst'][] = ['you', 'opponent', 'you', 'line-ended'];
  const specs: FixtureSpec[] = [];
  LOAD_OPENINGS.forEach(([openingId, side, games], o) => {
    const starts = Math.max(2, Math.ceil(games / 4));
    for (let i = 0; i < games; i++) {
      const n = specs.length;
      const start = playedOut([], 12, 1000 * (o + 1) + ((i * i) % starts));
      specs.push({
        id: `load-${String(n).padStart(3, '0')}`,
        moves: playedOut(start, 60, 7919 * (n + 1)),
        side,
        openingId,
        site: n % 3 === 0 ? 'chesscom' : 'lichess',
        speed: speeds[n % speeds.length],
        result: results[n % results.length],
        daysAgo: 1 + (n % 80),
        book: 6 + 2 * (i % 3),
        drift: [-0.1 * (n % 5), 0.1 * (n % 3), 0],
        ...(i % 4 === 3 ? {} : i % 4 === 2 ? { blunder: 'afterBook' as const } : { inaccuracy: 'afterBook' as const }),
        leftFirst: left[n % left.length],
        ...(n % 2 === 0 ? { nodeId: `${openingId}-exit-${i % starts}` } : {}),
      });
    }
  });
  return specs;
}
