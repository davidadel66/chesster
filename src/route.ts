import { useSyncExternalStore } from 'react'

export type Route = { name: 'landing' } | { name: 'openings' } | { name: 'learn'; openingId: string }

const LEARN = /^learn\/([a-z-]+)$/

/**
 * Strips one leading `#`, then one leading `/`, then lowercases; exact segments only (a trailing slash is
 * the landing). `#/openings` is the gallery, `#/learn/<id>` the study app (`#/italian` is an alias).
 * Ids aren't validated here — Root renders NotFound for unknown ones.
 */
export function parseRoute(hash: string): Route {
  let rest = hash
  if (rest.startsWith('#')) rest = rest.slice(1)
  if (rest.startsWith('/')) rest = rest.slice(1)
  rest = rest.toLowerCase()
  if (rest === 'openings') return { name: 'openings' }
  if (rest === 'italian') return { name: 'learn', openingId: 'italian' }
  const learn = LEARN.exec(rest)
  if (learn) return { name: 'learn', openingId: learn[1] }
  return { name: 'landing' }
}

function subscribe(onChange: () => void): () => void {
  const onHashChange = () => {
    window.scrollTo(0, 0) // a new page starts at the top
    onChange()
  }
  window.addEventListener('hashchange', onHashChange)
  return () => window.removeEventListener('hashchange', onHashChange)
}

// useSyncExternalStore needs a stable snapshot: re-parse only when the hash string changes.
let lastHash: string | null = null
let lastRoute: Route = { name: 'landing' }
function getRoute(): Route {
  if (location.hash !== lastHash) {
    lastHash = location.hash
    lastRoute = parseRoute(lastHash)
  }
  return lastRoute
}

/** The current hash route; re-renders on `hashchange`. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute)
}
