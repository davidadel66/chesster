import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ExplorerClient, ExplorerPosition } from '../src/tree/types'

export interface HttpExplorerOptions {
  token: string
  speeds: string[]
  fetch?: (url: string, init: { headers: Record<string, string> }) => Promise<Response> // default globalThis.fetch
  sleep?: (ms: number) => Promise<void> // default setTimeout promise
  now?: () => number // default Date.now
  cacheDir?: string | null // default null (no cache)
  minIntervalMs?: number // default 3100
  retryWaitMs?: number // default 61000
  maxAttempts?: number // default 5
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

/** Minimal shape check: numeric white/draws/black and a `moves` array (what buildBandTree relies on). */
function isExplorerPosition(body: unknown): body is ExplorerPosition {
  if (typeof body !== 'object' || body === null) return false
  const b = body as Record<string, unknown>
  return Array.isArray(b.moves) && ['white', 'draws', 'black'].every((k) => typeof b[k] === 'number')
}

/** Returns the cached body, or undefined on a miss (missing, unparseable or malformed file). */
async function readCache(file: string): Promise<ExplorerPosition | undefined> {
  try {
    const body: unknown = JSON.parse(await readFile(file, 'utf8'))
    return isExplorerPosition(body) ? body : undefined
  } catch {
    return undefined
  }
}

export function createHttpExplorer(opts: HttpExplorerOptions): ExplorerClient {
  const {
    token,
    speeds,
    fetch = (url, init) => globalThis.fetch(url, init),
    sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
    cacheDir = null,
    minIntervalMs = 3100,
    retryWaitMs = 61000,
    maxAttempts = 5,
    onRequest,
  } = opts
  let lastRequestStart: number | null = null

  return {
    async position(play, ratings) {
      const url = explorerUrl(play, ratings, speeds)
      const file = cacheDir === null ? null : join(cacheDir, `${createHash('sha1').update(url).digest('hex')}.json`)

      if (file !== null) {
        const hit = await readCache(file)
        if (hit !== undefined) {
          onRequest?.({ play, cached: true })
          return hit
        }
      }

      for (let attempt = 1; ; attempt++) {
        if (lastRequestStart !== null) {
          const wait = minIntervalMs - (now() - lastRequestStart)
          if (wait > 0) await sleep(wait)
        }
        lastRequestStart = now()
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })

        if (res.status === 200) {
          const body: unknown = await res.json()
          if (!isExplorerPosition(body)) {
            throw new Error('Explorer returned a malformed 200 response (expected numeric white/draws/black and a moves array)')
          }
          if (file !== null) {
            await mkdir(dirname(file), { recursive: true })
            await writeFile(`${file}.tmp`, JSON.stringify(body))
            await rename(`${file}.tmp`, file)
          }
          onRequest?.({ play, cached: false })
          return body
        }
        if (res.status === 401) {
          throw new Error('Explorer returned 401 — LICHESS_API_KEY missing or invalid')
        }
        if (res.status === 429) {
          if (attempt < maxAttempts) {
            await sleep(retryWaitMs)
            continue
          }
          throw new Error(`Explorer rate limited (429) after ${maxAttempts} attempts`)
        }
        throw new Error(`Explorer returned ${res.status}`)
      }
    },
  }
}
