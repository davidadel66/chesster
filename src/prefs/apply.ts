import { setSoundOn } from '../sound/mute'
import type { Prefs } from './prefs'

/**
 * Puts the settings into effect: the sound flag the player reads at each play, and the board preset as
 * `<html data-board>` (absent for wood, App.css `:root`), which every board's colour tokens follow.
 */
export function applyPrefs(prefs: Prefs): void {
  setSoundOn(prefs.sound === 'on')
  const html = document.documentElement
  if (prefs.board === 'wood') delete html.dataset.board
  else html.dataset.board = prefs.board
}
