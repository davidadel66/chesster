import type { Analysis } from '../tree/types'

/**
 * The analysis's position cache (game-analysis decisions, "Position cache"): book positions repeat across your
 * games, and each position is searched from a fresh `ucinewgame` at a fixed node limit, so its eval and best move
 * depend only on the position and the engine. The cache keeps them for the session (in memory only), keyed by
 * the engine id and the FEN, and shares a search under way between the pool's workers.
 */

/** The engine id and the FEN without its move number, which never changes a search (the fifty-move clock can, and stays). */
export function positionKey(engine: string, fen: string): string {
  return `${engine} ${fen.split(' ').slice(0, 5).join(' ')}`
}

/** A few hundred bytes a position (key, promise and answer), so the cap holds the cache near 10 MB; 255 games are about 17,000. */
export const POSITION_CACHE_CAP = 30_000

export interface PositionCache {
  /** The position's analysis from the cache, from a search under way, or from `search` (kept when it succeeds). */
  analyse(fen: string, search: () => Promise<Analysis>): Promise<Analysis>
  /** Positions answered without a search of their own, and those searched. */
  stats(): { hits: number; misses: number }
}

export function createPositionCache(engine: string, cap = POSITION_CACHE_CAP): PositionCache {
  // A Map keeps insertion order: re-inserting on a hit makes the first key the least recently used.
  const entries = new Map<string, Promise<Analysis>>()
  let hits = 0
  let misses = 0
  const searchInto = (key: string, search: () => Promise<Analysis>): Promise<Analysis> => {
    misses++
    const pending = search()
    entries.set(key, pending)
    while (entries.size > cap) entries.delete(entries.keys().next().value!)
    pending.catch(() => {
      if (entries.get(key) === pending) entries.delete(key)
    })
    return pending
  }
  return {
    analyse(fen, search) {
      const key = positionKey(engine, fen)
      const known = entries.get(key)
      if (!known) return searchInto(key, search)
      hits++
      entries.delete(key)
      entries.set(key, known)
      // A shared search that fails (its worker timed out or closed) is searched again by this worker, never by
      // another waiter's, so a worker only ever sees its own engine's errors.
      return known.catch(() => {
        hits--
        return searchInto(key, search)
      })
    },
    stats: () => ({ hits, misses }),
  }
}
