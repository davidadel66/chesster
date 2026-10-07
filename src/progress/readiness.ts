import type { BandId } from '../openings'
import { gamesFor, isStarted, mastery, punishMastery } from './progress'
import type { Progress } from './progress'

/**
 * CONTEXT.md "Readiness" (gamification spec "Readiness and a fuller day"): one 0–100 score per opening and
 * level that says whether you can play it. Three parts, each a share in [0, 1]: your Known share of the
 * taught moves (weight 50), of the punishes (25; left out when the level has none), and your out-of-book
 * accuracy over the last five bot games there (25; left out without any). The score is the weighted mean
 * over the parts present, rounded; null when the level was never practised ("Not started"). Pure.
 */
export const RECENT_GAMES = 5
/** An average loss of this many centipawns per move (or more) is accuracy 0; no loss is accuracy 1. */
export const ACCURACY_LOSS_CP = 150

export interface ReadinessParts {
  known: number // Known share of the taught moves
  punish: number | null // Known share of the punishes; null without any
  games: number | null // out-of-book accuracy over the recent bot games; null without any
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

/** Accuracy from an average centipawn loss: 1 − loss / ACCURACY_LOSS_CP, clamped to [0, 1]. */
export const accuracyOf = (avgLoss: number): number => clamp01(1 - avgLoss / ACCURACY_LOSS_CP)

export function readinessParts(p: Progress, openingId: string, bandId: BandId): ReadinessParts | null {
  if (!isStarted(p, openingId, bandId)) return null
  const taught = mastery(p, openingId, bandId)
  const punished = punishMastery(p, openingId, bandId)
  const opening = p.index[openingId] !== undefined ? openingId : null
  const side = opening === null ? null : Object.values(p.games).find((g) => g.openingId === openingId)?.side
  const recent = (side ? gamesFor(p, openingId, side) : [])
    .filter((g) => g.source === 'bot' && g.bandId === bandId && g.oobLoss !== undefined)
    .slice(0, RECENT_GAMES)
  const games =
    recent.length === 0 ? null : accuracyOf(recent.reduce((sum, g) => sum + (g.oobLoss ?? 0), 0) / recent.length)
  return {
    known: taught.total === 0 ? 0 : taught.known / taught.total,
    punish: punished.total === 0 ? null : punished.known / punished.total,
    games,
  }
}

const WEIGHTS = { known: 50, punish: 25, games: 25 } as const

export function readiness(p: Progress, openingId: string, bandId: BandId): number | null {
  const parts = readinessParts(p, openingId, bandId)
  if (parts === null) return null
  let sum = WEIGHTS.known * parts.known
  let weight: number = WEIGHTS.known
  if (parts.punish !== null) {
    sum += WEIGHTS.punish * parts.punish
    weight += WEIGHTS.punish
  }
  if (parts.games !== null) {
    sum += WEIGHTS.games * parts.games
    weight += WEIGHTS.games
  }
  return Math.round((100 * sum) / weight)
}
