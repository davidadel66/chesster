export type OpeningId =
  | 'italian'
  | 'ruy-lopez'
  | 'scotch'
  | 'london'
  | 'queens-gambit'
  | 'italian-black'
  | 'ruy-lopez-black'
  | 'scotch-black'
  | 'london-black'
  | 'queens-gambit-black'
/** The colour you play in an opening (CONTEXT.md "Side"). */
export type Side = 'white' | 'black'
export interface OpeningConfig {
  id: OpeningId
  name: string
  learner: Side
  trunk: string[] // standard UCI from the initial position; legal, and it must branch (if you're to move after it, the root carries your first move)
  blurb: string // one plain sentence (≤ 120 chars) for the gallery
  params?: Partial<TreeParams> // overrides of the shared TREE_PARAMS for this opening's tree; read them via treeParams()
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

// The same five openings as Black: same name and trunk, side Black. Every trunk ends on White's move, so each
// level's root carries your first move after it, picked per level (CONTEXT.md "Your move").
export const ITALIAN_BLACK: OpeningConfig = {
  ...ITALIAN,
  id: 'italian-black',
  learner: 'black',
  blurb: "Develop as fast as White does, guard f7 and strike back in the center before the bishop's pressure tells.",
}
export const RUY_LOPEZ_BLACK: OpeningConfig = {
  ...RUY_LOPEZ,
  id: 'ruy-lopez-black',
  learner: 'black',
  blurb: "Keep e5 standing against the pin's slow pressure, finish developing and wait for the moment to break free.",
}
export const SCOTCH_BLACK: OpeningConfig = {
  ...SCOTCH,
  id: 'scotch-black',
  learner: 'black',
  blurb: "Use White's early center trade to develop with tempo, hitting the knight on d4 and pressing on e4.",
}
export const LONDON_BLACK: OpeningConfig = {
  ...LONDON,
  id: 'london-black',
  learner: 'black',
  blurb: "Fight White's fixed setup early, before the pawn triangle and the bishop on f4 settle into place.",
}
export const QUEENS_GAMBIT_BLACK: OpeningConfig = {
  ...QUEENS_GAMBIT,
  id: 'queens-gambit-black',
  learner: 'black',
  blurb: 'Hold the center against the c-pawn offer, develop calmly and free your game with a well-timed pawn break.',
}

/** The catalogue: the White five, then the Black five. */
export const OPENINGS: OpeningConfig[] = [
  ITALIAN,
  RUY_LOPEZ,
  SCOTCH,
  LONDON,
  QUEENS_GAMBIT,
  ITALIAN_BLACK,
  RUY_LOPEZ_BLACK,
  SCOTCH_BLACK,
  LONDON_BLACK,
  QUEENS_GAMBIT_BLACK,
]

/** The config with this id, or undefined (own-property lookup only, so `constructor` etc. are unknown). */
export function openingById(id: string): OpeningConfig | undefined {
  return OPENINGS.find((o) => o.id === id)
}

/**
 * Openings whose tree, evals AND notes files all exist in `src/data/`; edited by hand as data lands.
 * Lives here (not in `src/data/registry.ts`) so scripts and e2e can import it without the JSON loaders.
 */
export const AVAILABLE: OpeningId[] = [
  'italian',
  'ruy-lopez',
  'scotch',
  'london',
  'queens-gambit',
  'italian-black',
  'ruy-lopez-black',
  'scotch-black',
  'london-black',
  'queens-gambit-black',
]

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

/** The parameters an opening's tree is built with: the shared TREE_PARAMS plus the opening's own overrides. */
export function treeParams(opening: Pick<OpeningConfig, 'params'>): TreeParams {
  return { ...TREE_PARAMS, ...opening.params }
}
