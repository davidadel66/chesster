/**
 * Progress (CONTEXT.md "Progress"): what the app remembers about your moves and your daily habit. The one place
 * the progress rules live; pure, with no React and no storage, and every time is passed in (ms since the
 * epoch). Your moves are keyed by `moveKey` (position key | UCI); a move absent from the record is New. Days
 * are local calendar dates (YYYY-MM-DD).
 */

import { BANDS } from '../openings'
import type { BandId, Side } from '../openings'

/** CONTEXT.md "New / Learning / Known". */
export type MoveState = 'new' | 'learning' | 'known'

/** What progress remembers about one of your moves once it has been reviewed. */
export interface MoveMemory {
  state: 'learning' | 'known'
  clean: number // clean reviews in a row
  due: string // local date (YYYY-MM-DD) of its next review
  last: number // when it was last reviewed (ms since the epoch)
}

/** CONTEXT.md "Daily goal": the reviews you aim to do each day. */
export const GOALS = [10, 20, 30, 50] as const
export type Goal = (typeof GOALS)[number]
export const DEFAULT_GOAL: Goal = 20

/** One day's tally: the reviews done that day (punish reviews among them), the bot games played, and that day's goal. */
export interface DayTally {
  reviews: number
  goal: Goal
  punishes?: number // reviews of punishes (gamification "a fuller day"); absent = 0
  games?: number // bot games finished; absent = 0
}

/** What a review was of: a taught move, or a punish (counted as a day's punish drill too). */
export type ReviewKind = 'move' | 'punish'

/** A game's result from your side. */
export type GameOutcome = 'win' | 'draw' | 'loss'

/** Who left the book first in a game: you (a move other than the taught one), the opponent (a move the tree doesn't keep), or nobody (the line ended, or the game did, in book). */
export type LeftFirst = 'you' | 'opponent' | 'line-ended'

/**
 * One game matched against an opening you study (gamification spec "Your games"): where it sits in the tree
 * and how it went, with its moves (games imported before ticket 07 have none).
 */
/** One of your moves a game passed through: its key and its label ("4.Ng5"). */
export interface NeededMove {
  key: string
  label: string
}

/** Where a game came from: an import, or a bot game played here. */
export type GameSource = 'lichess' | 'chesscom' | 'bot'
/** The accounts games can be imported from. */
export type ImportSource = 'lichess' | 'chesscom'

/** A game's speed, as the sites name it (bullet and correspondence games aren't imported). */
export type GameSpeed = 'blitz' | 'rapid' | 'classical'
export const GAME_SPEEDS: readonly GameSpeed[] = ['blitz', 'rapid', 'classical']
export const isGameSpeed = (x: unknown): x is GameSpeed => (GAME_SPEEDS as readonly unknown[]).includes(x)
/** Both players' ratings in a game, when the site gave them. */
export interface GameRatings {
  white: number | null
  black: number | null
}

export interface GameSummary {
  source: GameSource
  playedAt: number // ms since the epoch
  openingId: string
  side: Side
  bandId: BandId
  result: GameOutcome
  inBookPlies: number // half-moves from the initial position that stayed in the tree
  leftFirst: LeftFirst
  atKey: string | null // the position key where the book was left (null when nobody left it)
  atPly: number | null // the ply of that position
  playedSan: string | null // the move played there
  taughtSan: string | null // your move the tree teaches there (when you left)
  nodeId: string | null // the tree node at that position (the Explore link's target)
  needed: NeededMove[] // your moves the walk passed, in order: the ones this game needed you to know
  oobLoss?: number // bot games: average centipawn loss over your first moves past book
  oobBlunders?: number // bot games: moves losing 200 or more among them
  moves?: string[] // the whole game, standard UCI (absent for games imported before ticket 07)
  // Game analysis (ticket 02); absent on games stored before it, null on bot games and when the site didn't say.
  speed?: GameSpeed | null
  clock?: string | null // "initial+increment" in seconds: "180+2"
  ratings?: GameRatings
}

