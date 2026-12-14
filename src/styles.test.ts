import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The design foundation (ui-ux ticket 01): one token block on :root, and every type size, weight, radius, shadow
// and spacing length in src/App.css read from it. App.css is read as text, the way the data tests read JSON.

interface Decl {
  /** The rule's selector (or keyframe step), and the at-rules it sits in, outermost first. */
  selector: string
  at: string[]
  prop: string
  value: string
  line: number
}

/** The declarations of a stylesheet and the selectors of its rules. A small brace walker: enough for App.css. */
function parse(css: string): { decls: Decl[]; rules: { selector: string; at: string[] }[] } {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  const decls: Decl[] = []
  const rules: { selector: string; at: string[] }[] = []
  const stack: string[] = []
  let start = 0
  const lineAt = (i: number) => text.slice(0, i).split('\n').length
  const declaration = (end: number) => {
    const raw = text.slice(start, end)
    const colon = raw.indexOf(':')
    if (colon < 0 || stack.length === 0) return
    const head = stack[stack.length - 1]
    if (head.startsWith('@media') || head.startsWith('@supports')) return
    const offset = start + raw.length - raw.trimStart().length
    decls.push({
      selector: head,
      at: stack.slice(0, -1),
      prop: raw.slice(0, colon).trim().toLowerCase(),
      value: raw.slice(colon + 1).trim(),
      line: lineAt(offset),
    })
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '{') {
      const header = text.slice(start, i).trim().replace(/\s+/g, ' ')
      stack.push(header)
      if (!header.startsWith('@')) rules.push({ selector: header, at: stack.slice(0, -1) })
      start = i + 1
    } else if (ch === ';') {
      declaration(i)
      start = i + 1
    } else if (ch === '}') {
      declaration(i)
      stack.pop()
      start = i + 1
    }
  }
  return { decls, rules }
}

const css = readFileSync(new URL('./App.css', import.meta.url), 'utf8')
const { decls, rules } = parse(css)

