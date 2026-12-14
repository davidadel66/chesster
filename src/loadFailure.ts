/**
 * Code or data that didn't arrive: a chunk that failed to load, or a stale one after a redeploy. The error
 * boundary offers Retry (a page reload) for these, and its render fallback for any other error.
 */
export class LoadFailure extends Error {
  constructor(message: string, cause: unknown) {
    super(message, { cause })
    this.name = 'LoadFailure'
  }
}

/**
 * A page's chunk, loaded by `load`; when it doesn't arrive, a LoadFailure saying what didn't ("Couldn't load {what}",
 * for the console: the boundary's line says "this page").
 */
export function pageChunk<T>(load: () => Promise<T>, what: string): () => Promise<T> {
  return () =>
    load().catch((cause: unknown) => {
      throw new LoadFailure(`Couldn't load ${what}`, cause)
    })
}
