import { OPENINGS, openingById } from '../openings'
import type { Side } from '../openings'
import { isGameSpeed } from '../progress/progress'
import type { GameSpeed, GameSummary } from '../progress/progress'
import type { AnalysisRow } from './queue'
import { STAGES, reached, stageRange } from './stages'
import type { StageName } from './stages'

/**
 * The Games page's numbers (game-analysis spec "Aggregations"): your analysed games, filtered, then the
 * headline and the stage strip. Pure; every number the page shows comes from here.
 */

// ---- Filters (kept in the URL: `#/games?range=1y&side=black…`, defaults left out) ----

export type RangeId = '30d' | '3m' | '1y'
export const RANGES: readonly RangeId[] = ['30d', '3m', '1y']
const RANGE_DAYS: Record<RangeId, number> = { '30d': 30, '3m': 91, '1y': 365 }

export interface GamesFilters {
  range: RangeId
  side: Side | 'both'
  opening: string // an opening id, or 'all'; an opening is played from one side, so it names the side too
  site: 'lichess' | 'chesscom' | 'both'
  speed: GameSpeed | 'all'
}

export const DEFAULT_FILTERS: GamesFilters = { range: '3m', side: 'both', opening: 'all', site: 'both', speed: 'all' }

const KEYS = ['range', 'side', 'opening', 'site', 'speed'] as const
const OPENING_IDS = new Set<string>(OPENINGS.map((o) => o.id))
const valid: { [K in keyof GamesFilters]: (v: string) => boolean } = {
  range: (v) => (RANGES as readonly string[]).includes(v),
  side: (v) => v === 'white' || v === 'black' || v === 'both',
  opening: (v) => v === 'all' || OPENING_IDS.has(v),
  site: (v) => v === 'lichess' || v === 'chesscom' || v === 'both',
  speed: (v) => v === 'all' || isGameSpeed(v),
}

/** The filters from the hash's query; a missing or unknown value is its default. */
export function parseFilters(query: string): GamesFilters {
  const params = new URLSearchParams(query)
  const f: Record<string, string> = { ...DEFAULT_FILTERS }
  for (const key of KEYS) {
    const v = params.get(key)
    if (v !== null && valid[key](v)) f[key] = v
  }
  const filters = f as unknown as GamesFilters
  // An opening is played from one side: a link naming another side drops it.
  return openingOnSide(filters.opening, filters.side) || filters.opening === 'all' ? filters : { ...filters, opening: 'all' }
}

/** The query for the hash: only what differs from the defaults ('' for none). */
export function filtersQuery(f: GamesFilters): string {
  return KEYS.filter((k) => f[k] !== DEFAULT_FILTERS[k])
    .map((k) => `${k}=${f[k]}`)
    .join('&')
}

// ---- Games joined with their analysis ----

export interface ListedGame {
  id: string
  game: GameSummary
}

export interface AnalysedGame extends ListedGame {
  row: AnalysisRow
}

/**
 * Every game with an analysis that fits it (`n + 1` evals for its `n` moves), newest first. Bot games are never
 * on the page; a game without its moves, or still waiting for the engine, isn't analysed yet.
 */
export function analysedGames(games: Record<string, GameSummary>, rows: Record<string, AnalysisRow>): AnalysedGame[] {
  const out: AnalysedGame[] = []
  for (const [id, game] of Object.entries(games)) {
    const row = rows[id]
    const plies = game.moves?.length ?? 0
    if (game.source === 'bot' || plies === 0 || !row || row.evals.length !== plies + 1 || row.stages.plies !== plies) continue
    out.push({ id, game, row })
  }
  return out.sort((a, b) => b.game.playedAt - a.game.playedAt)
}

/** Whether an opening fits the side filter: an opening is played from one side. */
export function openingOnSide(id: string, side: GamesFilters['side']): boolean {
  return side === 'both' || openingById(id)?.learner === side
}

/**
 * Every game the page is over, newest first, analysed or not (shown while the analysis rows are still being read):
 * no bot games, none without its moves.
 */
export function listedGames(games: Record<string, GameSummary>): ListedGame[] {
  const out: ListedGame[] = []
  for (const [id, game] of Object.entries(games)) if (game.source !== 'bot' && (game.moves?.length ?? 0) > 0) out.push({ id, game })
  return out.sort((a, b) => b.game.playedAt - a.game.playedAt)
}