/** App.css (its comments blanked) and every source file under src/: where a token can be read. */
const readers = [
  css.replace(/\/\*[\s\S]*?\*\//g, ''),
  ...readdirSync(new URL('.', import.meta.url), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')),
]

/** Tokens kept with no reader yet, on purpose: the type scale's largest role, for new text (ui-ux 01's As built). */
const KEPT_UNREAD = new Set(['--fs-64'])

/** Named colours a hand might write in place of a token (CSS's basic set and the usual others). */
const NAMED_COLOURS = [
  'white', 'black', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink', 'brown', 'gray', 'grey', 'silver',
  'gold', 'navy', 'teal', 'maroon', 'olive', 'lime', 'aqua', 'fuchsia', 'cyan', 'magenta', 'indigo', 'violet',
  'crimson', 'coral', 'salmon', 'beige', 'ivory', 'khaki', 'tomato', 'wheat', 'snow',
]

/** A board preset's override block (ui-ux 12): `html[data-board='green'] { --square-light: …; … }`. */
const BOARD_PRESET = /^html\[data-board='([a-z]+)'\]$/

/** The dark theme's one override block (ui-ux 22): tokens only, for a system set to dark. */
const DARK = '@media (prefers-color-scheme: dark)'

/** Inside a `:root` block (the tokens), a board preset's overrides, or a `@font-face` (the font's own metrics). */
const inTokens = (d: Decl) => d.selector.startsWith(':root') || BOARD_PRESET.test(d.selector) || d.selector.startsWith('@font-face')
const styles = decls.filter((d) => !inTokens(d))

/** Layout tokens that stand for a spacing step (`--board-gap: var(--space-3)`), in every :root block. */
const spaceAliases = new Set(
  decls.filter((d) => d.selector.startsWith(':root') && d.prop.startsWith('--') && /^var\(--space-\d\)$/.test(d.value)).map((d) => d.prop),
)
const where = (d: Decl) => `App.css:${d.line} ${d.selector} { ${d.prop}: ${d.value} }`

/** The parts of a value split on spaces and commas outside parentheses. */
function parts(value: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of value) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (depth === 0 && (ch === ' ' || ch === ',')) {
      if (cur) out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}

/**
 * A spacing length that needs no token: 0, auto, a 1–3px hairline offset, a percentage, or a calc() / min() /
 * max() / clamp() whose own lengths are only tokens, hairlines, percentages, viewport units and multipliers (the
 * board-size formulas and negative tokens, `calc(-1 * var(--space-2))`).
 */
function freeSpacing(part: string): boolean {
  if (/^var\(--space-\d\)$/.test(part)) return true
  const alias = /^var\((--[a-z0-9-]+)\)$/.exec(part)
  if (alias && spaceAliases.has(alias[1])) return true
  if (part === '0' || part === 'auto' || part === 'inherit' || part === 'unset' || part === 'initial') return true
  if (/^-?\d*\.?\d+%$/.test(part)) return true
  if (/^-?(1|2|3|0?\.5|1\.5)px$/.test(part)) return true
  if (/^(calc|min|max|clamp)\(/.test(part)) {
    const lengths = part.replace(/var\([^)]*\)/g, '').match(/-?\d*\.?\d+[a-z%]*/g) ?? []
    return lengths.every((l) => /^-?\d*\.?\d+$/.test(l) || /%$|vw$|vh$|dvh$|svh$/.test(l) || /^-?(1|2|3|0?\.5|1\.5)px$/.test(l) || /^-?0[a-z]*$/.test(l))
  }
  return false
}

describe('App.css design tokens', () => {
  it('has exactly one :root token block outside media queries and attribute overrides', () => {
    const roots = rules.filter((r) => r.selector === ':root' && r.at.length === 0)
    expect(roots).toHaveLength(1)
  })

  it('reads every font-size from the type scale (or inherit, or an em value)', () => {
    const bad = styles.filter((d) => d.prop === 'font-size' && !/^var\(--fs-[a-z0-9]+\)$/.test(d.value) && d.value !== 'inherit' && !/^\d*\.?\d+em$/.test(d.value))
    expect(bad.map(where)).toEqual([])
  })

  it('uses only the weights 400, 500 and 600', () => {
    const bad = styles.filter((d) => d.prop === 'font-weight' && !['400', '500', '600', 'inherit'].includes(d.value))
    expect(bad.map(where)).toEqual([])
  })

  it('reads every border-radius from the radius tokens (or 50% for circles, or 0)', () => {
    const bad = styles.filter((d) => d.prop.endsWith('radius') && !parts(d.value).every((p) => /^var\(--radius-[a-z]+\)$/.test(p) || p === '50%' || p === '0'))
    expect(bad.map(where)).toEqual([])
  })

  it('reads every box-shadow from the shadow tokens (or none, or an inset ring of a colour token)', () => {
    const ok = (layer: string) => /^var\(--shadow-[a-z-]+\)$/.test(layer) || layer === 'none' || /^inset( [\d.]+(px)?){3,4} var\(--[a-z0-9-]+\)$/.test(layer)
    const bad = styles.filter((d) => d.prop === 'box-shadow' && !d.value.split(/,(?![^(]*\))/).every((l) => ok(l.trim())))
    expect(bad.map(where)).toEqual([])
  })

  it('keeps colour literals in the token blocks: :root, the board presets and the dark override', () => {
    // Hex, the colour functions, and the named colours a hand would reach for (in a value, outside var() and quotes).
    const literal = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/i
    const named = new RegExp(`\\b(${NAMED_COLOURS.join('|')})\\b(?!\\()`, 'i')
    const bare = (value: string) => value.replace(/(['"]).*?\1/g, '').replace(/var\([^()]*(\([^()]*\)[^()]*)*\)/g, '')
    const topOrDark = (d: Decl) => d.at.length === 0 || (d.at.length === 1 && d.at[0] === DARK)
    const tokenBlock = (d: Decl) => (d.selector === ':root' || BOARD_PRESET.test(d.selector)) && topOrDark(d)
    const bad = decls.filter((d) => !tokenBlock(d) && !d.selector.startsWith('@font-face') && (literal.test(d.value) || named.test(bare(d.value))))
    expect(bad.map(where)).toEqual([])
  })

  it('reads every token the light :root defines somewhere (App.css or the code that reads tokens)', () => {
    const declared = [...new Set(decls.filter((d) => d.selector === ':root' && d.at.length === 0 && d.prop.startsWith('--')).map((d) => d.prop))]
    // A name built in code reads every token it can make (`var(--mark-${colour})` reads --mark-green, -red, -blue).
    const built = readers.flatMap((text) => [...text.matchAll(/(--[a-z0-9-]+-)\$\{/g)].map((m) => m[1]))
    const read = (t: string) => built.some((prefix) => t.startsWith(prefix)) || readers.some((text) => new RegExp(`${t}(?![\\w-])(?!\\s*:)`).test(text))
    const unread = declared.filter((t) => !KEPT_UNREAD.has(t) && !read(t))
    expect(unread).toEqual([])
  })

  it('has the board presets green, blue and grey (wood is :root), each setting both square colours and the coordinates', () => {
    const presets = new Map<string, string[]>()
    for (const d of decls) {
      const m = BOARD_PRESET.exec(d.selector)
      if (m && d.at.length === 0) presets.set(m[1], [...(presets.get(m[1]) ?? []), d.prop])
    }
    expect([...presets.keys()].sort()).toEqual(['blue', 'green', 'grey'])
    for (const [name, props] of presets) {
      expect(props, name).toEqual(expect.arrayContaining(['--square-light', '--square-dark', '--coord-on-light', '--coord-on-dark']))
      expect(props.every((p) => p.startsWith('--')), `${name} sets tokens only`).toBe(true)
    }
  })

  it('has no card rule for Progress (ui-ux 08): its parts are rows and lines on the page', () => {
    const cards = rules.filter((r) => /\.progress-card\b/.test(r.selector))
    expect(cards.map((r) => r.selector)).toEqual([])
  })

  it('has no rule of the bot game’s old board-and-panel layout (ui-ux 11): it sits on Practice’s shell', () => {
    const old = /app-body--practice|practice-counter|practice-panel|practice-list|practice-actions|practice-label-row|game-material\b/
    expect(rules.filter((r) => old.test(r.selector)).map((r) => r.selector)).toEqual([])
    expect(decls.filter((d) => d.prop === '--practice-board-size' || d.value.includes('--practice-board-size')).map(where)).toEqual([])
  })

  it('reads every gap, padding and margin from the spacing scale (or 0, auto, a hairline, a percentage, a formula)', () => {
    const spacing = /^(gap|row-gap|column-gap|padding(-[a-z-]+)?|margin(-[a-z-]+)?)$/
    const bad = styles.filter((d) => spacing.test(d.prop) && !parts(d.value).every(freeSpacing))
    expect(bad.map(where)).toEqual([])
  })
})

describe('App.css dark theme (ui-ux 22)', () => {
  const darkDecls = decls.filter((d) => d.at.length === 1 && d.at[0] === DARK)
  const lightTokens = new Set(decls.filter((d) => d.selector === ':root' && d.at.length === 0).map((d) => d.prop))

  it('has one `@media (prefers-color-scheme: dark)` block, right after the light tokens and the board presets', () => {
    const blocks = [...css.matchAll(/@media \(prefers-color-scheme: dark\)/g)]
    expect(blocks).toHaveLength(1)
    const firstOtherMedia = css.search(/@media (?!\(prefers-color-scheme: dark\))/)
    expect(blocks[0].index, 'before any other media query').toBeLessThan(firstOtherMedia)
    expect(blocks[0].index, 'after the board presets').toBeGreaterThan(css.indexOf("html[data-board='grey']"))
  })

  it('sets color-scheme: dark and overrides only tokens the light :root defines', () => {
    const root = darkDecls.filter((d) => d.selector === ':root')
    expect(root.find((d) => d.prop === 'color-scheme')?.value).toBe('dark')
    const strays = darkDecls.filter((d) => d.prop !== 'color-scheme' && !(d.prop.startsWith('--') && lightTokens.has(d.prop)))
    expect(strays.map(where)).toEqual([])
    expect([...new Set(darkDecls.map((d) => d.selector))].every((s) => s === ':root' || BOARD_PRESET.test(s))).toBe(true)
  })

  it('overrides the page, the ink, the accents, the sides, the board and the shadows', () => {
    const set = new Set(darkDecls.filter((d) => d.selector === ':root').map((d) => d.prop))
    const wanted = [
      '--bg', '--surface', '--surface-2', '--hover', '--border', '--border-strong', '--border-soft',
      '--text', '--muted', '--accent', '--accent-strong', '--link-hover', '--on-accent',
      '--success', '--success-bg', '--success-border', '--danger', '--backdrop',
      '--piece-white', '--piece-black', '--piece-black-edge', '--piece-black-outline',
      '--board-wood-light', '--board-wood-dark', '--board-green-light', '--board-green-dark', '--board-blue-light', '--board-blue-dark',
      '--board-grey-light', '--board-grey-dark', '--coord-on-light', '--coord-on-dark',
      '--skeleton', '--skeleton-shine', '--shadow-board', '--shadow-pop', '--shadow-sm',
    ]
    expect(wanted.filter((t) => !set.has(t))).toEqual([])
  })

  it('gives each board preset dark coordinates inside the dark block (its squares come from the dark :root’s --board-* tokens)', () => {
    const presets = new Map<string, string[]>()
    for (const d of darkDecls) {
      const m = BOARD_PRESET.exec(d.selector)
      if (m) presets.set(m[1], [...(presets.get(m[1]) ?? []), d.prop])
    }
    expect([...presets.keys()].sort()).toEqual(['blue', 'green', 'grey'])
    for (const [name, props] of presets) expect(props, name).toEqual(expect.arrayContaining(['--coord-on-light', '--coord-on-dark']))
  })

  it('names the sides with --piece-white / --piece-black, never the old eval tokens', () => {
    expect(decls.filter((d) => /--eval-(white|black)\b/.test(d.prop) || /--eval-(white|black)\b/.test(d.value)).map(where)).toEqual([])
  })
})

describe('App.css card-less pages', () => {
  it('has no shared card rule for My Games (ui-ux 09): its sections are open content', () => {
    expect(rules.filter((r) => /\.games-card\b/.test(r.selector)).map((r) => r.selector)).toEqual([])
  })
})
