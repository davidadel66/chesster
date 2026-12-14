/**
 * The runtime cache (ui-ux 21): every build file under `/assets/` that isn't precached (an opening's data, the
 * gallery, My Games, Profile, Supabase, the other font subsets) is cached the first time it is used, cache-first.
 * The files are content-hashed, so a cached one never goes stale; the version in the name is bumped only if what
 * this cache holds changes, and the page then deletes the old one (`staleCaches`).
 *
 * `vite.config.ts` imports this file, so `tsconfig.node.json` (nodenext) compiles it too: keep it free of relative
 * imports (an extensionless one fails there) and of DOM types.
 */
export const RUNTIME_CACHE = 'chesster-assets-v1'

/**
 * The build files the page fetched (performance's resource entries), for the worker that just took over: on a
 * first visit the opening's data arrives before the worker controls the page, so it never saw those requests.
 * Same origin and under `/assets/` only (never the engine, the API or Supabase), each once.
 */
export function assetsToWarm(urls: string[], origin: string): string[] {
  const out = new Set<string>()
  for (const url of urls) {
    const { origin: from, pathname } = new URL(url)
    if (from === origin && pathname.startsWith('/assets/')) out.add(url)
  }
  return [...out]
}

/** The runtime caches an earlier version left behind (same name, another version). */
export function staleCaches(names: string[], current: string = RUNTIME_CACHE): string[] {
  const family = current.replace(/v\d+$/, '')
  return names.filter((n) => n.startsWith(family) && n !== current)
}
