/**
 * The install manifest (ui-ux 21), built into `manifest.webmanifest` by `vite.config.ts`. Its colours are the
 * page's own: the header's white (--surface) for the installed window's bar, the page's warm white (--bg) behind
 * the splash's icon (manifest.test.ts holds them to App.css and index.html).
 *
 * `vite.config.ts` imports this file, so `tsconfig.node.json` (nodenext) compiles it too: keep it free of relative
 * imports (an extensionless one fails there) and of DOM types.
 */
export const THEME_COLOR = '#ffffff'
export const BACKGROUND_COLOR = '#faf8f5'

export const MANIFEST = {
  id: '/',
  name: 'chesster',
  short_name: 'chesster',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  theme_color: THEME_COLOR,
  background_color: BACKGROUND_COLOR,
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    // Full bleed, the knight inside the centred 80% circle every platform's mask keeps.
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
} as const