export interface Progress {
  version: 1
  moves: Record<string, MoveMemory> // by moveKey
  /** The membership index: per opening id and level, the keys of your moves in that level's tree. */
  index: Record<string, Partial<Record<BandId, string[]>>>
  /** Per opening id and level, the keys of your punishing moves there (gamification "Deviation drills"); written with the index. */
  punishIndex: Record<string, Partial<Record<BandId, string[]>>>
  /** Per-day tallies, by local date (YYYY-MM-DD); a day with no review has none. */
  days: Record<string, DayTally>
  /** The daily goal: each new day's tally is judged by it. */
  goal: Goal
  /** Celebration flags, so each toast shows once. */
  celebrated: {
    /** The last local date the goal toast showed. */
    goalDay: string | null
    /** Per opening id, the levels whose "every move Known" toast has shown. */
    mastered: Record<string, BandId[]>
    /** The last local date the "Full day" toast showed. */
    fullDay?: string | null
  }
  /** The Lichess account whose games are imported, and when they last were; null until you give one. */
  lichess: { username: string; importedAt: number } | null
  /** The Chess.com account, likewise (gamification 06). */
  chesscom: { username: string; importedAt: number } | null
  /** Your games matched against your openings, by game id (a Lichess id, or a bot game's own). */
  games: Record<string, GameSummary>
}

export function emptyProgress(): Progress {
  return {
    version: 1,
    moves: {},
    index: {},
    punishIndex: {},
    days: {},
    goal: DEFAULT_GOAL,
    celebrated: { goalDay: null, mastered: {}, fullDay: null },
    lichess: null,
    chesscom: null,
    games: {},
  }
}

/** Adds imported or finished games by id; a game already in the record keeps its stored summary. */
export function addGames(p: Progress, games: Record<string, GameSummary>): Progress {
  const merged = { ...p.games }
  for (const [id, game] of Object.entries(games)) if (!Object.hasOwn(merged, id)) merged[id] = game
  return { ...p, games: merged }
}

/** Remembers an account and when its games were imported (now). */
export function setAccount(p: Progress, source: ImportSource, username: string, now: number): Progress {
  return { ...p, [source]: { username, importedAt: now } }
}

/** `setAccount` for Lichess. */
export const setLichess = (p: Progress, username: string, now: number): Progress => setAccount(p, 'lichess', username, now)

/** Forgets one account and every game imported from it; the other account's games and bot games stay. */
export function forgetAccount(p: Progress, source: ImportSource): Progress {
  const games: Record<string, GameSummary> = {}
  for (const [id, game] of Object.entries(p.games)) if (game.source !== source) games[id] = game
  return { ...p, [source]: null, games }
}

/** `forgetAccount` for Lichess. */
export const forgetLichess = (p: Progress): Progress => forgetAccount(p, 'lichess')

/** The games of one opening as one side, newest first. */
export function gamesFor(p: Progress, openingId: string, side: Side): GameSummary[] {
  return Object.values(p.games)
    .filter((g) => g.openingId === openingId && g.side === side)
    .sort((a, b) => b.playedAt - a.playedAt)
}

/** When the newest imported game was played, for the next import's `since`; null with none. */
export function newestImportedAt(p: Progress): number | null {
  let newest: number | null = null
  for (const g of Object.values(p.games)) {
    if (g.source === 'lichess' && (newest === null || g.playedAt > newest)) newest = g.playedAt
  }
  return newest
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The local calendar date of `now`, as YYYY-MM-DD (sorts as a string). */
export function localDate(now: number): string {
  const d = new Date(now)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** `date` plus `days` calendar days (local dates, so a DST change never shifts it). */
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y, m - 1, d + days).getTime())
}

const memoryOf = (p: Progress, key: string): MoveMemory | undefined =>
  Object.hasOwn(p.moves, key) ? p.moves[key] : undefined

const tallyOf = (p: Progress, date: string): DayTally | undefined =>
  Object.hasOwn(p.days, date) ? p.days[date] : undefined

export function moveState(p: Progress, key: string): MoveState {
  return memoryOf(p, key)?.state ?? 'new'
}

/** Whether the move's next review has come (by local date); New moves are never due. */
export function isDue(p: Progress, key: string, now: number): boolean {
  const memory = memoryOf(p, key)
  return memory !== undefined && memory.due <= localDate(now)
}

/** Clean reviews in a row that make a move Known. */
const KNOWN_AT = 3
const GAPS = [1, 3, 7, 21] // days until the next review after the 1st, 2nd, 3rd and 4th clean review in a row

