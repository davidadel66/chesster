export type OpeningId =
  | 'italian'
  | 'ruy-lopez'
  | 'scotch'
  | 'london'
  | 'queens-gambit'
  | 'kings-pawn'
  | 'sicilian'
  | 'french'
  | 'caro-kann'
  | 'scandinavian'
  | 'queens-pawn'
  | 'dutch'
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

// Black's own openings (ADR 0002): each is your answer to 1.e4 or 1.d4. The trunk ends on your move, so White is
// to move at the root and the tree branches straight away on White's tries. A 2% rarity cutoff (against White's 5%)
// lets their lines still reach about move 7.
const BLACK_PARAMS: Partial<TreeParams> = { minPathShare: 0.02 }
export const KINGS_PAWN: OpeningConfig = {
  id: 'kings-pawn',
  name: "King's Pawn Game",
  learner: 'black',
  trunk: ['e2e4', 'e7e5'],
  blurb: 'Meet e4 with a pawn of your own on e5 and fight for the center with quick, classical development.',
  params: BLACK_PARAMS,
}
export const SICILIAN: OpeningConfig = {
  id: 'sicilian',
  name: 'Sicilian Defense',
  learner: 'black',
  trunk: ['e2e4', 'c7c5'],
  blurb: 'Hit d4 from the side with the c-pawn, unbalance the game and play for the win from move one.',
  params: BLACK_PARAMS,
}
export const FRENCH: OpeningConfig = {
  id: 'french',
  name: 'French Defense',
  learner: 'black',
  trunk: ['e2e4', 'e7e6'],
  blurb: "Build a solid wall with e6 and d5, then strike at White's center with your c-pawn.",
  params: BLACK_PARAMS,
}
export const CARO_KANN: OpeningConfig = {
  id: 'caro-kann',
  name: 'Caro-Kann Defense',
  learner: 'black',
  trunk: ['e2e4', 'c7c6'],
  blurb: 'Back up d5 with the c-pawn, challenge e4 at once and keep a rock-solid pawn structure.',
  params: BLACK_PARAMS,
}
export const SCANDINAVIAN: OpeningConfig = {
  id: 'scandinavian',
  name: 'Scandinavian Defense',
  learner: 'black',
  trunk: ['e2e4', 'd7d5'],
  blurb: 'Challenge e4 on move one, open the center and bring your pieces out quickly.',
  params: BLACK_PARAMS,
}
export const QUEENS_PAWN: OpeningConfig = {
  id: 'queens-pawn',
  name: "Queen's Pawn Game",
  learner: 'black',
  trunk: ['d2d4', 'd7d5'],
  blurb: 'Meet d4 with a pawn on d5, hold the center and develop calmly against whatever setup White picks.',
  params: BLACK_PARAMS,
}
export const DUTCH: OpeningConfig = {
  id: 'dutch',
  name: 'Dutch Defense',
  learner: 'black',
  trunk: ['d2d4', 'f7f5'],
  blurb: "Grab e4 with the f-pawn and aim your pieces at White's king for a sharp, unbalanced fight.",
  params: BLACK_PARAMS,
}

/** The catalogue: the White five, then Black's own seven (the answers to 1.e4, then to 1.d4). */
export const OPENINGS: OpeningConfig[] = [
  ITALIAN,
  RUY_LOPEZ,
  SCOTCH,
  LONDON,
  QUEENS_GAMBIT,
  KINGS_PAWN,
  SICILIAN,
  FRENCH,
  CARO_KANN,
  SCANDINAVIAN,
  QUEENS_PAWN,
  DUTCH,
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
  'kings-pawn',
  'sicilian',
  'french',
  'caro-kann',
  'scandinavian',
  'queens-pawn',
  'dutch',
]

export type BandId = 'u1000' | '1000-1200' | '1200-1400' | '1400-1600' | '1600-1800' | '1800plus'
export interface BandConfig {
  id: BandId
  label: string
  ratings: number[] // the Lichess explorer rating groups the tree is built from
  min: number // the lowest Lichess rating in the level; its range runs to the next level's min (`bandForRating`)
  botRating: number // the bot's strength at this level (`strengthFor`) and the rating its games are summarised at (`ratingFor`)
}
/** The levels, lowest first (`bandForRating` relies on the order): the Lichess explorer's groups (ADR 0007). */
export const BANDS: BandConfig[] = [
  { id: 'u1000', label: 'Under 1000', ratings: [0], min: 0, botRating: 1000 },
  { id: '1000-1200', label: '1000–1200', ratings: [1000], min: 1000, botRating: 1100 },
  { id: '1200-1400', label: '1200–1400', ratings: [1200], min: 1200, botRating: 1300 },
  { id: '1400-1600', label: '1400–1600', ratings: [1400], min: 1400, botRating: 1500 },
  { id: '1600-1800', label: '1600–1800', ratings: [1600], min: 1600, botRating: 1700 },
  { id: '1800plus', label: '1800+', ratings: [1800, 2000, 2200, 2500], min: 1800, botRating: 2000 },
]
export const DEFAULT_BAND: BandId = '1000-1200' // no rating: the level most newcomers are at (auto-level spec)
/** A level's config by id; the default level's for an id no longer in `BANDS`. */
export const bandConfig = (id: BandId): BandConfig => BANDS.find((b) => b.id === id) ?? BANDS.find((b) => b.id === DEFAULT_BAND)!
/** The level the landing shows its tree and numbers at (a visitor has no level yet); its §01 layout is tuned to this tree. */
export const LANDING_BAND: BandId = '1400-1600'
export const SPEEDS = ['blitz', 'rapid', 'classical']

/** The three-level app's retired ids (phase 1), never written again but read for good (ADR 0007). */
export type LegacyBandId = 'u1400' | '1400-1800'
/** Each retired level's Lichess range, [from, to), and the level it reads as when yours lies outside it. */
export const LEGACY_BANDS: Readonly<Record<LegacyBandId, { range: readonly [number, number]; fallback: BandId }>> = {
  u1400: { range: [0, 1400], fallback: '1000-1200' },
  '1400-1800': { range: [1400, 1800], fallback: '1400-1600' },
}
export const isLegacyBand = (x: unknown): x is LegacyBandId => typeof x === 'string' && Object.hasOwn(LEGACY_BANDS, x)
/** A retired level as one of the six: `yourLevel` when it lies in the old range, else the old level's fallback. */
export function mapLegacy(id: LegacyBandId, yourLevel: BandId): BandId {
  const { range, fallback } = LEGACY_BANDS[id]
  const { min } = bandConfig(yourLevel)
  return min >= range[0] && min < range[1] ? yourLevel : fallback
}
/** A level as one of the six: a current id as it is, a retired one by `mapLegacy` (an old link's `band=`). */
export const resolveBand = (id: BandId | LegacyBandId, yourLevel: BandId): BandId => (isLegacyBand(id) ? mapLegacy(id, yourLevel) : id)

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
  minMistakeShare: number // an opponent move this common (and with minGames games), not a reply, is a mistake candidate
  minMistakeGain: number // centipawns: a candidate is a mistake when your best answer leaves you at least this much better
  maxMistakes: number // mistakes kept per position, most played first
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
  minMistakeShare: 0.02,
  minMistakeGain: 100,
  maxMistakes: 3,
}

/** The parameters an opening's tree is built with: the shared TREE_PARAMS plus the opening's own overrides. */
export function treeParams(opening: Pick<OpeningConfig, 'params'>): TreeParams {
  return { ...TREE_PARAMS, ...opening.params }
}
