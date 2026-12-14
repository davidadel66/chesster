/**
 * Whether board sound is on (ADR 0016): on by default. A module store the player reads at each play; the settings
 * gear and `chess-tree:prefs` set it (ui-ux ticket 14), never the progress record.
 */
let on = true

export const soundOn = (): boolean => on

export function setSoundOn(next: boolean): void {
  on = next
}
