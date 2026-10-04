export interface OpeningConfig {
  id: string
  name: string
  learner: 'white'
  trunk: string[] // standard UCI from the initial position
}
export const ITALIAN: OpeningConfig = {
  id: 'italian',
  name: 'Italian Game',
  learner: 'white',
  trunk: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'],
}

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
  maxLearnerLoss: number // centipawns: veto the usual White pick when a candidate scores at least this much better
  minCandidateShare: number // White replies below this share of the position's games are never engine candidates
}
export const TREE_PARAMS: TreeParams = {
  minShare: 0.05,
  maxChildren: 5,
  minPathShare: 0.05,
  minGames: 300,
  maxDepth: 6,
  minLearnerScore: 0.45,
  maxLearnerLoss: 100,
  minCandidateShare: 0.02,
}
