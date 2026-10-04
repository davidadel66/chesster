import { useSyncExternalStore } from 'react'

export type Route = 'landing' | 'italian'

/** `#/italian` (case-insensitive, leading `#` and `/` optional) is the study app; anything else is the landing. */
export function parseRoute(hash: string): Route {
  let rest = hash
  if (rest.startsWith('#')) rest = rest.slice(1)
  if (rest.startsWith('/')) rest = rest.slice(1)
  return rest.toLowerCase() === 'italian' ? 'italian' : 'landing'
}

function subscribe(onChange: () => void): () => void {
  const onHashChange = () => {
    window.scrollTo(0, 0) // a new page starts at the top
    onChange()
  }
  window.addEventListener('hashchange', onHashChange)
  return () => window.removeEventListener('hashchange', onHashChange)
}

const getRoute = () => parseRoute(location.hash)

/** The current hash route; re-renders on `hashchange`. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute)
}
