import { DEFAULT_PREFS, parsePrefs } from './prefs'
import type { Prefs } from './prefs'

/** The device's settings (JSON), apart from the progress record. Keeps the pre-rename `chess-tree:` prefix. */
const KEY = 'chess-tree:prefs'

/** Reads the settings once, at startup; storage that can't be read gives the defaults (never throws). */
export function loadPrefs(): Prefs {
  try {
    return parsePrefs(window.localStorage.getItem(KEY))
  } catch {
    return DEFAULT_PREFS
  }
}

/** Saves the settings; false if storage refused them (they then last for the session, in the app's state). */
export function savePrefs(prefs: Prefs): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ sound: prefs.sound, board: prefs.board, pieces: prefs.pieces }))
    return true
  } catch {
    return false
  }
}
