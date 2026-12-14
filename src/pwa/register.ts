import { assetsToWarm, staleCaches } from './warm'

/** A reload into the new version has started (`reloadIntoNewVersion`): the error boundary shows no error meanwhile. */
let reloading = false

/**
 * Whether this page is loading again into a newer version (decisions #19), so a build file it couldn't get is no
 * failure to show: the error boundary draws nothing in its place until the new page is in.
 */
export function reloadingForUpdate(): boolean {
  return reloading
}

function reloadIntoNewVersion(): void {
  if (reloading) return
  reloading = true
  location.reload() // the address, hash and all, is kept: the page opens where it was going, in the new version
}

/**
 * Registers the service worker that `vite-plugin-pwa` builds (`/sw.js`; production builds only), after the page
 * has loaded so it never competes with the first paint. A new version takes over at once (`skipWaiting`,
 * `clientsClaim`) and quietly: no prompt and no reload, so the next load is the new version and a Practice line in
 * progress is never cut short.
 *
 * When a worker takes over this page, it is handed the build files the page already fetched (Workbox's
 * `CACHE_URLS` message, routed through the runtime cache), so the opening opened on a first visit works offline.
 *
 * A new version never breaks a page still running the old one (decisions #19). Its worker drops the old version's
 * files from the precache as it takes over, and the host no longer has them, so a build file this page asks for
 * afterwards (a page's chunk, an opening's data, a piece set) can't arrive: Vite reports it (`vite:preloadError`),
 * and the page loads again, at the same address, in the new version. The same when the file was missing while the
 * new worker was still installing: the page loads again once it has taken over.
 */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  const container = navigator.serviceWorker
  // A page that had a worker when it loaded and sees another take over runs an older version than the worker's.
  let controlled = container.controller !== null
  let replaced = false
  container.addEventListener('controllerchange', () => {
    replaced ||= controlled
    controlled = true
    const fetched = performance.getEntriesByType('resource').map((e) => e.name)
    const urlsToCache = assetsToWarm(fetched, location.origin)
    if (urlsToCache.length > 0) container.controller?.postMessage({ type: 'CACHE_URLS', payload: { urlsToCache } })
  })
  window.addEventListener('vite:preloadError', () => {
    if (replaced) {
      reloadIntoNewVersion()
      return
    }
    // A newer version still installing over this page's worker: load again once it has taken over.
    void container.getRegistration().then((registration) => {
      const coming = registration?.installing ?? registration?.waiting ?? null
      if (controlled && coming !== null) container.addEventListener('controllerchange', reloadIntoNewVersion, { once: true })
    })
  })
  const register = () => {
    container.register('/sw.js', { scope: '/' }).catch(() => {
      // No worker (a private window, a blocked origin): the app works as before, online only.
    })
    void dropStaleCaches()
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}

async function dropStaleCaches(): Promise<void> {
  if (!('caches' in window)) return
  try {
    for (const name of staleCaches(await caches.keys())) await caches.delete(name)
  } catch {
    // Cache Storage unavailable: nothing to tidy.
  }
}
