import type { ChapterPick, DayTally, GameSummary, OpeningIndex, Progress } from './progress'

/**
 * Merging two progress records (profiles spec, ticket 01): the browser's and the account's, on sign-in.
 * Per move the later review wins; per date each day count is the larger of the two; opening indexes, rebuild lists, celebrated openings and games are unioned; the goal and the
 * accounts come from the account's record; celebration dates take the later, and so does each opening's chapter pick. Pure.
 *
 * The merge is idempotent: it runs on every page load while signed in, and its result is saved to both sides,
 * so merging a record with itself (or with one already merged in) must change nothing. That is why a day's
 * counts take the maximum and never the sum (summed, a day doubled on every load). The cost, accepted: a day
 * practised on two devices before either synced shows the busier device's counts, not their total.
 */
const laterDate = (a: string | null | undefined, b: string | null | undefined): string | null => {
  if (!a) return b ?? null
  if (!b) return a
  return a > b ? a : b
}

const union = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])]

/** Per opening, the remote's keys then the local's (deduplicated), moves and punishes alike. */
function unionIndex(local: Record<string, OpeningIndex>, remote: Record<string, OpeningIndex>): Record<string, OpeningIndex> {
  const out: Record<string, OpeningIndex> = {}
  for (const id of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    const r = Object.hasOwn(remote, id) ? remote[id] : { moves: [], punishes: [] }
    const l = Object.hasOwn(local, id) ? local[id] : { moves: [], punishes: [] }
    out[id] = { moves: union(r.moves, l.moves), punishes: union(r.punishes, l.punishes) }
  }
  return out
}

/** Per opening, the later pick (the account's on a tie); undefined when neither side picked any. */
function laterPicks(local: Progress['chapters'], remote: Progress['chapters']): Record<string, ChapterPick> | undefined {
  if (local === undefined && remote === undefined) return undefined
  const out: Record<string, ChapterPick> = { ...remote }
  for (const [id, pick] of Object.entries(local ?? {})) if (!Object.hasOwn(out, id) || pick.at > out[id].at) out[id] = pick
  return out
}

export function mergeProgress(local: Progress, remote: Progress | null): Progress {
  if (remote === null) return local
  const moves = { ...remote.moves }
  for (const [key, memory] of Object.entries(local.moves)) {
    const theirs = Object.hasOwn(moves, key) ? moves[key] : undefined
    if (theirs === undefined || memory.last > theirs.last) moves[key] = memory
  }
  const days: Record<string, DayTally> = { ...remote.days }
  for (const [date, tally] of Object.entries(local.days)) {
    const theirs = Object.hasOwn(days, date) ? days[date] : undefined
    if (theirs === undefined) {
      days[date] = tally
      continue
    }
    const punishes = Math.max(theirs.punishes ?? 0, tally.punishes ?? 0)
    const games = Math.max(theirs.games ?? 0, tally.games ?? 0)
    days[date] = {
      reviews: Math.max(theirs.reviews, tally.reviews),
      goal: theirs.goal,
      ...(punishes > 0 ? { punishes } : {}),
      ...(games > 0 ? { games } : {}),
    }
  }
  const rebuild = union(remote.rebuild ?? [], local.rebuild ?? [])
  const games: Record<string, GameSummary> = { ...local.games, ...remote.games }
  const chapters = laterPicks(local.chapters, remote.chapters)
  return {
    version: 1,
    moves,
    openingIndex: unionIndex(local.openingIndex, remote.openingIndex),
    ...(rebuild.length > 0 ? { rebuild } : {}),
    days,
    goal: remote.goal,
    celebrated: {
      goalDay: laterDate(local.celebrated.goalDay, remote.celebrated.goalDay),
      openings: union(remote.celebrated.openings, local.celebrated.openings),
      fullDay: laterDate(local.celebrated.fullDay, remote.celebrated.fullDay),
    },
    lichess: remote.lichess ?? local.lichess,
    chesscom: remote.chesscom ?? local.chesscom,
    games,
    ...(chapters !== undefined ? { chapters } : {}),
  }
}
