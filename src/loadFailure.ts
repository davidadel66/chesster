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