/** The games inside the filters, as of `now`. */
export function filterGames<T extends ListedGame>(list: T[], f: GamesFilters, now: number): T[] {
  const since = now - RANGE_DAYS[f.range] * 86_400_000
  return list.filter(({ game }) => {
    if (game.playedAt < since) return false
    if (f.side !== 'both' && game.side !== f.side) return false
    if (f.opening !== 'all' && game.openingId !== f.opening) return false
    if (f.site !== 'both' && game.source !== f.site) return false
    if (f.speed !== 'all' && game.speed !== f.speed) return false
    return true
  })
}

// ---- The headline ----

/** A stage reached by fewer games than this shows "–" instead of its numbers. */
export const MIN_STAGE_GAMES = 5

export interface Headline {
  games: number
  wins: number
  draws: number
  losses: number
  score: number | null // 0–100: wins plus half the draws
  accuracyAfterBook: number | null // weighed by your moves after the book
  insight: string
}

/** `rows`: the selection's `stageRows`, when the caller has them already. */
export function headline(list: AnalysedGame[], rows: StageRow[] = stageRows(list)): Headline {
  const count = (r: GameSummary['result']) => list.filter((g) => g.game.result === r).length
  const [wins, draws, losses] = [count('win'), count('draw'), count('loss')]
  const afterBook = (g: AnalysedGame) => {
    const s = g.row.summary.stages
    return s.afterBook.moves + s.middlegame.moves + s.endgame.moves
  }
  return {
    games: list.length,
    wins,
    draws,
    losses,
    score: list.length === 0 ? null : ((wins + draws / 2) / list.length) * 100,
    accuracyAfterBook: weighted(list.map((g) => [g.row.summary.accuracyAfterBook, afterBook(g)])),
    insight: insight(list, rows),
  }
}

const WHERE: Record<StageName, string> = { book: 'in the book', afterBook: 'after the book', middlegame: 'in the middlegame', endgame: 'in the endgame' }

/**
 * The one sentence (spec "Headline insight"): the stage after the book, reached by enough games, that loses the
 * most eval a game (every stage tied with it at one decimal named too), plus how many of your losses and draws turned there (from 3 such games); or that every stage gains; or,
 * under 5 games, that there aren't enough.
 */
export function insight(list: AnalysedGame[], rows: StageRow[] = stageRows(list)): string {
  if (list.length < MIN_STAGE_GAMES) return 'Not enough analysed games yet'
  const tenths = (r: StageRow) => Math.round(r.evalChange! * 10) // as the sentence shows it
  const candidates = rows.filter((r) => r.stage !== 'book' && r.enough && r.evalChange !== null)
  if (candidates.length === 0) return 'Not enough analysed games yet'
  const losing = candidates.filter((r) => tenths(r) < 0)
  if (losing.length === 0) return 'You gain in every stage after the book.' // nothing that shows as a loss
  const most = Math.min(...losing.map(tenths))
  const worst = losing.filter((r) => tenths(r) === most)
  const where = listed(worst.map((r) => WHERE[r.stage]))
  let sentence = `You lose most ${where}: ${formatPawns(most / 10)} a game${worst.length > 1 ? ' each' : ''}`
  const notWon = list.filter((g) => g.game.result !== 'win')
  const stages = new Set(worst.map((r) => r.stage))
  const turned = notWon.filter((g) => g.row.summary.turningPoint && stages.has(g.row.summary.turningPoint.stage)).length
  if (notWon.length >= 3 && turned > 0) {
    const draws = notWon.filter((g) => g.game.result === 'draw').length
    const kind = draws === 0 ? 'losses' : draws === notWon.length ? 'draws' : 'losses and draws'
    sentence += `, and ${turned} of your ${notWon.length} ${kind} turned there`
  }
  return `${sentence}.`
}

