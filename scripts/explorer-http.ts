import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ExplorerClient, ExplorerPosition } from '../src/tree/types'

type Fetch = (url: string, init: { headers: Record<string, string> }) => Promise<Response>

/** The Lichess client every data script shares: one token, one throttle, one cache directory. */
export interface CachedGetOptions {
  token: string
  fetch?: Fetch // default globalThis.fetch
  sleep?: (ms: number) => Promise<void> // default setTimeout promise
  now?: () => number // default Date.now
  cacheDir?: string | null // default null (no cache)
  minIntervalMs?: number // default 3100 (the explorer allows about 20 requests a minute)
  retryWaitMs?: number // default 61000
  maxAttempts?: number // default 5
  /** What the errors call the service (default "Explorer"). */
  service?: string
  /** Told before each wait after a 429, with the attempt that was refused. */
  onRateLimit?: (attempt: number) => void
}

/** How a body is asked for, cached and read. */
export interface BodyReader<T> {
  accept: string
  /** The cache file's extension (`.json`, `.pgn`). */
  ext: string
  /** What a body must hold, for the malformed-200 error. */
  expected: string
  /** The body read, or undefined when it isn't what's expected (a cached one is then a miss; a 200 is an error). */
  parse: (text: string) => T | undefined
}

export interface CachedBody<T> {
  body: T
  cached: boolean
}

/** A GET of `url` read by `reader`: from the cache when a readable body is there, else over the throttle. */
export type CachedGet = <T>(url: string, reader: BodyReader<T>) => Promise<CachedBody<T>>

export interface HttpExplorerOptions extends Omit<CachedGetOptions, 'service'> {
  speeds: string[]
  onRequest?: (info: { play: string[]; cached: boolean }) => void
}

const EXPLORER = 'https://explorer.lichess.org/lichess'

export function explorerUrl(play: string[], ratings: number[], speeds: string[]): string {
  const params = new URLSearchParams({
    variant: 'standard',
    speeds: speeds.join(','),
    ratings: ratings.join(','),
    moves: '12',
    topGames: '0',
    recentGames: '0',
    play: play.join(','),
  })
  return `${EXPLORER}?${params}`
}

/** A JSON body, or undefined when it doesn't parse. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** Minimal shape check: numeric white/draws/black and a `moves` array (what buildTree relies on). */
function isExplorerPosition(body: unknown): body is ExplorerPosition {
  if (typeof body !== 'object' || body === null) return false
  const b = body as Record<string, unknown>
  return Array.isArray(b.moves) && ['white', 'draws', 'black'].every((k) => typeof b[k] === 'number')
}

const POSITION: BodyReader<ExplorerPosition> = {
  accept: 'application/json',
  ext: '.json',
  expected: 'numeric white/draws/black and a moves array',
  parse: (text) => {
    const body = parseJson(text)
    return isExplorerPosition(body) ? body : undefined
  },
}

/** The body as `reader` reads it; undefined when it rejects it, or throws. */
function readBody<T>(text: string, reader: BodyReader<T>): T | undefined {
  try {
    return reader.parse(text)
  } catch {
    return undefined
  }
}

/** The cached body, or undefined on a miss (missing, unreadable or rejected by the reader). */
async function readCache<T>(file: string, reader: BodyReader<T>): Promise<T | undefined> {
  try {
    return readBody(await readFile(file, 'utf8'), reader)
  } catch {
    return undefined
  }
}

/**
 * The Lichess client under `createHttpExplorer` and `build-masters`: bearer auth; serial requests at most one a
 * `minIntervalMs`, measured from the start of the last one (cache hits don't count); a 429 waits `retryWaitMs`
 * and tries again, up to `maxAttempts`; a 200 the reader accepts is cached as it came, under
 * `<cacheDir>/<sha1(url)><ext>`.
 */
export function createCachedGet(opts: CachedGetOptions): CachedGet {
  const {
    token,
    fetch = (url, init) => globalThis.fetch(url, init),
    sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
    cacheDir = null,
    minIntervalMs = 3100,
    retryWaitMs = 61000,
    maxAttempts = 5,
    service = 'Explorer',
    onRateLimit,
  } = opts
  let lastRequestStart: number | null = null

  return async <T>(url: string, reader: BodyReader<T>): Promise<CachedBody<T>> => {
    const file = cacheDir === null ? null : join(cacheDir, `${createHash('sha1').update(url).digest('hex')}${reader.ext}`)

    if (file !== null) {
      const hit = await readCache(file, reader)
      if (hit !== undefined) return { body: hit, cached: true }
    }

    for (let attempt = 1; ; attempt++) {
      if (lastRequestStart !== null) {
        const wait = minIntervalMs - (now() - lastRequestStart)
        if (wait > 0) await sleep(wait)
      }
      lastRequestStart = now()
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: reader.accept } })

      if (res.status === 200) {
        const text = await res.text()
        const body = readBody(text, reader)
        if (body === undefined) throw new Error(`${service} returned a malformed 200 response (expected ${reader.expected})`)
        if (file !== null) {
          await mkdir(dirname(file), { recursive: true })
          await writeFile(`${file}.tmp`, text)
          await rename(`${file}.tmp`, file)
        }
        return { body, cached: false }
      }
      if (res.status === 401) {
        throw new Error(`${service} returned 401 — LICHESS_API_KEY missing or invalid`)
      }
      if (res.status === 429) {
        if (attempt < maxAttempts) {
          onRateLimit?.(attempt)
          await sleep(retryWaitMs)
          continue
        }
        throw new Error(`${service} rate limited (429) after ${maxAttempts} attempts`)
      }
      throw new Error(`${service} returned ${res.status}`)
    }
  }
}

export function createHttpExplorer(opts: HttpExplorerOptions): ExplorerClient {
  const { speeds, onRequest, ...client } = opts
  const get = createCachedGet(client)

  return {
    async position(play, ratings) {
      const { body, cached } = await get(explorerUrl(play, ratings, speeds), POSITION)
      onRequest?.({ play, cached })
      return body
    },
  }
}
