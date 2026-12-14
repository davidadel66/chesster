import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BACKGROUND_COLOR, THEME_COLOR } from './manifest'

// The installed app's colours are the page's own (ui-ux 21): the manifest's and index.html's theme colour is the
// header's (--surface), in each theme, and the splash behind the icon is the page's (--bg). App.css and index.html
// are read as text, as the style test reads App.css.

const css = readFileSync(new URL('../App.css', import.meta.url), 'utf8')
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
const dark = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'))

/** A hex colour in its six-digit form (`#fff` → `#ffffff`), so the two spellings compare equal. */
const hex6 = (c: string | undefined) => (c?.length === 4 ? `#${[...c.slice(1)].map((d) => d + d).join('')}` : c)
const token = (text: string, name: string) => hex6(new RegExp(`^\\s*${name}:\\s*(#[0-9a-f]{3,8});`, 'm').exec(text)?.[1])
const meta = (scheme: string) =>
  new RegExp(`<meta name="theme-color" content="(#[0-9a-f]{3,8})" media="\\(prefers-color-scheme: ${scheme}\\)"`).exec(html)?.[1]

describe('the install colours', () => {
  it('are the header’s and the page’s light tokens', () => {
    expect(THEME_COLOR).toBe(token(css, '--surface'))
    expect(BACKGROUND_COLOR).toBe(token(css, '--bg'))
  })

  it('give the browser the header’s colour in each theme', () => {
    expect(meta('light')).toBe(token(css, '--surface'))
    expect(meta('dark')).toBe(token(dark, '--surface'))
  })
})