/** Days until the next review after `clean` clean reviews in a row: 1, 3, 7, 21, then ×3 each time. */
const gapAfter = (clean: number): number =>
  clean <= GAPS.length ? GAPS[clean - 1] : GAPS[GAPS.length - 1] * 3 ** (clean - GAPS.length)

/**
 * One review of one of your moves at `now` (CONTEXT.md "Review"), clean or a slip; returns a new record.
 * A slip makes the move Learning with its clean count reset, due now. A clean review of a New or due move
 * advances it (due today + 1, 3, 7, 21 days, then ×3; Known at 3 in a row); of a move not due yet, it
 * changes nothing in its schedule.
 */
export function recordReview(p: Progress, key: string, clean: boolean, now: number, kind: ReviewKind = 'move'): Progress {
  const today = localDate(now)
  const before = memoryOf(p, key)
  let memory: MoveMemory
  if (!clean) {
    memory = { state: 'learning', clean: 0, due: today, last: now }
  } else if (before !== undefined && before.due > today) {
    // Not due yet: reviewing early never speeds up the schedule.
    memory = { ...before, last: now }
  } else {
    const inARow = (before?.clean ?? 0) + 1
    const state = inARow >= KNOWN_AT ? 'known' : 'learning'
    memory = { state, clean: inARow, due: addDays(today, gapAfter(inARow)), last: now }
  }
  const tally = tallyOf(p, today) ?? { reviews: 0, goal: p.goal }
  const punishes = (tally.punishes ?? 0) + (kind === 'punish' ? 1 : 0)
  return {
    ...p,
    moves: { ...p.moves, [key]: memory },
    days: { ...p.days, [today]: { ...tally, reviews: tally.reviews + 1, ...(punishes > 0 ? { punishes } : {}) } },
  }
}

/** A bot game finished at `now` (gamification "a fuller day"): one more game in today's tally. */
export function recordGame(p: Progress, now: number): Progress {
  const today = localDate(now)
  const tally = tallyOf(p, today) ?? { reviews: 0, goal: p.goal }
  return { ...p, days: { ...p.days, [today]: { ...tally, games: (tally.games ?? 0) + 1 } } }
}

/** The day's extras beside the reviews: punish drills done and bot games played. */
export function dayExtras(p: Progress, now: number): { punishes: number; games: number } {
  const tally = tallyOf(p, localDate(now))
  return { punishes: tally?.punishes ?? 0, games: tally?.games ?? 0 }
}

/** CONTEXT.md "Full day": the goal met, plus at least one punish drill and one bot game that day. */
export function isFullDay(p: Progress, now: number): boolean {
  const { punishes, games } = dayExtras(p, now)
  return todayTally(p, now).met && punishes >= 1 && games >= 1
}

/** The "Full day" toast, once a day: the record marked when today is full and it hasn't shown yet; else null. */
export function celebrateFullDay(p: Progress, now: number): Progress | null {
  const date = localDate(now)
  if (!isFullDay(p, now) || p.celebrated.fullDay === date) return null
  return { ...p, celebrated: { ...p.celebrated, fullDay: date } }
}

/**
 * Changes the daily goal at `now`: today's tally (if any) is judged by the new goal from now on, and so is
 * every day ahead; past days keep their own goals.
 */
export function setGoal(p: Progress, goal: Goal, now: number): Progress {
  const date = localDate(now)
  const tally = tallyOf(p, date)
  return { ...p, goal, days: tally === undefined ? p.days : { ...p.days, [date]: { ...tally, goal } } }
}

/** Whether the day's tally reached that day's goal. */
const isMet = (p: Progress, date: string): boolean => {
  const tally = tallyOf(p, date)
  return tally !== undefined && tally.reviews >= tally.goal
}

/**
 * CONTEXT.md "Streak": the days in a row you met your goal, each judged by its own goal. It ends today once
 * today is met, otherwise yesterday, so it stays alive until local midnight.
 */
export function streak(p: Progress, now: number): number {
  const date = localDate(now)
  let day = isMet(p, date) ? date : addDays(date, -1)
  let days = 0
  for (; isMet(p, day); day = addDays(day, -1)) days++
  return days
}

/**
 * The goal toast, once a day: the record with today marked as celebrated when today's goal is met and its
 * toast hasn't shown yet today; otherwise null (nothing to celebrate).
 */
