import type { BandId } from '../openings'
import { legacyOrNone } from './progress'
import type { DayTally, GameSummary, Progress } from './progress'

/**
 * Merging two progress records (profiles spec, ticket 01): the browser's and the account's, on sign-in.
 * Per move the later review wins; days are summed per date; indexes and games are unioned; the goal and the
 * accounts come from the account's record; celebration dates take the later; the level you set comes from the
 * record that chose later (the account's on a tie), the Auto cache from the browser's; the entries held at a
 * retired level union like the index (ADR 0007). Pure.
 */
const laterDate = (a: string | null | undefined, b: string | null | undefined): string | null => {
  if (!a) return b ?? null
  if (!b) return a
  return a > b ? a : b
}

function unionIndex<L extends string>(
  local: Record<string, Partial<Record<L, string[]>>>,
  remote: Record<string, Partial<Record<L, string[]>>>,
): Record<string, Partial<Record<L, string[]>>> {
  const out: Record<string, Partial<Record<L, string[]>>> = {}
  for (const id of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    const levels: Partial<Record<L, string[]>> = {}
    const r = remote[id] ?? {}
    const l = local[id] ?? {}
    for (const band of new Set([...Object.keys(r), ...Object.keys(l)]) as Set<L>) {
      levels[band] = [...new Set([...(r[band] ?? []), ...(l[band] ?? [])])]
    }
    out[id] = levels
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
  const mastered: Record<string, BandId[]> = { ...remote.celebrated.mastered }
  for (const [id, levels] of Object.entries(local.celebrated.mastered)) {
    mastered[id] = [...new Set([...(mastered[id] ?? []), ...levels])]
  }
  const games: Record<string, GameSummary> = { ...local.games, ...remote.games }
  const localLevelWins = (local.level.setAt ?? -Infinity) > (remote.level.setAt ?? -Infinity)
  // The held retired-level entries (auto-level 06) union like the index; a held set level goes with the level that wins.
  const legacy = legacyOrNone({
    index: unionIndex(local.legacy?.index ?? {}, remote.legacy?.index ?? {}),
    punishIndex: unionIndex(local.legacy?.punishIndex ?? {}, remote.legacy?.punishIndex ?? {}),
    set: (localLevelWins ? local : remote).legacy?.set ?? null,
  })
  return {
    version: 1,
    moves,
    index: unionIndex(local.index, remote.index),
    punishIndex: unionIndex(local.punishIndex, remote.punishIndex),
    days,
    goal: remote.goal,
    celebrated: {
      goalDay: laterDate(local.celebrated.goalDay, remote.celebrated.goalDay),
      mastered,
      fullDay: laterDate(local.celebrated.fullDay, remote.celebrated.fullDay),
    },
    lichess: remote.lichess ?? local.lichess,
    chesscom: remote.chesscom ?? local.chesscom,
    games,
    level: { ...(localLevelWins ? local.level : remote.level), auto: local.level.auto },
    ...(legacy === undefined ? {} : { legacy }),
  }
}
