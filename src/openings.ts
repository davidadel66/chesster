export type OpeningId = 'italian' | 'ruy-lopez' | 'scotch' | 'london' | 'queens-gambit'
/** The colour you play in an opening (CONTEXT.md "Side"). */
export type Side = 'white' | 'black'
export interface OpeningConfig {
  id: OpeningId
  name: string
  learner: Side
  trunk: string[] // standard UCI from the initial position; odd length, so it ends on White's move
  blurb: string // one plain sentence (≤ 120 chars) for the gallery
}
export const ITALIAN: OpeningConfig = {
  id: 'italian',
  name: 'Italian Game',
  learner: 'white',
  trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'],
  blurb: "Develop fast and aim the bishop at f7, Black's weakest square.",
}
export const RUY_LOPEZ: OpeningConfig = {
  id: 'ruy-lopez',
  name: 'Ruy Lopez',
  learner: 'white',
  trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'],
  blurb: 'Pressure the knight that guards e5 and squeeze Black with a slow, lasting initiative.',
}
export const SCOTCH: OpeningConfig = {
  id: 'scotch',
  name: 'Scotch Game',
  learner: 'white',
  trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4'], // past 3…exd4 (~90% at 1800+), the real branch point
  blurb: 'Strike the center with d4, take back with the knight and play for fast, active development.',
}
export const LONDON: OpeningConfig = {
  id: 'london',
  name: 'London System',
  learner: 'white',
  trunk: ['d2d4', 'd7d5', 'c1f4'],
  blurb: 'Get the bishop out to f4, build a solid pawn triangle and play the same setup against almost anything.',
}
export const QUEENS_GAMBIT: OpeningConfig = {
  id: 'queens-gambit',
  name: "Queen's Gambit",
  learner: 'white',
  trunk: ['d2d4', 'd7d5', 'c2c4'],
  blurb: "Offer the c-pawn to pull Black's d-pawn away and claim the center.",
}
export const OPENINGS: OpeningConfig[] = [ITALIAN, RUY_LOPEZ, SCOTCH, LONDON, QUEENS_GAMBIT]

/** The config with this id, or undefined (own-property lookup only, so `constructor` etc. are unknown). */
export function openingById(id: string): OpeningConfig | undefined {
  return OPENINGS.find((o) => o.id === id)
}

/**
 * Openings whose tree, evals AND notes files all exist in `src/data/`; edited by hand as data lands.
 * Lives here (not in `src/data/registry.ts`) so scripts and e2e can import it without the JSON loaders.
 */
export const AVAILABLE: OpeningId[] = ['italian', 'ruy-lopez', 'scotch', 'london', 'queens-gambit']

export type BandId = 'u1400' | '1400-1800' | '1800plus'
export interface BandConfig {
  id: BandId
  label: string
  ratings: number[]
}
export const BANDS: BandConfig[] = [
  { id: 'u1400', label: 'Under 1400', ratings: [0, 1000, 1200] },
  { id: '1400-1800', label: '1400–1800', ratings: [1400, 1600] },
  { id: '1800plus', label: '1800+', ratings: [1800, 2000, 2200, 2500] },
]
export const DEFAULT_BAND: BandId = '1400-1800'
export const SPEEDS = ['blitz', 'rapid', 'classical']

export interface TreeParams {
  minShare: number
  maxChildren: number
  minPathShare: number
  minGames: number
  maxDepth: number
  minLearnerScore: number
  minLearnerShare: number // your move must be played in at least this share of the position's games (ADR 0001)
  maxLearnerLoss: number // centipawns: veto the usual pick for your move when a candidate scores at least this much better
  minCandidateShare: number // moves below this share of the position's games are never engine candidates for your move
}
export const TREE_PARAMS: TreeParams = {
  minShare: 0.05,
  maxChildren: 5,
  minPathShare: 0.05,
  minGames: 300,
  maxDepth: 6,
  minLearnerScore: 0.45,
  minLearnerShare: 0.05,
  maxLearnerLoss: 100,
  minCandidateShare: 0.02,
}