export function celebrateGoal(p: Progress, now: number): Progress | null {
  const date = localDate(now)
  if (!isMet(p, date) || p.celebrated.goalDay === date) return null
  return { ...p, celebrated: { ...p.celebrated, goalDay: date } }
}

/** An opening at one level. */
export interface OpeningLevel {
  openingId: string
  bandId: BandId
}

/**
 * The mastery toast, once per opening and level: the record with every started level that has just reached
 * 100% Known (and has moves) marked as celebrated, and those levels; otherwise null (nothing to celebrate).
 */
export function celebrateMastery(p: Progress): { progress: Progress; levels: OpeningLevel[] } | null {
  const levels: OpeningLevel[] = []
  const mastered = { ...p.celebrated.mastered }
  for (const openingId of Object.keys(p.index)) {
    for (const { id: bandId } of BANDS) {
      const { known, total } = mastery(p, openingId, bandId)
      const done = Object.hasOwn(mastered, openingId) ? mastered[openingId] : []
      if (total === 0 || known < total || done.includes(bandId)) continue
      mastered[openingId] = [...done, bandId]
      levels.push({ openingId, bandId })
    }
  }
  return levels.length === 0 ? null : { progress: { ...p, celebrated: { ...p.celebrated, mastered } }, levels }
}

/** Today's reviews (by local date) against today's goal, and whether the goal is met. */
export function todayTally(p: Progress, now: number): { reviews: number; goal: Goal; met: boolean } {
  const { reviews, goal } = tallyOf(p, localDate(now)) ?? { reviews: 0, goal: p.goal }
  return { reviews, goal, met: reviews >= goal }
}

/** Whether you've ever practised: a level started, a move reviewed or a day tallied (a changed goal alone isn't). */
export function hasPractised(p: Progress): boolean {
  return Object.keys(p.index).length > 0 || Object.keys(p.moves).length > 0 || Object.keys(p.days).length > 0
}

/**
 * The opening you practised last, out of `openingIds`: the one whose indexed moves (any level) hold the latest
 * review. A move two openings share (1.e4) counts for both, and the earlier in `openingIds` wins the tie.
 * Null when none of them has a reviewed move.
 */
export function lastPractisedOpening(p: Progress, openingIds: readonly string[]): string | null {
  let best: string | null = null
  let latest = -Infinity
  for (const id of openingIds) {
    if (!Object.hasOwn(p.index, id)) continue
    for (const keys of Object.values(p.index[id])) {
      for (const key of keys) {
        const last = memoryOf(p, key)?.last
        if (last !== undefined && last > latest) {
          latest = last
          best = id
        }
      }
    }
  }
  return best
}

/**
 * Writes (or refreshes) an opening and level's index entry: the keys of your moves in that level's tree, and
 * (when given) of your punishing moves there.
 */
export function setLevelIndex(p: Progress, openingId: string, bandId: BandId, keys: string[], punishKeys?: string[]): Progress {
  const levels = Object.hasOwn(p.index, openingId) ? p.index[openingId] : {}
  const next = { ...p, index: { ...p.index, [openingId]: { ...levels, [bandId]: [...keys] } } }
  if (punishKeys === undefined) return next
  const punishLevels = Object.hasOwn(p.punishIndex, openingId) ? p.punishIndex[openingId] : {}
  return { ...next, punishIndex: { ...p.punishIndex, [openingId]: { ...punishLevels, [bandId]: [...punishKeys] } } }
}

/** The level's keys from the index; [] when it was never practised. */
function levelKeys(p: Progress, openingId: string, bandId: BandId): string[] {
  return (Object.hasOwn(p.index, openingId) && p.index[openingId][bandId]) || []
}

/** The level's punish keys from the punish index; [] when it has none or was never practised. */
function levelPunishKeys(p: Progress, openingId: string, bandId: BandId): string[] {
  return (Object.hasOwn(p.punishIndex, openingId) && p.punishIndex[openingId][bandId]) || []
}

/** Your punishing moves at the opening and level: Known out of all, from the punish index (0 of 0 without any). */
export function punishMastery(p: Progress, openingId: string, bandId: BandId): { known: number; total: number } {
  const keys = levelPunishKeys(p, openingId, bandId)
  return { known: keys.filter((k) => moveState(p, k) === 'known').length, total: keys.length }
}