/** "a", "a and b", "a, b and c". */
const listed = (items: string[]): string => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`)

// ---- The stage strip ----

export interface StageRow {
  stage: StageName
  games: number // games that reached the stage
  enough: boolean // reached by at least MIN_STAGE_GAMES; else its numbers are null
  avgPlies: number // the stage's mean length over every game (0 where it wasn't reached): the strip's widths
  accuracy: number | null // weighed by your moves in the stage
  evalChange: number | null // pawns a game, over the games that reached it
  per100: { inaccuracies: number; errors: number; blunders: number } | null // per 100 of your moves there
}

export function stageRows(list: AnalysedGame[]): StageRow[] {
  return STAGES.map((stage) => {
    const at = list.filter((g) => reached(g.row.stages, stage))
    const enough = at.length >= MIN_STAGE_GAMES
    const lengths = list.map((g) => {
      const [start, end] = stageRange(g.row.stages, stage)
      return end - start
    })
    const totals = at.map((g) => g.row.summary.stages[stage])
    const moves = totals.reduce((s, t) => s + t.moves, 0)
    const per = (k: 'inaccuracies' | 'errors' | 'blunders') => (totals.reduce((s, t) => s + t[k], 0) / moves) * 100
    return {
      stage,
      games: at.length,
      enough,
      avgPlies: mean(lengths) ?? 0,
      accuracy: enough ? weighted(totals.map((t) => [t.accuracy, t.moves])) : null,
      evalChange: enough ? mean(totals.map((t) => t.evalChange)) : null,
      per100: enough && moves > 0 ? { inaccuracies: per('inaccuracies'), errors: per('errors'), blunders: per('blunders') } : null,
    }
  })
}

/** The move the book lasts to, on average: "to move {n}" under Book. */
export const bookToMove = (avgBookPlies: number): number => Math.max(1, Math.ceil(avgBookPlies / 2))

/**
 * A stage's lead number in the strip, the eval lost or gained (the headline metric): "−0.4 a game", Book's
 * "to move 5" (it starts level by definition), or "–" when too few games reached it.
 */
export function stageValue(r: StageRow): string {
  if (!r.enough) return '–'
  if (r.stage === 'book') return `to move ${bookToMove(r.avgPlies)}`
  return `${formatPawns(r.evalChange!)} a game`
}

/** The line beside it: the stage's accuracy ("97% accuracy"), or the count when too few reached it ("4 games"). */
export function stageMeta(r: StageRow): string {
  if (!r.enough) return `${r.games} ${r.games === 1 ? 'game' : 'games'}`
  return `${formatPercent(r.accuracy)} accuracy`
}

/** What the page is focused on: Book and After book together, or one later stage. */
export type StageFocus = 'opening' | 'middlegame' | 'endgame'
export const focusOf = (stage: StageName): StageFocus => (stage === 'book' || stage === 'afterBook' ? 'opening' : stage)

// ---- Formatting ----

export const STAGE_LABEL: Record<StageName, string> = { book: 'Book', afterBook: 'After book', middlegame: 'Middlegame', endgame: 'Endgame' }
export const SPEED_LABEL: Record<GameSpeed, string> = { blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical' }
export const RESULT_LABEL: Record<GameSummary['result'], string> = { win: 'Won', draw: 'Drew', loss: 'Lost' }
export const SIDE_LABEL: Record<Side, string> = { white: 'White', black: 'Black' }

/** "{Opening} as {Side}" for an opening id. */
export function openingLabel(id: string): string {
  const o = openingById(id)
  return o ? `${o.name} as ${SIDE_LABEL[o.learner]}` : id
}

/** `+0.3`, `−0.4` (a true minus), `0.0`: an eval change in pawns. */
export function formatPawns(pawns: number): string {
  const v = Math.round(pawns * 10) / 10
  if (v > 0) return `+${v.toFixed(1)}`
  if (v < 0) return `−${(-v).toFixed(1)}`
  return '0.0'
}

/** `86%`, or `–` without a number. */
export const formatPercent = (v: number | null): string => (v === null ? '–' : `${Math.round(v)}%`)

// ---- Folding the queue's rows into the page ----

/**
 * Whether the page takes the queue's waiting rows now (spec "A few games at a time"): at once when nothing
 * shows yet or the queue has stopped, else once 3 rows wait or the first has waited 10 s, so charts don't jitter.
 */
export function foldDue({ waiting, shown, running, waitedMs }: { waiting: number; shown: number; running: boolean; waitedMs: number }): boolean {
  if (waiting === 0) return false
  return shown === 0 || !running || waiting >= 3 || waitedMs >= FOLD_WAIT_MS
}
export const FOLD_WAIT_MS = 10_000

/** The two sets of rows merged by game, the later `analysed_at` winning (the queue's start may predate a reload's). */
export function newerRows(a: Record<string, AnalysisRow>, b: Record<string, AnalysisRow>): Record<string, AnalysisRow> {
  const out = { ...a }
  for (const [id, row] of Object.entries(b)) if (!out[id] || row.analysed_at >= out[id].analysed_at) out[id] = row
  return out
}

// ---- Helpers ----

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length
}

/** The mean of the values weighed by their counts, skipping nulls and zero weights. */
function weighted(pairs: [number | null, number][]): number | null {
  let sum = 0
  let weight = 0
  for (const [v, w] of pairs) {
    if (v === null || w <= 0) continue
    sum += v * w
    weight += w
  }
  return weight === 0 ? null : sum / weight
}
