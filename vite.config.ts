/// <reference types="vitest/config" />
import { relative } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { serveTutorNodeRequest } from './api/_lib/tutor.ts'
import { MANIFEST } from './src/pwa/manifest.ts'
import { precacheFiles } from './src/pwa/precache.ts'
import type { BuiltChunk } from './src/pwa/precache.ts'
import { RUNTIME_CACHE } from './src/pwa/warm.ts'

/** The bundle's chunks, kept when the build writes them, for the precache list the service worker is built with. */
let chunks: BuiltChunk[] = []

function chunkGraph(): Plugin {
  let root = process.cwd()
  return {
    name: 'chesster:chunk-graph',
    apply: 'build',
    configResolved(config) {
      root = config.root
    },
    generateBundle(_options, bundle) {
      chunks = Object.values(bundle).flatMap((out) =>
        out.type === 'chunk'
          ? [
              {
                file: out.fileName,
                src: out.facadeModuleId === null ? null : relative(root, out.facadeModuleId),
                isEntry: out.isEntry,
                imports: out.imports,
                css: [...(out.viteMetadata?.importedCss ?? [])],
              },
            ]
          : [],
      )
    },
  }
}

/** Handles /api/tutor/{status,chat,transcribe,speak} directly in `npm run dev` using server-only `.env` / `.env.local` values. */
function tutorApiProxy(): Plugin {
  let mode = 'development'
  let envDir = process.cwd()
  return {
    name: 'chesster:tutor-api-proxy',
    apply: 'serve',
    configResolved(config) {
      mode = config.mode
      envDir = config.envDir || config.root
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/tutor/')) {
          next()
          return
        }
        const env = loadEnv(mode, envDir, '')
        void serveTutorNodeRequest(req, res, { env })
          .then((handled) => {
            if (!handled && !res.writableEnded) next()
          })
          .catch((err) => {
            if (res.destroyed || res.writableEnded) return
            if (!res.headersSent) {
              res.statusCode = 500
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'unexpected error' }))
            } else {
              res.end()
            }
          })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tutorApiProxy(),
    chunkGraph(),
    // Installable, with offline Practice (ui-ux 21). The page registers the worker itself (src/pwa/register.ts).
    VitePWA({
      injectRegister: false,
      registerType: 'autoUpdate',
      // The tab's icon works offline; the install icons are fetched once, when the app is installed.
      includeAssets: ['favicon.svg'],
      includeManifestIcons: false,
      manifest: { ...MANIFEST, icons: [...MANIFEST.icons] },
      workbox: {
        // A new version takes over at once, without a reload: the next load is the new version.
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,woff2}'],
        globIgnores: ['**/node_modules/**/*', 'engine/**'],
        // The shell, the study app and the landing (src/pwa/precache.ts); the rest is cached when first used.
        manifestTransforms: [
          (entries) => {
            const keep = new Set(precacheFiles(chunks, entries.map((e) => e.url)))
            return { manifest: entries.filter((e) => keep.has(e.url)), warnings: [] }
          },
        ],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/engine\//],
        runtimeCaching: [
          {
            // Content-hashed build files: an opening's data, the gallery, the account pages, Supabase's client.
            // Never the engine (/engine/), the API (/api/) or Supabase's own requests (another origin).
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: RUNTIME_CACHE,
              expiration: { maxEntries: 200 },
              cacheableResponse: { statuses: [200] },
              // A hashed file is the same whoever asks: a server's `Vary: Origin` (vite preview's CORS) must not
              // turn the page's module request into a miss against the copy the worker was handed.
              matchOptions: { ignoreVary: true },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'api/**/*.test.ts'],
    passWithNoTests: true,
  },
})