/** Whether you have practised this opening at this level (it has an index entry). */
export function isStarted(p: Progress, openingId: string, bandId: BandId): boolean {
  return Object.hasOwn(p.index, openingId) && p.index[openingId][bandId] !== undefined
}

/**
 * CONTEXT.md "Mastery": your Known moves out of all your moves for the opening at this level, from its index.
 * Remembered moves outside the index (no longer in the tree) never count.
 */
export function mastery(p: Progress, openingId: string, bandId: BandId): { known: number; total: number } {
  const keys = levelKeys(p, openingId, bandId)
  return { known: keys.filter((k) => moveState(p, k) === 'known').length, total: keys.length }
}

/**
 * Mastery as a whole percentage, rounded down so 100 means every move is Known; null when the level was never
 * practised ("Not started").
 */
export function knownPercent(p: Progress, openingId: string, bandId: BandId): number | null {
  if (!isStarted(p, openingId, bandId)) return null
  const { known, total } = mastery(p, openingId, bandId)
  return total === 0 ? 0 : Math.floor((100 * known) / total)
}

/** The level's moves (from its index) by state. */
export function stateCounts(p: Progress, openingId: string, bandId: BandId): Record<MoveState, number> {
  const counts: Record<MoveState, number> = { new: 0, learning: 0, known: 0 }
  for (const k of levelKeys(p, openingId, bandId)) counts[moveState(p, k)]++
  return counts
}

/** How many of the level's moves, punishes included, are due at `now` (from its indexes). */
export function dueCount(p: Progress, openingId: string, bandId: BandId, now: number): number {
  const keys = new Set([...levelKeys(p, openingId, bandId), ...levelPunishKeys(p, openingId, bandId)])
  return [...keys].filter((k) => isDue(p, k, now)).length
}

/**
 * How many of your moves are due at `now` across the index: every opening and level, or only `openingId`'s
 * levels. A move in several openings or levels counts once.
 */
export function dueTotal(p: Progress, now: number, openingId?: string): number {
  const keys = new Set<string>()
  for (const id of Object.keys(p.index)) {
    if (openingId !== undefined && id !== openingId) continue
    for (const { id: bandId } of BANDS) {
      for (const k of levelKeys(p, id, bandId)) keys.add(k)
      for (const k of levelPunishKeys(p, id, bandId)) keys.add(k)
    }
  }
  return [...keys].filter((k) => isDue(p, k, now)).length
}

/** The record as stored: JSON. */
export function serializeProgress(p: Progress): string {
  return JSON.stringify(p)
}

type Json = Record<string, unknown>
const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x)
const DATE = /^\d{4}-\d{2}-\d{2}$/
const LEVELS: string[] = BANDS.map((b) => b.id)

const isMemory = (x: unknown): x is MoveMemory =>
  isObject(x) &&
  (x.state === 'learning' || x.state === 'known') &&
  Number.isInteger(x.clean) &&
  (x.clean as number) >= 0 &&
  typeof x.due === 'string' &&
  DATE.test(x.due) &&
  Number.isFinite(x.last)

const isLevels = (x: unknown): boolean =>
  isObject(x) && Object.values(x).every((keys) => Array.isArray(keys) && keys.every((k) => typeof k === 'string'))

/**
 * The six-level app's ids (auto-level phase 2, ADR 0007), each on the old level containing its range. The
 * auto-level app was reverted (one-tree ticket 01, ADR 0008), but records it saved, here and on the account,
 * still name them.
 */
const SIX_LEVELS: Readonly<Record<string, BandId>> = {
  u1000: 'u1400',
  '1000-1200': 'u1400',
  '1200-1400': 'u1400',
  '1400-1600': '1400-1800',
  '1600-1800': '1400-1800',
  '1800plus': '1800plus',
}

/** A stored level id as one of this app's: its own as it is, a six-level one folded, any other null. */
export function foldLevel(id: string): BandId | null {
  if (LEVELS.includes(id)) return id as BandId
  return Object.hasOwn(SIX_LEVELS, id) ? SIX_LEVELS[id] : null
}

