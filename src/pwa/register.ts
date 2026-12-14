import { assetsToWarm, staleCaches } from './warm'

/**
 * Registers the service worker that `vite-plugin-pwa` builds (`/sw.js`; production builds only), after the page
 * has loaded so it never competes with the first paint. A new version takes over at once (`skipWaiting`,
 * `clientsClaim`) and quietly: no prompt and no reload, so the next load is the new version and a Practice line in
 * progress is never cut short.
 *
 * When a worker takes over this page, it is handed the build files the page already fetched (Workbox's
 * `CACHE_URLS` message, routed through the runtime cache), so the opening opened on a first visit works offline.
 */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  const container = navigator.serviceWorker
  container.addEventListener('controllerchange', () => {
    const fetched = performance.getEntriesByType('resource').map((e) => e.name)
    const urlsToCache = assetsToWarm(fetched, location.origin)
    if (urlsToCache.length > 0) container.controller?.postMessage({ type: 'CACHE_URLS', payload: { urlsToCache } })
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
