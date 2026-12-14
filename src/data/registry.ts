import { createContext, useContext } from 'react'
import { LoadFailure } from '../loadFailure'
import { AVAILABLE, openingById } from '../openings'
import type { OpeningConfig, OpeningId } from '../openings'
import type { EvalTable, MastersFile, NoteTable, OpeningTree } from '../tree/types'

export interface OpeningData {
  config: OpeningConfig
  tree: OpeningTree
  evals: EvalTable
  notes: NoteTable
}

type JsonModules = [{ default: OpeningTree }, { default: EvalTable }, { default: NoteTable }]

/** One explicit `import()` per file, so each opening's tree, evals and notes become their own chunks. */
function importFiles(id: OpeningId): Promise<JsonModules> {
  switch (id) {
    case 'italian':
      return Promise.all([import('./italian.tree.json'), import('./italian.evals.json'), import('./italian.notes.json')])
    case 'ruy-lopez':
      return Promise.all([
        import('./ruy-lopez.tree.json'),
        import('./ruy-lopez.evals.json'),
        import('./ruy-lopez.notes.json'),
      ])
    case 'scotch':
      return Promise.all([import('./scotch.tree.json'), import('./scotch.evals.json'), import('./scotch.notes.json')])
    case 'london':
      return Promise.all([import('./london.tree.json'), import('./london.evals.json'), import('./london.notes.json')])
    case 'queens-gambit':
      return Promise.all([
        import('./queens-gambit.tree.json'),
        import('./queens-gambit.evals.json'),
        import('./queens-gambit.notes.json'),
      ])
    case 'sicilian':
      return Promise.all([
        import('./sicilian.tree.json'),
        import('./sicilian.evals.json'),
        import('./sicilian.notes.json'),
      ])
    case 'french':
      return Promise.all([import('./french.tree.json'), import('./french.evals.json'), import('./french.notes.json')])
    case 'caro-kann':
      return Promise.all([
        import('./caro-kann.tree.json'),
        import('./caro-kann.evals.json'),
        import('./caro-kann.notes.json'),
      ])
    case 'kings-pawn':
      return Promise.all([
        import('./kings-pawn.tree.json'),
        import('./kings-pawn.evals.json'),
        import('./kings-pawn.notes.json'),
      ])
    case 'scandinavian':
      return Promise.all([
        import('./scandinavian.tree.json'),
        import('./scandinavian.evals.json'),
        import('./scandinavian.notes.json'),
      ])
    case 'queens-pawn':
      return Promise.all([
        import('./queens-pawn.tree.json'),
        import('./queens-pawn.evals.json'),
        import('./queens-pawn.notes.json'),
      ])
    case 'dutch':
      return Promise.all([
        import('./dutch.tree.json'),
        import('./dutch.evals.json'),
        import('./dutch.notes.json'),
      ])
    default:
      return Promise.reject(new Error(`No data loader for opening "${id}"`))
  }
}

let importer = importFiles

/**
 * An opening's files didn't arrive (a chunk that failed to load, or a stale one after a redeploy): the error
 * boundary shows "Couldn't load this opening." with Retry for this one, and its render fallback for anything else.
 */
export class OpeningLoadError extends LoadFailure {
  readonly openingId: OpeningId

  constructor(openingId: OpeningId, cause: unknown) {
    super(`Couldn't load the data of opening "${openingId}"`, cause)
    this.name = 'OpeningLoadError'
    this.openingId = openingId
  }
}

async function load(id: OpeningId): Promise<OpeningData> {
  const config = openingById(id)
  if (!config || !AVAILABLE.includes(id)) throw new Error(`Opening "${id}" is not available`)
  const [tree, evals, notes] = await importer(id).catch((cause: unknown) => {
    throw new OpeningLoadError(id, cause)
  })
  return { config, tree: tree.default, evals: evals.default, notes: notes.default }
}

const cache = new Map<string, Promise<OpeningData>>()

/**
 * Lazily loads an AVAILABLE opening's data; the promise is cached per id (so React's `use()` sees the same
 * promise on every render). Unknown or unavailable ids reject, and aren't cached. A failed load stays cached
 * too: `use()` must see the same rejected promise to reach the error boundary (a fresh promise per render
 * re-suspends in a loop), and the browser caches a failed chunk import anyway, so recovery is a page reload.
 */
export function loadOpening(id: OpeningId): Promise<OpeningData> {
  const cached = cache.get(id)
  if (cached) return cached
  const promise = load(id)
  if (AVAILABLE.includes(id)) cache.set(id, promise)
  return promise
}

/** Test seam: swaps the per-id file importer (`null` restores the real one) and clears the promise cache. */
export function __setImporterForTest(fn: ((id: OpeningId) => Promise<JsonModules>) | null): void {
  importer = fn ?? importFiles
  cache.clear()
}

/**
 * The openings with model games (ui-ux 25, ADR 0019), one explicit `import()` each, so each file is its own chunk,
 * apart from the opening's tree. An opening without a `<id>.masters.json` has no entry.
 */
const MASTERS: Partial<Record<OpeningId, () => Promise<{ default: MastersFile }>>> = {
  italian: () => import('./italian.masters.json'),
  'ruy-lopez': () => import('./ruy-lopez.masters.json'),
  scotch: () => import('./scotch.masters.json'),
  london: () => import('./london.masters.json'),
  'queens-gambit': () => import('./queens-gambit.masters.json'),
  'kings-pawn': () => import('./kings-pawn.masters.json'),
  sicilian: () => import('./sicilian.masters.json'),
  french: () => import('./french.masters.json'),
  'caro-kann': () => import('./caro-kann.masters.json'),
  scandinavian: () => import('./scandinavian.masters.json'),
  'queens-pawn': () => import('./queens-pawn.masters.json'),
  dutch: () => import('./dutch.masters.json'),
}

const mastersCache = new Map<OpeningId, Promise<MastersFile | null>>()

/**
 * An opening's model games, loaded lazily and apart from its tree; null when it has none. The promise is cached
 * per id (React's `use()` sees the same one on every render); a chunk that doesn't arrive rejects with an
 * `OpeningLoadError`, as the opening's own files do.
 */
export function loadMasters(id: OpeningId): Promise<MastersFile | null> {
  const cached = mastersCache.get(id)
  if (cached) return cached
  const load = MASTERS[id]
  const promise =
    load === undefined
      ? Promise.resolve(null)
      : load().then(
          (m) => m.default,
          (cause: unknown) => {
            throw new OpeningLoadError(id, cause)
          },
        )
  mastersCache.set(id, promise)
  return promise
}

/** The current opening's study data, provided by `LearnRoute`. */
export const OpeningDataContext = createContext<OpeningData | null>(null)

/** The current opening's data; throws outside an `OpeningDataContext` provider. */
export function useOpeningData(): OpeningData {
  const data = useContext(OpeningDataContext)
  if (!data) throw new Error('useOpeningData() needs an OpeningDataContext provider')
  return data
}
