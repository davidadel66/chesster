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
    default:
      return Promise.reject(new Error(`No data loader for opening "${id}"`))
  }
}

async function load(id: OpeningId): Promise<OpeningData> {
  const config = openingById(id)
  if (!config || !AVAILABLE.includes(id)) throw new Error(`Opening "${id}" is not available`)
  const [tree, evals, notes] = await importFiles(id)
  return { config, tree: tree.default, evals: evals.default, notes: notes.default }
}

const cache = new Map<string, Promise<OpeningData>>()

/**
 * Lazily loads an AVAILABLE opening's data; the promise is cached per id (so React's `use()` sees the same
 * promise on every render). Unknown or unavailable ids reject, and aren't cached.
 */
export function loadOpening(id: OpeningId): Promise<OpeningData> {
  const cached = cache.get(id)
  if (cached) return cached
  const promise = load(id)
  if (AVAILABLE.includes(id)) cache.set(id, promise)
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
