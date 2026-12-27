/**
 * Progress (CONTEXT.md "Progress"): what the app remembers about your moves and your daily habit. The one place
 * the progress rules live; pure, with no React and no storage, and every time is passed in (ms since the
 * epoch). Your moves are keyed by `moveKey` (position key | UCI); a move absent from the record is New. Days
 * are local calendar dates (YYYY-MM-DD).
 */

import type { Side } from '../openings'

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
  /**
   * The membership index: per opening id, the keys of your moves in the opening's tree and of your punishing
   * moves there (gamification "Deviation drills"); written when Practice starts and by the rebuild.
   */
  openingIndex: Record<string, OpeningIndex>
  /** Openings whose index must be rebuilt from the tree (named by an earlier app's record); absent when none. */
  rebuild?: string[]
  /** Per-day tallies, by local date (YYYY-MM-DD); a day with no review has none. */
  days: Record<string, DayTally>
  /** The daily goal: each new day's tally is judged by it. */
  goal: Goal
  /** Celebration flags, so each toast shows once. */
  celebrated: {
    /** The last local date the goal toast showed. */
    goalDay: string | null
    /** The openings whose "every move Known" toast has shown (or that were already all Known when rebuilt). */
    openings: string[]
    /** The last local date the "Full day" toast showed. */
    fullDay?: string | null
  }
  /** The Lichess account whose games are imported, and when they last were; null until you give one. */
  lichess: { username: string; importedAt: number } | null
  /** The Chess.com account, likewise (gamification 06). */
  chesscom: { username: string; importedAt: number } | null
  /** Your games matched against your openings, by game id (a Lichess id, or a bot game's own). */
  games: Record<string, GameSummary>
  /**
   * The chapter you picked in Practice, per opening id: the reply in standard UCI ('g8f6') and when you
   * picked it; an id no chapter has ('') means the first chapter not learned (practice-chapters; added later,
   * so absent in older records and when none was ever picked).
   */
  chapters?: Record<string, ChapterPick>
}

/** A chapter picked in Practice: the reply's UCI (`Chapter.id`), and when (the later pick wins a merge). */
export interface ChapterPick {
  id: string
  at: number
}

/** One opening's entry in the index: your moves' keys and your punishes' keys in its tree. */
export interface OpeningIndex {
  moves: string[]
  punishes: string[]
}

