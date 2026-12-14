import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion } from './motion'
import type { Side } from './openings'

export type Route =
  | { name: 'landing' }
  | { name: 'openings'; side: Side }
  | { name: 'learn'; openingId: string; node?: string; mode?: 'practice' }
  | { name: 'progress' }
  | { name: 'profile' }
  | { name: 'games'; query: string }
  | { name: 'credits' }
  /** The first run (ui-ux 18): pick a side, then (`side` set) one of its openings. */
  | { name: 'start'; side?: Side }

const LEARN = /^learn\/([a-z-]+)(?:\?(.*))?$/
const GAMES = /^games(?:\?(.*))?$/
const START = /^start(?:\?(.*))?$/

/**
 * Strips one leading `#`, then one leading `/`, then lowercases; exact segments only (a trailing slash is
 * the landing). `#/openings` is the gallery as White and `#/openings/black` as Black; `#/learn/<id>` is the
 * study app (`#/italian` is an alias); `#/progress` is the progress page; `#/credits` the credits page; `#/start` is the
 * first run (its side step, or with `?side=white|black` that side's openings). Ids aren't validated here — Root renders
 * NotFound for unknown ones.
 */
export function parseRoute(hash: string): Route {
  let rest = hash
  if (rest.startsWith('#')) rest = rest.slice(1)
  if (rest.startsWith('/')) rest = rest.slice(1)
  rest = rest.toLowerCase()
  if (rest === 'openings') return { name: 'openings', side: 'white' }
  if (rest === 'openings/black') return { name: 'openings', side: 'black' }
  if (rest === 'progress') return { name: 'progress' }
  if (rest === 'profile') return { name: 'profile' }
  if (rest === 'credits') return { name: 'credits' }
  // `#/games?range=1y&side=black…`: the Games page's filters (parsed by the page, `parseFilters`).
  const games = GAMES.exec(rest)
  if (games) return { name: 'games', query: games[1] ?? '' }
  // `#/start` asks your side, `#/start?side=black` shows that side's openings (the first run; Back goes between them).
  const start = START.exec(rest)
  if (start) {
    const side = new URLSearchParams(start[1] ?? '').get('side')
    return side === 'white' || side === 'black' ? { name: 'start', side } : { name: 'start' }
  }
  if (rest === 'italian') return { name: 'learn', openingId: 'italian' }
  const learn = LEARN.exec(rest)
  if (learn) {
    const route: Route = { name: 'learn', openingId: learn[1] }
    // `?node=<node id>` opens the study app on that line (a hotspot's link from your games). An old link's
    // `band=<level>` is ignored, whatever its value (there are no levels; ADR 0008).
    const params = new URLSearchParams(learn[2] ?? '')
    const node = params.get('node')
    if (node) route.node = node
    // `?mode=practice` starts the study app in Practice (a Practise link); without it, Explore as ever.
    if (params.get('mode') === 'practice') route.mode = 'practice'
    return route
  }
  return { name: 'landing' }
}

/** The study app's hash for an opening, optionally opened on a node, and in Practice (`mode`). */
export function learnHash(openingId: string, at?: { node: string }, mode?: 'practice'): string {
  const query = [...(at ? [`node=${at.node}`] : []), ...(mode ? [`mode=${mode}`] : [])]
  return query.length > 0 ? `#/learn/${openingId}?${query.join('&')}` : `#/learn/${openingId}`
}

/** The Games page's hash with its filters' query ('' for the defaults). */
export function gamesHash(query: string): string {
  return query ? `#/games?${query}` : '#/games'
}

/** The first run's hash: the side step, or with a side that side's openings. */
export function startHash(side?: Side): string {
  return side ? `#/start?side=${side}` : '#/start'
}

/** The gallery's hash for a side: `#/openings` (White) or `#/openings/black`. */
export function openingsHash(side: Side): string {
  return side === 'black' ? '#/openings/black' : '#/openings'
}

// The route React renders. It changes only inside the hashchange listener, so during a view transition
// the old route stays the snapshot until the transition's callback swaps it in.
let currentHash: string | null = null
let current: Route = { name: 'landing' }
let latest: Route = current // the newest route, already set while its transition is still pending
const listeners = new Set<() => void>()

/** Re-reads `location.hash` (initial render, or a change that landed before anything subscribed). */
function syncFromLocation(): void {
  if (location.hash === currentHash) return
  currentHash = location.hash
  current = latest = parseRoute(currentHash)
}

const sameRoute = (a: Route, b: Route): boolean => {
  if (a.name === 'learn') return b.name === 'learn' && a.openingId === b.openingId && a.node === b.node && a.mode === b.mode
  if (a.name === 'openings') return b.name === 'openings' && a.side === b.side
  if (a.name === 'games') return b.name === 'games' && a.query === b.query
  if (a.name === 'start') return b.name === 'start' && a.side === b.side
  return a.name === b.name
}

const notify = () => {
  for (const l of listeners) l()
}

function onHashChange(): void {
  const hash = location.hash
  const next = parseRoute(hash)
  // Against `latest`, not `current`: A → B → A in quick succession must still end on A.
  if (sameRoute(next, latest)) {
    currentHash = hash // e.g. #/italian ↔ #/learn/italian: the same page, so no transition and no scroll
    return
  }
  // A filter changed on the Games page already shown (no transition pending): the same page, so no transition and no scroll.
  const filterChange = next.name === 'games' && latest.name === 'games' && current === latest
  latest = next
  if (filterChange) {
    currentHash = hash
    current = next
    notify()
    return
  }
  const commit = () => {
    currentHash = hash
    current = next
    window.scrollTo(0, 0) // a new page starts at the top
  }
  // Read per event: the preference can change while the page is open.
  const reduced = prefersReducedMotion()
  if (typeof document.startViewTransition === 'function' && !reduced) {
    // flushSync: the new DOM must be committed before the callback returns, or the transition snapshots the old page.
    document.startViewTransition(() => {
      commit()
      flushSync(notify)
    })
  } else {
    commit()
    notify()
  }
}

function subscribe(onChange: () => void): () => void {
  if (listeners.size === 0) {
    syncFromLocation()
    window.addEventListener('hashchange', onHashChange)
  }
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
    if (listeners.size === 0) window.removeEventListener('hashchange', onHashChange)
  }
}

/** The current route, memoized: the same object until the route changes (useSyncExternalStore needs that). */
function getRoute(): Route {
  if (currentHash === null) syncFromLocation()
  return current
}

/** The current hash route; re-renders on `hashchange`, inside a view transition unless reduced motion is on. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute)
}
