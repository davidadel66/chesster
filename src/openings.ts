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
/** Both sides, White's first: the order every page lists them in. */
export const SIDES: readonly Side[] = ['white', 'black']
/** A side's name as the pages write it. */
export const SIDE_LABEL: Record<Side, string> = { white: 'White', black: 'Black' }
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

/** Whether the app has this opening (it is in `AVAILABLE`). */
export function isAvailable(id: string): id is OpeningId {
  return (AVAILABLE as string[]).includes(id)
}

/** One side's openings that are available (of `available`, `AVAILABLE` by default), in catalogue order. */
export function sideOpenings(side: Side, available: readonly string[] = AVAILABLE): OpeningConfig[] {
  return OPENINGS.filter((o) => o.learner === side && available.includes(o.id))
}

export const SPEEDS = ['blitz', 'rapid', 'classical']
/** Every Lichess explorer rating group: each opening's one tree pools them all (ADR 0008). */
export const TREE_RATINGS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]
/** The groups under 1400: the opponent's mistakes come from their games alone (ADR 0008 addendum). */
export const MISTAKE_RATINGS = [0, 1000, 1200]

export interface TreeParams {
  minShare: number
  maxChildren: number
  minPathShare: number
  minGames: number
  maxDepth: number
  minLearnerShare: number // a candidate for your move is played in at least this share of the position's games (ADR 0009)
  pickMargin: number // centipawns: of the candidates within this of the engine's best (inclusive), the most played is taught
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
  minLearnerShare: 0.05,
  pickMargin: 20,
  minMistakeShare: 0.02,
  minMistakeGain: 100,
  maxMistakes: 3,
}

/** The parameters an opening's tree is built with: the shared TREE_PARAMS plus the opening's own overrides. */
export function treeParams(opening: Pick<OpeningConfig, 'params'>): TreeParams {
  return { ...TREE_PARAMS, ...opening.params }
}
