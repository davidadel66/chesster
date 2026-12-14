import { describe, expect, it } from 'vitest'
import { ignoreKey, isShortcut } from './keys'
import type { KeyTarget } from './keys'

// The one filter every window key handler goes through (ui-ux 4.4), on plain objects shaped like the DOM's elements.
// Focus came from the keyboard unless the target is also passed as the element a click focused.

interface Made {
  attrs?: Record<string, string>
  editable?: boolean
}

function el(tagName: string, parent: KeyTarget | null, { attrs = {}, editable = false }: Made = {}): KeyTarget {
  return {
    tagName,
    parentElement: parent,
    isContentEditable: editable,
    getAttribute: (name) => (Object.hasOwn(attrs, name) ? attrs[name] : null),
  }
}

const html = el('HTML', null)
const body = el('BODY', html)
type Mods = { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean }
const press = (key: string, target: unknown, mods: Mods = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...mods, target })
/** The key with focus from the keyboard (no element focused by a click). */
const fromKeys = (key: string, target: unknown, mods: Mods = {}) => ignoreKey(press(key, target, mods), null)
/** The key with `target` focused by a click. */
const afterClick = (key: string, target: unknown) => ignoreKey(press(key, target), target)

const LETTERS = ['h', 's', 'f', 'm', '?']
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
const PRESSES = [' ', 'Enter']
const ALL = [...LETTERS, ...ARROWS, ...PRESSES, 'Escape']

describe('ignoreKey', () => {
  it('passes every key with focus on the page itself', () => {
    for (const key of ALL) expect(fromKeys(key, body), key).toBe(false)
  })

  it('passes a target that is no element (the window)', () => {
    expect(fromKeys('h', null)).toBe(false)
    expect(fromKeys('h', {})).toBe(false)
  })

  it('ignores every key with Ctrl, Cmd or Alt held, but not Shift ("?" is Shift+/)', () => {
    for (const mod of ['ctrlKey', 'metaKey', 'altKey'] as const) {
      for (const key of ['h', 'm', 'ArrowRight', '?']) expect(fromKeys(key, body, { [mod]: true }), `${mod}+${key}`).toBe(true)
    }
    expect(fromKeys('?', body)).toBe(false)
  })

  it('ignores every key typed into an input, a select or a textarea, however it got focus', () => {
    for (const tag of ['INPUT', 'SELECT', 'TEXTAREA']) {
      const field = el(tag, body)
      for (const key of ALL) {
        expect(fromKeys(key, field), `${tag} ${key}`).toBe(true)
        expect(afterClick(key, field), `clicked ${tag} ${key}`).toBe(true)
      }
    }
  })

  it('ignores every key inside a contenteditable', () => {
    const editor = el('DIV', body, { editable: true })
    const inside = el('SPAN', editor)
    for (const key of ALL) {
      expect(fromKeys(key, editor), key).toBe(true)
      expect(fromKeys(key, inside), `inside: ${key}`).toBe(true)
    }
  })

  it('leaves Space and Enter to a focused button or link, however it got focus: they press it', () => {
    const button = el('BUTTON', body)
    const link = el('A', body, { attrs: { href: '#/progress' } })
    for (const key of PRESSES) {
      expect(fromKeys(key, button), `button ${key}`).toBe(true)
      expect(fromKeys(key, link), `link ${key}`).toBe(true)
      expect(afterClick(key, button), `clicked button ${key}`).toBe(true)
      expect(afterClick(key, link), `clicked link ${key}`).toBe(true)
    }
  })

  it('leaves the arrows, Home and End to a button or link focused from the keyboard, not to one focused by a click', () => {
    const button = el('BUTTON', body)
    const link = el('A', body, { attrs: { href: '#/' } })
    for (const key of ARROWS) {
      expect(fromKeys(key, button), `button ${key}`).toBe(true)
      expect(fromKeys(key, link), `link ${key}`).toBe(true)
      expect(afterClick(key, button), `clicked button ${key}`).toBe(false)
    }
  })

  it('passes the letters and Escape on a focused button: a button does nothing with them', () => {
    const button = el('BUTTON', body)
    for (const key of [...LETTERS, 'Escape']) expect(fromKeys(key, button), key).toBe(false)
  })

  it('ignores every key but Escape on a piece focused from the keyboard (it may be moving), and inside its square', () => {
    const square = el('DIV', body, { attrs: { 'data-square': 'e2' } })
    const piece = el('DIV', square, { attrs: { role: 'button', 'aria-roledescription': 'draggable' } })
    for (const key of [...LETTERS, ...ARROWS, ...PRESSES]) expect(fromKeys(key, piece), key).toBe(true)
    expect(fromKeys('Escape', piece)).toBe(false)
    const inSquare = el('SPAN', el('DIV', body, { attrs: { 'data-square': 'e4' } }))
    expect(fromKeys('h', inSquare)).toBe(true)
  })

  it('leaves only Space and Enter to a piece focused by a click (a click on the board focuses the piece under it)', () => {
    const piece = el('DIV', el('DIV', body, { attrs: { 'data-square': 'b1' } }), { attrs: { 'aria-roledescription': 'draggable' } })
    for (const key of [...LETTERS, ...ARROWS, 'Escape']) expect(afterClick(key, piece), key).toBe(false)
    for (const key of PRESSES) expect(afterClick(key, piece), key).toBe(true)
  })

  it('ignores every key inside a dialog or a menu, however it got focus: they have keys of their own', () => {
    const dialog = el('DIALOG', body)
    const menu = el('DIV', body, { attrs: { role: 'menu' } })
    // A popover drawn as a div with the dialog role (the settings gear's) holds its keys as a <dialog> does.
    const popover = el('DIV', body, { attrs: { role: 'dialog' } })
    for (const target of [dialog, el('BUTTON', dialog), el('A', menu, { attrs: { href: '#/learn/dutch' } }), popover, el('BUTTON', popover)]) {
      for (const key of ALL) {
        expect(fromKeys(key, target), key).toBe(true)
        expect(afterClick(key, target), `clicked ${key}`).toBe(true)
      }
    }
  })
})

describe('isShortcut', () => {
  it('is the letter in either case, once per press, where the filter passes it', () => {
    expect(isShortcut(press('h', body), 'h', null)).toBe(true)
    expect(isShortcut(press('H', body), 'h', null)).toBe(true)
    expect(isShortcut(press('s', body), 'h', null)).toBe(false)
    expect(isShortcut(press('h', body, { repeat: true }), 'h', null)).toBe(false)
    expect(isShortcut(press('h', body, { metaKey: true }), 'h', null)).toBe(false)
    expect(isShortcut(press('h', el('INPUT', body)), 'h', null)).toBe(false)
    expect(isShortcut(press('?', body), '?', null)).toBe(true)
  })
})
