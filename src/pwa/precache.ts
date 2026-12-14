/**
 * What the service worker downloads ahead of use (ui-ux 21). Build-time and pure: `vite.config.ts` hands it the
 * bundle's chunks and the list Workbox globbed, and precaches what it returns. Everything else under `/assets/`
 * is cached the first time it is used (the runtime cache), and `engine/` never is.
 *
 * `vite.config.ts` imports this file, so `tsconfig.node.json` (nodenext) compiles it too: keep it free of relative
 * imports (an extensionless one fails there) and of DOM types.
 */

/** One JavaScript chunk of the build, as the bundle describes it. */
export interface BuiltChunk {
  /** Its file in the build, e.g. `assets/App-xxEptEQ2.js`. */
  file: string
  /** The module it was built from, relative to the project (`src/App.tsx`, `index.html`); null for a shared chunk. */
  src: string | null
  isEntry: boolean
  /** The chunks it imports statically (loaded with it). */
  imports: string[]
  /** The stylesheets loaded with it. */
  css: string[]
}

/**
 * The lazy chunks precached with the entry: the study app, so a new version never leaves Practice uncached until
 * it is opened online once, and the landing's lower half, since the installed app opens on the landing. The
 * gallery (three.js), My Games, Profile and Supabase stay on demand.
 */
export const PRECACHED_SOURCES = ['src/App.tsx', 'src/landing/StoryBelowFold.tsx']

/** The fonts' Latin faces: every word the app writes is in them; the other subsets load for a name that needs one. */
const LATIN_FONT = /^assets\/[^/]*-latin-(?!ext)[^/]*\.woff2$/

/** The files to precache, out of `files` (paths relative to the build's root, as Workbox lists them). */
export function precacheFiles(chunks: BuiltChunk[], files: string[]): string[] {
  const byFile = new Map(chunks.map((c) => [c.file, c]))
  const wanted = new Set<string>()
  const add = (chunk: BuiltChunk) => {
    if (wanted.has(chunk.file)) return
    wanted.add(chunk.file)
    for (const css of chunk.css) wanted.add(css)
    for (const file of chunk.imports) {
      const imported = byFile.get(file)
      if (imported) add(imported)
    }
  }
  for (const chunk of chunks) if (chunk.isEntry || (chunk.src !== null && PRECACHED_SOURCES.includes(chunk.src))) add(chunk)
  // The page, its icons and its manifest sit at the build's root; nothing under engine/ is ever kept.
  return files.filter((f) => !f.includes('/') || wanted.has(f) || LATIN_FONT.test(f))
}