type Index = Progress['index']
/** A stored index (validated by `isLevels`) at this app's levels: six-level ids folded, keys unioned, others dropped. */
function foldIndex(x: Json, into: Index = {}): Index {
  const out: Index = { ...into }
  for (const [id, levels] of Object.entries(x)) {
    const folded: Partial<Record<BandId, string[]>> = { ...(Object.hasOwn(out, id) ? out[id] : {}) }
    for (const [level, keys] of Object.entries(levels as Record<string, string[]>)) {
      const to = foldLevel(level)
      if (to !== null) folded[to] = [...new Set([...(folded[to] ?? []), ...keys])]
    }
    out[id] = folded
  }
  return out
}

/**
 * The six-level app's `legacy` hold: the index and punish index it held at the three old ids (valid here again),
 * until it could map them. Anything damaged reads as none; its `set` is ignored, like the `level` field.
 */
function heldIndexes(x: unknown): { index: Json; punishIndex: Json } {
  const none = { index: {}, punishIndex: {} }
  if (!isObject(x)) return none
  const { index = {}, punishIndex = {} } = x
  if (!isObject(index) || !Object.values(index).every(isLevels)) return none
  if (!isObject(punishIndex) || !Object.values(punishIndex).every(isLevels)) return none
  return { index, punishIndex }
}

const isGoal = (x: unknown): x is Goal => (GOALS as readonly unknown[]).includes(x)

const isCount = (x: unknown): boolean => x === undefined || (Number.isInteger(x) && (x as number) >= 0)

const isDays = (x: unknown): boolean =>
  isObject(x) &&
  Object.entries(x).every(
    ([date, tally]) =>
      DATE.test(date) &&
      isObject(tally) &&
      Number.isInteger(tally.reviews) &&
      (tally.reviews as number) >= 0 &&
      isGoal(tally.goal) &&
      isCount(tally.punishes) &&
      isCount(tally.games),
  )

const isMastered = (x: unknown): boolean =>
  isObject(x) && Object.values(x).every((levels) => Array.isArray(levels) && levels.every((level) => typeof level === 'string'))

/**
 * Celebrations at this app's levels: a six-level one folded onto the old level containing it (its moves are
 * folded there too, so no stale "every move Known" toast), any other unknown id dropped.
 */
const foldMastered = (x: Record<string, string[]>): Record<string, BandId[]> =>
  Object.fromEntries(
    Object.entries(x).map(([id, levels]) => [id, [...new Set(levels.map(foldLevel).filter((l): l is BandId => l !== null))]]),
  )

const OUTCOMES: readonly unknown[] = ['win', 'draw', 'loss']
const LEFT: readonly unknown[] = ['you', 'opponent', 'line-ended']
const optional = (x: unknown, ok: (v: unknown) => boolean): boolean => x === undefined || ok(x)
const isStringOrNull = (x: unknown): boolean => x === null || typeof x === 'string'
const isNumberOrNull = (x: unknown): boolean => x === null || Number.isFinite(x)
const isStrings = (x: unknown): boolean => Array.isArray(x) && x.every((k) => typeof k === 'string')
const isNeeded = (x: unknown): boolean =>
  Array.isArray(x) && x.every((m) => isObject(m) && typeof m.key === 'string' && typeof m.label === 'string')

const isRatings = (x: unknown): boolean => isObject(x) && isNumberOrNull(x.white) && isNumberOrNull(x.black)

const isGame = (x: unknown): x is GameSummary =>
  isObject(x) &&
  (x.source === 'lichess' || x.source === 'chesscom' || x.source === 'bot') &&
  Number.isFinite(x.playedAt) &&
  typeof x.openingId === 'string' &&
  (x.side === 'white' || x.side === 'black') &&
  typeof x.bandId === 'string' &&
  OUTCOMES.includes(x.result) &&
  Number.isInteger(x.inBookPlies) &&
  LEFT.includes(x.leftFirst) &&
  isStringOrNull(x.atKey) &&
  isNumberOrNull(x.atPly) &&
  isStringOrNull(x.playedSan) &&
  isStringOrNull(x.taughtSan) &&
  isStringOrNull(x.nodeId) &&
  isNeeded(x.needed) &&
  optional(x.oobLoss, Number.isFinite) &&
  optional(x.oobBlunders, Number.isInteger) &&
  optional(x.moves, isStrings) &&
  optional(x.speed, (v) => v === null || isGameSpeed(v)) &&
  optional(x.clock, isStringOrNull) &&
  optional(x.ratings, isRatings)