export function emptyProgress(): Progress {
  return {
    version: 1,
    moves: {},
    openingIndex: {},
    days: {},
    goal: DEFAULT_GOAL,
    celebrated: { goalDay: null, openings: [], fullDay: null },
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
export function isDue(p: Progress, key: string, now: number, today: string = localDate(now)): boolean {
  const memory = memoryOf(p, key)
  return memory !== undefined && memory.due <= today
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

/** The day's extras beside the reviews: legacy punish count and bot games played. */
export function dayExtras(p: Progress, now: number): { punishes: number; games: number } {
  const tally = tallyOf(p, localDate(now))
  return { punishes: tally?.punishes ?? 0, games: tally?.games ?? 0 }
}

/** CONTEXT.md "Full day": the goal met, plus at least one bot game that day. */
export function isFullDay(p: Progress, now: number): boolean {
  const { games } = dayExtras(p, now)
  return todayTally(p, now).met && games >= 1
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

/**
 * The mastery toast, once per opening: the record with every started opening that has just reached 100% Known
 * (and has moves) marked as celebrated, and those openings; otherwise null (nothing to celebrate).
 */
export function celebrateMastery(p: Progress): { progress: Progress; openings: string[] } | null {
  // An opening still awaiting its rebuild is left to the pass, which celebrates it quietly if it was already all Known.
  const pending = p.rebuild ?? []
  const openings = Object.keys(p.openingIndex).filter((id) => !pending.includes(id) && !p.celebrated.openings.includes(id) && isAllKnown(p, id))
  if (openings.length === 0) return null
  return { progress: { ...p, celebrated: { ...p.celebrated, openings: [...p.celebrated.openings, ...openings] } }, openings }
}

/** Whether the opening has moves of yours and every one of them is Known. */
function isAllKnown(p: Progress, openingId: string): boolean {
  const { known, total } = mastery(p, openingId)
  return total > 0 && known === total
}

/** Today's reviews (by local date) against today's goal, and whether the goal is met. */
export function todayTally(p: Progress, now: number): { reviews: number; goal: Goal; met: boolean } {
  const { reviews, goal } = tallyOf(p, localDate(now)) ?? { reviews: 0, goal: p.goal }
  return { reviews, goal, met: reviews >= goal }
}

/** Whether you've ever practised: a move reviewed, a day tallied or an opening awaiting its rebuild (a changed goal or an unreviewed index alone isn't). */
export function hasPractised(p: Progress): boolean {
  return (
    Object.keys(p.moves).length > 0 ||
    Object.keys(p.days).length > 0 ||
    (p.rebuild?.length ?? 0) > 0
  )
}

/** The opening's entry, or undefined when it was never practised. */
const entryOf = (p: Progress, openingId: string): OpeningIndex | undefined =>
  Object.hasOwn(p.openingIndex, openingId) ? p.openingIndex[openingId] : undefined

/**
 * The opening you practised last, out of `openingIds`: the one whose indexed moves hold the latest review. A
 * move two openings share (1.e4) counts for both, and the earlier in `openingIds` wins the tie. Null when none
 * of them has a reviewed move.
 */
export function lastPractisedOpening(p: Progress, openingIds: readonly string[]): string | null {
  let best: string | null = null
  let latest = -Infinity
  for (const id of openingIds) {
    const last = lastReviewIn(p, id)
    if (last > latest) {
      latest = last
      best = id
    }
  }
  return best
}

/** When the opening's latest review was: the latest `last` of its indexed moves (-Infinity with none reviewed). */
function lastReviewIn(p: Progress, openingId: string): number {
  let latest = -Infinity
  for (const key of entryOf(p, openingId)?.moves ?? []) latest = Math.max(latest, memoryOf(p, key)?.last ?? -Infinity)
  return latest
}

/**
 * Writes (or refreshes) an opening's index entry: the keys of your moves in its tree, and (when given) of your
 * punishing moves there (else the punishes it had). Returns the same object when the entry is already identical.
 */
export function setOpeningIndex(p: Progress, openingId: string, keys: string[], punishKeys?: string[]): Progress {
  const prev = entryOf(p, openingId)
  const punishes = punishKeys ?? prev?.punishes ?? []
  if (
    prev !== undefined &&
    prev.moves.length === keys.length &&
    prev.moves.every((k, i) => k === keys[i]) &&
    prev.punishes.length === punishes.length &&
    prev.punishes.every((k, i) => k === punishes[i])
  ) {
    return p
  }
  return { ...p, openingIndex: { ...p.openingIndex, [openingId]: { moves: [...keys], punishes: [...punishes] } } }
}

/** Picks chapter `chapterId` of `openingId` for Practice's new lines, at `now`. */
export function setChapter(p: Progress, openingId: string, chapterId: string, now: number): Progress {
  return { ...p, chapters: { ...p.chapters, [openingId]: { id: chapterId, at: now } } }
}

/** The chapter you picked in `openingId`, or null when none is picked. */
export function chosenChapter(p: Progress, openingId: string): string | null {
  return p.chapters !== undefined && Object.hasOwn(p.chapters, openingId) ? p.chapters[openingId].id : null
}

/** The record with `openingId` out of the rebuild list (the field gone when the list is empty). */
function withoutRebuild(p: Progress, openingId: string): Progress {
  const { rebuild = [], ...rest } = p
  const left = rebuild.filter((id) => id !== openingId)
  return left.length > 0 ? { ...rest, rebuild: left } : rest
}

/**
 * The rebuild step for one opening an earlier app's record named (spec "Progress carried over"): `index` is
 * its keys from the one tree, or null for an opening the app no longer has. Writes the entry, marks the opening
 * celebrated when it is already all Known (no toast: nothing new was learnt), and clears its id.
 */
export function rebuildOpening(p: Progress, openingId: string, index: OpeningIndex | null): Progress {
  const cleared = withoutRebuild(p, openingId)
  if (index === null) return cleared
  const next = setOpeningIndex(cleared, openingId, index.moves, index.punishes)
  if (!isAllKnown(next, openingId) || next.celebrated.openings.includes(openingId)) return next
  return { ...next, celebrated: { ...next.celebrated, openings: [...next.celebrated.openings, openingId] } }
}

/** Your punishing moves in the opening: Known out of all, from the index (0 of 0 without any). */
export function punishMastery(p: Progress, openingId: string): { known: number; total: number } {
  const keys = entryOf(p, openingId)?.punishes ?? []
  return { known: keys.filter((k) => moveState(p, k) === 'known').length, total: keys.length }
}

/** Whether you have practised this opening (it has an index entry). */
export function isStarted(p: Progress, openingId: string): boolean {
  return entryOf(p, openingId) !== undefined
}

/**
 * CONTEXT.md "Mastery": your Known moves out of all your moves for the opening, from its index. Remembered
 * moves outside the index (no longer in the tree) never count.
 */
export function mastery(p: Progress, openingId: string): { known: number; total: number } {
  const keys = entryOf(p, openingId)?.moves ?? []
  return { known: keys.filter((k) => moveState(p, k) === 'known').length, total: keys.length }
}

/**
 * Mastery as a whole percentage, rounded down so 100 means every move is Known; null when the opening was
 * never practised ("Not started").
 */
export function knownPercent(p: Progress, openingId: string): number | null {
  if (!isStarted(p, openingId)) return null
  const { known, total } = mastery(p, openingId)
  return total === 0 ? 0 : Math.floor((100 * known) / total)
}

/** The opening's moves (from its index) by state. */
export function stateCounts(p: Progress, openingId: string): Record<MoveState, number> {
  const counts: Record<MoveState, number> = { new: 0, learning: 0, known: 0 }
  for (const k of entryOf(p, openingId)?.moves ?? []) counts[moveState(p, k)]++
  return counts
}

/** How many of the opening's moves are due at `now` (from its index; punishes never: see `dueTotal`). */
export function dueCount(p: Progress, openingId: string, now: number): number {
  return dueTotal(p, now, openingId)
}

/**
 * How many of your moves are due at `now` across the index: every opening, or only `openingId`. A move in several
 * openings counts once. Punishes never count (decisions #16): every due count leads to Lines, which plans only your
 * moves, and Punish picks its due punishes first by itself.
 */
export function dueTotal(p: Progress, now: number, openingId?: string): number {
  const keys = new Set<string>()
  for (const [id, entry] of Object.entries(p.openingIndex)) {
    if (openingId !== undefined && id !== openingId) continue
    for (const k of entry.moves) keys.add(k)
  }
  return [...keys].filter((k) => isDue(p, k, now)).length
}

/**
 * Where "Review · N due" goes (ui-ux 4.1, decisions #10, #16): of `openingIds`, the opening with the most moves of
 * yours due at `now` (`dueCount`), with that count; between equal counts the one practised last (as
 * `lastPractisedOpening`; a review both share goes to the earlier in `openingIds`). Null when none has a move due.
 */
export function reviewTarget(p: Progress, now: number, openingIds: readonly string[]): { openingId: string; due: number } | null {
  let best: { openingId: string; due: number; last: number } | null = null
  for (const openingId of openingIds) {
    const due = dueCount(p, openingId, now)
    if (due === 0) continue
    const last = lastReviewIn(p, openingId)
    if (best === null || due > best.due || (due === best.due && last > best.last)) best = { openingId, due, last }
  }
  return best && { openingId: best.openingId, due: best.due }
}

/**
 * Where a session's end points when nothing is left due in `currentId` (ui-ux 8.1, decisions #10): the review
 * target among the other openings of `openingIds`, so the current opening never competes, however much it has
 * due. Null when no other opening has a move due.
 */
export function nextDueOpening(p: Progress, now: number, currentId: string, openingIds: readonly string[]): { openingId: string; due: number } | null {
  return reviewTarget(p, now, openingIds.filter((id) => id !== currentId))
}

/**
 * The record as stored: JSON. For an older app still open in another tab (to be removed in a later cleanup),
 * the level-keyed fields it requires are written present and empty, and each game at level 'all': its reader
 * then drops those parts instead of rejecting the record (and saving a fresh one over the account's).
 */
export function serializeProgress(p: Progress): string {
  const games: Record<string, GameSummary & { bandId: 'all' }> = {}
  for (const [id, g] of Object.entries(p.games)) games[id] = { ...g, bandId: 'all' }
  return JSON.stringify({ ...p, index: {}, punishIndex: {}, celebrated: { ...p.celebrated, mastered: {} }, games })
}

type Json = Record<string, unknown>
const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x)
const DATE = /^\d{4}-\d{2}-\d{2}$/

const isMemory = (x: unknown): x is MoveMemory =>
  isObject(x) &&
  (x.state === 'learning' || x.state === 'known') &&
  Number.isInteger(x.clean) &&
  (x.clean as number) >= 0 &&
  typeof x.due === 'string' &&
  DATE.test(x.due) &&
  Number.isFinite(x.last)

const isStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every((k) => typeof k === 'string')

/** The opening ids an old level-keyed field names (an index, a punish index, mastery celebrations); none when damaged. */
const namedIn = (x: unknown): string[] => (isObject(x) ? Object.keys(x) : [])

/**
 * The stored opening index, and the ids of entries too damaged to keep (they are rebuilt). A missing
 * punish list reads as none.
 */
function readOpeningIndex(x: unknown): { index: Progress['openingIndex']; damaged: string[] } {
  const index: Progress['openingIndex'] = {}
  const damaged: string[] = []
  if (!isObject(x)) return { index, damaged }
  for (const [id, entry] of Object.entries(x)) {
    const punishes = isObject(entry) ? (entry.punishes ?? []) : null
    if (isObject(entry) && isStrings(entry.moves) && isStrings(punishes)) index[id] = { moves: entry.moves, punishes }
    else damaged.push(id)
  }
  return { index, damaged }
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

const OUTCOMES: readonly unknown[] = ['win', 'draw', 'loss']
const LEFT: readonly unknown[] = ['you', 'opponent', 'line-ended']
const optional = (x: unknown, ok: (v: unknown) => boolean): boolean => x === undefined || ok(x)
const isStringOrNull = (x: unknown): boolean => x === null || typeof x === 'string'
const isNumberOrNull = (x: unknown): boolean => x === null || Number.isFinite(x)
const isNeeded = (x: unknown): boolean =>
  Array.isArray(x) && x.every((m) => isObject(m) && typeof m.key === 'string' && typeof m.label === 'string')

const isRatings = (x: unknown): boolean => isObject(x) && isNumberOrNull(x.white) && isNumberOrNull(x.black)

/** A stored game; its level field (`bandId`, any value or none) is not read. */
const isGame = (x: unknown): x is GameSummary =>
  isObject(x) &&
  (x.source === 'lichess' || x.source === 'chesscom' || x.source === 'bot') &&
  Number.isFinite(x.playedAt) &&
  typeof x.openingId === 'string' &&
  (x.side === 'white' || x.side === 'black') &&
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

/** The stored chapter picks that are whole; a damaged one (or a damaged field) is dropped. */
function readChapters(x: unknown): Record<string, ChapterPick> {
  const out: Record<string, ChapterPick> = {}
  if (!isObject(x)) return out
  for (const [id, pick] of Object.entries(x)) {
    if (isObject(pick) && typeof pick.id === 'string' && Number.isFinite(pick.at)) out[id] = { id: pick.id, at: pick.at as number }
  }
  return out
}

const isGames = (x: unknown): x is Record<string, GameSummary> => isObject(x) && Object.values(x).every(isGame)

/** A game without the level field earlier apps stored on it (an account row's summary may still carry one). */
export function withoutLevel(g: GameSummary): GameSummary {
  if (!isObject(g) || !Object.hasOwn(g, 'bandId')) return g
  const { bandId: _level, ...rest } = g as GameSummary & { bandId?: unknown }
  return rest
}

const isLichess = (x: unknown): x is Progress['lichess'] =>
  x === null || (isObject(x) && typeof x.username === 'string' && Number.isFinite(x.importedAt))

const isDateOrNull = (x: unknown): boolean => x === undefined || x === null || (typeof x === 'string' && DATE.test(x))

const isCelebrated = (x: unknown): x is { goalDay?: string | null; openings?: unknown; mastered?: unknown; fullDay?: string | null } =>
  isObject(x) && isDateOrNull(x.goalDay) && isDateOrNull(x.fullDay)

/** A day with no more reviews than this is believed whatever the record holds: a very long day's practice. */
const BELIEVED_REVIEWS = 500
/** …or with no more than this many reviews for each move the record remembers (a line is drilled again and again). */
const BELIEVED_REVIEWS_PER_MOVE = 10
/** Bot games in a day that are believed. */
const BELIEVED_GAMES = 50

/**
 * Repairs day tallies an earlier merge inflated: it summed the browser's and the account's tallies on every
 * page load, so each day doubled each time (11 reviews read 45056 twelve loads later). Applied whenever a
 * record is read. Pure, idempotent, and a healthy record comes back as the very same object.
 *
 * The rule, per day:
 * - Reviews above the believed ceiling (500, or 10 for each move the record remembers, whichever is larger)
 *   cannot have happened: the stored number then says nothing but "inflated", and the true one is lost (the
 *   record keeps no review history, only each move's last review). It is recounted from what the record does
 *   know, the moves last reviewed on that date, and never set below the day's goal: that count is a lower
 *   bound (a move reviewed again later no longer counts for the earlier day), and a day that read as met must
 *   stay met, so no streak breaks. Its punishes are recounted the same way (the punishing moves last reviewed
 *   that day), at least 1 and at most the reviews.
 * - Bot games above 50 are recounted from the bot games the record holds for that date, at least 1.
 * A count that was 1 or more stays 1 or more, so a full day stays full. Days inside the ceilings are left as
 * they are, inflated or not: nothing in the record can tell.
 */
export function repairTallies(p: Progress): Progress {
  const ceiling = Math.max(BELIEVED_REVIEWS, BELIEVED_REVIEWS_PER_MOVE * Object.keys(p.moves).length)
  const impossible = ([, d]: [string, DayTally]) => d.reviews > ceiling || (d.games ?? 0) > BELIEVED_GAMES
  if (!Object.entries(p.days).some(impossible)) return p
  const punishKeys = new Set(Object.values(p.openingIndex).flatMap((entry) => entry.punishes))
  const reviewedOn = new Map<string, { moves: number; punishes: number }>()
  for (const [key, memory] of Object.entries(p.moves)) {
    const date = localDate(memory.last)
    const seen = reviewedOn.get(date) ?? { moves: 0, punishes: 0 }
    reviewedOn.set(date, { moves: seen.moves + 1, punishes: seen.punishes + (punishKeys.has(key) ? 1 : 0) })
  }
  const days: Record<string, DayTally> = {}
  let repaired = false
  for (const [date, tally] of Object.entries(p.days)) {
    let { reviews, punishes = 0, games = 0 } = tally
    if (reviews > ceiling) {
      const seen = reviewedOn.get(date) ?? { moves: 0, punishes: 0 }
      reviews = Math.max(seen.moves, tally.goal)
      if (punishes > 0) punishes = Math.min(reviews, Math.max(1, seen.punishes))
    }
    if (games > BELIEVED_GAMES) {
      games = Math.max(1, Object.values(p.games).filter((g) => g.source === 'bot' && localDate(g.playedAt) === date).length)
    }
    // A day whose recount equals what it held (more than 50 bot games really stored for it) is left as it is.
    const same = reviews === tally.reviews && punishes === (tally.punishes ?? 0) && games === (tally.games ?? 0)
    days[date] = same ? tally : { reviews, goal: tally.goal, ...(punishes > 0 ? { punishes } : {}), ...(games > 0 ? { games } : {}) }
    repaired ||= !same
  }
  return repaired ? { ...p, days } : p
}

/**
 * The stored record (`null`: nothing stored yet), of any era. Unparseable JSON, an unknown version or a damaged
 * move map start fresh (overwritten on the next save), as do damaged tallies, goal, celebration dates, accounts
 * or games; a damaged chapter pick is dropped alone. Parts added after a record was saved take their defaults. Inflated day tallies are repaired
 * (`repairTallies`).
 *
 * A level id never rejects the record (one-tree spec "Progress carried over"; ADR 0008). The old level-keyed
 * fields (the index and punish index at any ids, a `legacy` hold's, the mastery celebrations) only name
 * openings, which go into `rebuild` (the pass in Root re-indexes them from the one tree); damaged, they are
 * ignored. The `level` and `legacy` fields are dropped, and a game's level field is ignored whatever it holds.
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
    days = fresh.days,
    goal = fresh.goal,
    celebrated = fresh.celebrated,
    lichess = fresh.lichess,
    chesscom = fresh.chesscom,
    games = fresh.games,
  } = x
  if (!isObject(moves) || !Object.values(moves).every(isMemory)) return fresh
  if (!isDays(days) || !isGoal(goal) || !isCelebrated(celebrated)) return fresh
  if (!isLichess(lichess) || !isLichess(chesscom) || !isGames(games)) return fresh
  const { index, damaged } = readOpeningIndex(x.openingIndex)
  const chapters = readChapters(x.chapters)
  const held = isObject(x.legacy) ? x.legacy : {}
  const rebuild = [
    ...new Set([
      ...(isStrings(x.rebuild) ? x.rebuild : []),
      ...damaged,
      ...namedIn(x.index),
      ...namedIn(x.punishIndex),
      ...namedIn(held.index),
      ...namedIn(held.punishIndex),
      ...namedIn(celebrated.mastered),
    ]),
  ]
  return repairTallies({
    version: 1,
    moves: moves as Progress['moves'],
    openingIndex: index,
    ...(rebuild.length > 0 ? { rebuild } : {}),
    days: days as Progress['days'],
    goal,
    celebrated: {
      goalDay: celebrated.goalDay ?? null,
      openings: isStrings(celebrated.openings) ? [...new Set(celebrated.openings)] : [],
      fullDay: celebrated.fullDay ?? null,
    },
    lichess,
    chesscom,
    games: Object.fromEntries(Object.entries(games).map(([id, g]) => [id, withoutLevel(g)])),
    ...(Object.keys(chapters).length > 0 ? { chapters } : {}),
  })
}
