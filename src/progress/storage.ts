import { emptyProgress, parseProgress, serializeProgress } from './progress'
import type { Progress } from './progress'

/** The one browser storage key that holds progress (the record as JSON). Keeps the pre-rename `chess-tree:` prefix so nobody loses progress. */
const KEY = 'chess-tree:progress'

export interface LoadedProgress {
  progress: Progress
  /** False when browser storage can't be used (private window, blocked site data): progress then lives in memory. */
  persisted: boolean
}

/**
 * Reads the record once, at startup. Every access is guarded: if storage throws on read or on a probe write,
 * progress starts fresh in memory and `persisted` is false. A damaged or unknown record starts fresh too.
 */
export function loadProgress(): LoadedProgress {
  try {
    const storage = window.localStorage
    const text = storage.getItem(KEY)
    // Some browsers read fine but refuse every write (e.g. a zero quota), so probe one.
    storage.setItem(`${KEY}:probe`, '1')
    storage.removeItem(`${KEY}:probe`)
    return { progress: parseProgress(text), persisted: true }
  } catch {
    return { progress: emptyProgress(), persisted: false }
  }
}

/** Saves the record; false if storage refused it (the app's state then remains the only copy). */
export function saveProgress(p: Progress): boolean {
  try {
    window.localStorage.setItem(KEY, serializeProgress(p))
    return true
  } catch {
    return false
  }
}
