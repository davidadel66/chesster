/**
 * The device's settings (ui-ux 14, decisions #6): board sound on or off, and the board's colours. Kept on this
 * device under their own key (`src/prefs/storage.ts`), never in the progress record: the record merges into the
 * account, so muting a phone would mute the laptop, and it stays version 1.
 */

/** The board presets, in the order the settings show them; wood is the default (App.css `:root`). */
export const BOARDS = ['wood', 'green', 'blue', 'grey'] as const
export type BoardPreset = (typeof BOARDS)[number]

export interface Prefs {
  sound: 'on' | 'off'
  board: BoardPreset
}

/** Nothing stored: sound on, the wood board. */
export const DEFAULT_PREFS: Prefs = { sound: 'on', board: 'wood' }

/**
 * The stored settings (JSON, or null when none are stored). Each field is read on its own: one missing, unknown or
 * of the wrong type is its default, and anything that isn't a JSON object is the defaults.
 */
export function parsePrefs(raw: string | null): Prefs {
  let value: unknown = null
  try {
    value = raw === null ? null : JSON.parse(raw)
  } catch {
    return DEFAULT_PREFS
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return DEFAULT_PREFS
  const { sound, board } = value as Record<string, unknown>
  return {
    sound: sound === 'off' ? 'off' : 'on',
    board: BOARDS.find((b) => b === board) ?? DEFAULT_PREFS.board,
  }
}
