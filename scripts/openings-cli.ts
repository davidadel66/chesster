import { existsSync } from 'node:fs'
import { OPENINGS, openingById } from '../src/openings'
import type { OpeningConfig } from '../src/openings'

export type DataKind = 'tree' | 'evals' | 'notes' | 'masters'

/** `src/data/<id>.<kind>.json` — every opening's data path is derived from its id. */
export const dataPath = (id: string, kind: DataKind): string => `src/data/${id}.${kind}.json`

/**
 * The openings a script processes: the one named by the first CLI argument that doesn't start with `--`
 * (flags such as `--all` keep working), or, with no id, every OPENINGS entry passing `whenAll`.
 * An unknown id exits 1.
 */
export function selectOpenings(whenAll: (o: OpeningConfig) => boolean = () => true): OpeningConfig[] {
  const arg = process.argv.slice(2).find((a) => !a.startsWith('--'))
  if (arg === undefined) return OPENINGS.filter(whenAll)
  const opening = openingById(arg)
  if (!opening) {
    console.error(`Unknown opening "${arg}". Known: ${OPENINGS.map((o) => o.id).join(', ')}`)
    process.exit(1)
  }
  return [opening]
}

/** Openings for scripts that need a tree: the named one, or every opening whose tree file exists. */
export function selectOpeningsWithTree(): OpeningConfig[] {
  const selected = selectOpenings((o) => existsSync(dataPath(o.id, 'tree')))
  for (const o of selected) {
    if (!existsSync(dataPath(o.id, 'tree'))) {
      console.error(`No ${dataPath(o.id, 'tree')} — run npm run build-tree -- ${o.id} first`)
      process.exit(1)
    }
  }
  return selected
}
