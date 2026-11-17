import type { DayTally, GameSummary, OpeningIndex, Progress } from './progress'

/**
 * Merging two progress records (profiles spec, ticket 01): the browser's and the account's, on sign-in.
 * Per move the later review wins; days are summed per date; opening indexes, rebuild lists, celebrated openings and games are unioned; the goal and the
 * accounts come from the account's record; celebration dates take the later. Pure.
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
    const punishes = (theirs.punishes ?? 0) + (tally.punishes ?? 0)
    const games = (theirs.games ?? 0) + (tally.games ?? 0)
    days[date] = {
      reviews: theirs.reviews + tally.reviews,
      goal: theirs.goal,
      ...(punishes > 0 ? { punishes } : {}),
      ...(games > 0 ? { games } : {}),
    }
  }
  const rebuild = union(remote.rebuild ?? [], local.rebuild ?? [])
  const games: Record<string, GameSummary> = { ...local.games, ...remote.games }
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
  }
}
