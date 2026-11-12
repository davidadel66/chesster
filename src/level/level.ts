import { BANDS, DEFAULT_BAND } from '../openings'
import type { BandId } from '../openings'
import { isGameSpeed, moveState } from '../progress/progress'
import type { GameSpeed, GameSummary, ImportSource, Progress } from '../progress/progress'
import { toLichessScale } from './convert'

/**
 * The level whose range holds a rating on Lichess's scale; the default level without one (auto-level spec, "The
 * level rule"; ADR 0006). The ranges come from `BANDS`: each runs from its `min` to the next level's.
 */
export function bandForRating(lichessRating: number | null): BandId {
  if (lichessRating === null) return DEFAULT_BAND
  let band = BANDS[0].id
  for (const b of BANDS) if (lichessRating >= b.min) band = b.id
  return band
}

/** The speed choice looks at this many days back first. */
export const LEVEL_WINDOW_DAYS = 90
/** A game is clear when it lies more than this many Lichess points outside the current level's range (above: at or past the next level's min + MARGIN; below: under the level's min − MARGIN). */
export const MARGIN = 40
/** Clear games in a row, on one side, that move the level. */
export const RUN = 3

/** The rating your level came from: on Lichess's scale (`value`) and as the site has it (`played`). */
export interface LevelRating {
  value: number
  site: ImportSource
  speed: GameSpeed
  played: number
}

/**
 * Your level (CONTEXT.md "Your level"): the level shown by default everywhere, where it came from (the level you
 * set, your rating, the level you practised most, or the default), the rating, and `auto`, the level Auto
 * would pick (the same as `bandId` unless you set one).
 */
export interface PlayerLevel {
  bandId: BandId
  source: 'set' | 'auto' | 'practised' | 'default'
  rating: LevelRating | null
  auto: BandId
}

const DAY_MS = 86_400_000

/** The speed played most among `games`; a tie goes to the speed of the newest of them. Null with none. */
function mostPlayedSpeed(games: { speed: GameSpeed; at: number }[]): GameSpeed | null {
  const counts = new Map<GameSpeed, { n: number; newest: number }>()
  for (const g of games) {
    const c = counts.get(g.speed) ?? { n: 0, newest: -Infinity }
    counts.set(g.speed, { n: c.n + 1, newest: Math.max(c.newest, g.at) })
  }
  let best: GameSpeed | null = null
  for (const [speed, c] of counts) {
    const b = best === null ? undefined : counts.get(best)
    if (b === undefined || c.n > b.n || (c.n === b.n && c.newest > b.newest)) best = speed
  }
  return best
}

const lowerOf = (band: BandId) => BANDS.find((b) => b.id === band)!.min
const upperOf = (band: BandId) => BANDS[BANDS.findIndex((b) => b.id === band) + 1]?.min ?? Infinity
const order = (band: BandId) => BANDS.findIndex((b) => b.id === band)

/**
 * The hysteresis over a series of Lichess-scale ratings, oldest first: the level starts at the first game's band
 * and moves only after `RUN` clear games in a row on one side (each more than `MARGIN` outside the current range),
 * to the band among those games closest to the current level.
 */
function settle(ratings: number[]): BandId {
  let level = bandForRating(ratings[0])
  let run: { dir: 1 | -1; bands: BandId[] } | null = null
  for (const r of ratings.slice(1)) {
    const dir = r >= upperOf(level) + MARGIN ? 1 : r < lowerOf(level) - MARGIN ? -1 : 0
    if (dir === 0) {
      run = null
      continue
    }
    run = run !== null && run.dir === dir ? { dir, bands: [...run.bands, bandForRating(r)] } : { dir, bands: [bandForRating(r)] }
    if (run.bands.length >= RUN) {
      const ranks = run.bands.map(order)
      level = BANDS[dir === 1 ? Math.min(...ranks) : Math.max(...ranks)].id
      run = null
    }
  }
  return level
}

/** The level your games' ratings give (steps 2–7 of the spec's rule); null without an eligible game. */
function ratedLevel(games: Iterable<GameSummary>, now: number): { bandId: BandId; rating: LevelRating } | null {
  const eligible: { site: ImportSource; speed: GameSpeed; at: number; played: number; value: number }[] = []
  for (const g of games) {
    if (g.source === 'bot' || !isGameSpeed(g.speed)) continue
    const played = g.ratings?.[g.side]
    if (typeof played !== 'number' || !Number.isFinite(played)) continue
    const value = toLichessScale(g.source, g.speed, played)
    if (value !== null) eligible.push({ site: g.source, speed: g.speed, at: g.playedAt, played, value })
  }
  const site: ImportSource = eligible.some((g) => g.site === 'lichess') ? 'lichess' : 'chesscom'
  const onSite = eligible.filter((g) => g.site === site)
  const recent = onSite.filter((g) => g.at >= now - LEVEL_WINDOW_DAYS * DAY_MS)
  const speed = mostPlayedSpeed(recent.length > 0 ? recent : onSite)
  if (speed === null) return null
  const run = onSite.filter((g) => g.speed === speed).sort((a, b) => a.at - b.at)
  const newest = run[run.length - 1]
  return {
    bandId: settle(run.map((g) => g.value)),
    rating: { value: newest.value, site, speed, played: newest.played },
  }
}

/**
 * Your level (auto-level spec, "The level rule"): the level you set wins; else the level your rating gives;
 * else the level you practised most (`practisedMost`, owner's call 1); else the default. Pure and stateless: the
 * same games give the same level on every device.
 */
export function levelFor(games: Iterable<GameSummary>, set: BandId | null, now: number, practisedMost: () => BandId | null = () => null): PlayerLevel {
  const rated = ratedLevel(games, now)
  const practised = rated === null ? practisedMost() : null // asked only when it decides
  const auto = rated?.bandId ?? practised ?? DEFAULT_BAND
  const source = rated !== null ? 'auto' : practised !== null ? 'practised' : 'default'
  return { bandId: set ?? auto, source: set !== null ? 'set' : source, rating: rated?.rating ?? null, auto }
}

/**
 * Owner's call 1 (decisions.md): the level you practised most, the one whose indexed moves (any opening, a
 * move shared by openings counted once) hold the most reviewed moves; a tie goes to the lower level. Null
 * when no indexed move was ever reviewed.
 */
export function mostPractisedLevel(p: Progress): BandId | null {
  let best: BandId | null = null
  let most = 0
  for (const { id } of BANDS) {
    const keys = new Set<string>()
    for (const levels of Object.values(p.index)) for (const k of levels[id] ?? []) if (moveState(p, k) !== 'new') keys.add(k)
    if (keys.size > most) {
      most = keys.size
      best = id
    }
  }
  return best
}

/**
 * The level `Root` shows (spec, "Where the level is held"). `accountGames`: the account's games once loaded;
 * 'loading' while signed in before they have (the cached Auto level stands in); null when signed out (the
 * record's own games, bot games only).
 */
export function yourLevel(p: Progress, accountGames: Iterable<GameSummary> | 'loading' | null, now: number): PlayerLevel {
  const { set, auto } = p.level
  if (accountGames === 'loading' && auto !== null) return { bandId: set ?? auto, source: set !== null ? 'set' : 'auto', rating: null, auto }
  const games = accountGames === null || accountGames === 'loading' ? Object.values(p.games) : accountGames
  return levelFor(games, set, now, () => mostPractisedLevel(p))
}

/** What the record's Auto cache should hold after `level` was computed from loaded games: the rating's level, or none. */
export const autoToCache = (level: PlayerLevel): BandId | null => (level.rating !== null ? level.auto : null)