const isGames = (x: unknown): x is Record<string, GameSummary> => isObject(x) && Object.values(x).every(isGame)

/** A game at this app's levels: a six-level id folded onto the old level containing it; null at any other id. */
export function foldGame(g: GameSummary): GameSummary | null {
  const to = foldLevel(g.bandId)
  if (to === null) return null
  return to === g.bandId ? g : { ...g, bandId: to }
}

/**
 * An account game row's summary (`loadAccountGames`): a six-level id folded; anything else as it is, as before
 * (a row at an unknown id never makes the account's games fail to load).
 */
export function foldAccountGame(g: GameSummary): GameSummary {
  if (!isObject(g) || typeof g.bandId !== 'string') return g
  return foldGame(g) ?? g
}

/** The games at this app's levels (folded); a game at an id no era knew is skipped, never the record. */
function foldGames(x: Record<string, GameSummary>): Record<string, GameSummary> {
  const out: Record<string, GameSummary> = {}
  for (const [id, g] of Object.entries(x)) {
    const folded = foldGame(g)
    if (folded !== null) out[id] = folded
  }
  return out
}

const isLichess = (x: unknown): x is Progress['lichess'] =>
  x === null || (isObject(x) && typeof x.username === 'string' && Number.isFinite(x.importedAt))

const isDateOrNull = (x: unknown): boolean => x === undefined || x === null || (typeof x === 'string' && DATE.test(x))

const isCelebrated = (
  x: unknown,
): x is { goalDay?: string | null; mastered?: Record<string, string[]>; fullDay?: string | null } =>
  isObject(x) && isDateOrNull(x.goalDay) && (x.mastered === undefined || isMastered(x.mastered)) && isDateOrNull(x.fullDay)

/**
 * The stored record (`null`: nothing stored yet). Anything unreadable, damaged or of an unknown version is
 * ignored, so the app starts fresh (and overwrites it on the next save). Parts added after a record was saved
 * (the tallies, the goal and the celebration flags came after the moves and the index; the mastery
 * celebrations after the goal's) take their defaults.
 *
 * A level id never rejects the record (one-tree ticket 01; ADR 0008): the reverted auto-level app saved records
 * with six-level ids, a `legacy` hold and a `level` field, here and on the account. A six-level id folds onto the
 * old level containing it (index and punish index, keys unioned; a game's level); the hold's entries, at the old
 * ids, fold back into the index; the `level` field is ignored; a celebration at a six-level id is dropped; any
 * other unknown id is dropped (an entry, a celebration) or its game skipped.
 */
export function parseProgress(text: string | null): Progress {
  if (text === null) return emptyProgress()
  let x: unknown
  try {
    x = JSON.parse(text)
  } catch {
    return emptyProgress()
  }
  if (!isObject(x) || x.version !== 1) return emptyProgress()
  const fresh = emptyProgress()
  const {
    moves,
    index,
    punishIndex = fresh.punishIndex,
    days = fresh.days,
    goal = fresh.goal,
    celebrated = fresh.celebrated,
    lichess = fresh.lichess,
    chesscom = fresh.chesscom,
    games = fresh.games,
  } = x
  if (!isObject(moves) || !Object.values(moves).every(isMemory)) return fresh
  if (!isObject(index) || !Object.values(index).every(isLevels)) return fresh
  if (!isObject(punishIndex) || !Object.values(punishIndex).every(isLevels)) return fresh
  if (!isDays(days) || !isGoal(goal) || !isCelebrated(celebrated)) return fresh
  if (!isLichess(lichess) || !isLichess(chesscom) || !isGames(games)) return fresh
  const held = heldIndexes(x.legacy)
  return {
    version: 1,
    moves: moves as Progress['moves'],
    index: foldIndex(held.index, foldIndex(index)),
    punishIndex: foldIndex(held.punishIndex, foldIndex(punishIndex)),
    days: days as Progress['days'],
    goal,
    celebrated: { goalDay: celebrated.goalDay ?? null, mastered: foldMastered(celebrated.mastered ?? {}), fullDay: celebrated.fullDay ?? null },
    lichess,
    chesscom,
    games: foldGames(games),
  }
}
