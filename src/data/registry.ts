import { createContext, useContext } from 'react'
import { AVAILABLE, openingById } from '../openings'
import type { OpeningConfig, OpeningId } from '../openings'
import type { EvalTable, NoteTable, OpeningTree } from '../tree/types'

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
    case 'italian-black':
      return Promise.all([
        import('./italian-black.tree.json'),
        import('./italian-black.evals.json'),
        import('./italian-black.notes.json'),
      ])
    case 'ruy-lopez-black':
      return Promise.all([
        import('./ruy-lopez-black.tree.json'),
        import('./ruy-lopez-black.evals.json'),
        import('./ruy-lopez-black.notes.json'),
      ])
    case 'scotch-black':
      return Promise.all([
        import('./scotch-black.tree.json'),
        import('./scotch-black.evals.json'),
        import('./scotch-black.notes.json'),
      ])
    case 'london-black':
      return Promise.all([
        import('./london-black.tree.json'),
        import('./london-black.evals.json'),
        import('./london-black.notes.json'),
      ])
    case 'queens-gambit-black':
      return Promise.all([
        import('./queens-gambit-black.tree.json'),
        import('./queens-gambit-black.evals.json'),
        import('./queens-gambit-black.notes.json'),
      ])
    default:
      return Promise.reject(new Error(`No data loader for opening "${id}"`))
  }
}

let importer = importFiles

async function load(id: OpeningId): Promise<OpeningData> {
  const config = openingById(id)
  if (!config || !AVAILABLE.includes(id)) throw new Error(`Opening "${id}" is not available`)
  const [tree, evals, notes] = await importer(id)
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

/** The current opening's study data, provided by `LearnRoute`. */
export const OpeningDataContext = createContext<OpeningData | null>(null)

/** The current opening's data; throws outside an `OpeningDataContext` provider. */
export function useOpeningData(): OpeningData {
  const data = useContext(OpeningDataContext)
  if (!data) throw new Error('useOpeningData() needs an OpeningDataContext provider')
  return data
}
