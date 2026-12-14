/**
 * The page's colour tokens (App.css's `:root`) read from script, for what can't use `var()`: the board's arrows (SVG
 * attributes) and the gallery's WebGL stage. No React here, so the gallery's chunk may import it.
 */

/** A token's value as the page computes it ('' with no document or no such token). */
export function cssToken(token: string): string {
  return typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue(token)
}

/** A colour's channels (0–255) and its alpha (0–1). */
export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

/** A hex (#rgb, #rrggbb) or rgb()/rgba() colour, as tokens are written; null for any other form. */
export function parseColour(css: string): Rgba | null {
  const value = css.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
    return { r, g, b, a: 1 }
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value)
  return rgb ? { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: rgb[4] === undefined ? 1 : Number(rgb[4]) } : null
}
