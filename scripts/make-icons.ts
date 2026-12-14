import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

// `npx tsx scripts/make-icons.ts` (ui-ux 21), run once; its output is committed in public/. The mark is the app's
// own white knight on the board's dark square (--square-dark): public/favicon.svg, then the install icons rendered
// from the same drawing by Playwright's Chromium.

const SQUARE = '#b58863' // --square-dark, the default wood board's dark square
const OUT = new URL('../public/', import.meta.url)

/**
 * The white knight of the cburnett set (the pieces everywhere in the app; credited on the Credits page), as
 * react-chessboard's `defaultPieces.wN` draws it in its 45-unit view. Copied, not imported: React's types would
 * leak into the scripts' typecheck, which has no DOM library.
 */
const knight =
  '<g style="opacity:1;fill:none;fill-opacity:1;fill-rule:evenodd;stroke:#000000;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1">' +
  '<path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" style="fill:#ffffff;stroke:#000000"></path>' +
  '<path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" style="fill:#ffffff;stroke:#000000"></path>' +
  '<path d="M 9.5 25.5 A 0.5 0.5 0 1 1 8.5,25.5 A 0.5 0.5 0 1 1 9.5 25.5 z" style="fill:#000000;stroke:#000000"></path>' +
  '<path d="M 15 15.5 A 0.5 1.5 0 1 1  14,15.5 A 0.5 1.5 0 1 1  15 15.5 z" transform="matrix(0.866,0.5,-0.5,0.866,9.693,-5.173)" style="fill:#000000;stroke:#000000"></path>' +
  '</g>'

/**
 * The mark in a 45-unit square: the dark square (corner radius `radius`; 0 fills the whole square, as a maskable
 * or Apple icon must) with the knight centred at `scale` of its own size. The knight's box in its view is x 6–38.5,
 * y 7–39.5.
 */
function mark(radius: number, scale: number): string {
  const tx = 22.5 - 22.25 * scale
  const ty = 22.5 - 23.25 * scale
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">` +
    `<rect width="45" height="45" rx="${radius}" fill="${SQUARE}"/>` +
    `<g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${scale})">${knight}</g></svg>\n`
  )
}

const ROUNDED = mark(10, 0.84)
// Maskable: the platform crops to its own shape, keeping a centred circle of 80% (the knight stays inside it).
const FULL_BLEED = mark(0, 0.7)
// Apple's home screen rounds the corners itself and wants no transparency.
const APPLE = mark(0, 0.82)

const files: { name: string; svg: string; size: number }[] = [
  { name: 'icon-192.png', svg: ROUNDED, size: 192 },
  { name: 'icon-512.png', svg: ROUNDED, size: 512 },
  { name: 'icon-maskable-512.png', svg: FULL_BLEED, size: 512 },
  { name: 'apple-touch-icon.png', svg: APPLE, size: 180 },
]

writeFileSync(new URL('favicon.svg', OUT), ROUNDED)

const browser = await chromium.launch()
const page = await browser.newPage()
for (const { name, svg, size } of files) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}</body></html>`,
  )
  // A path, not the URL's percent-encoded pathname, so a checkout under a folder with a space still works.
  await page.screenshot({ path: fileURLToPath(new URL(name, OUT)), omitBackground: true })
}
await browser.close()
console.log(`favicon.svg, ${files.map((f) => f.name).join(', ')} → public/`)
