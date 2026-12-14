import { useSyncExternalStore } from 'react'
import { useMediaQuery } from './useMediaQuery'

/** The side panels need this much width; below it only the header, the board and the foot remain. */
const WIDE = '(min-width: 1100px)'

/** Whether the study shell (Practice, the bot game) shows its side panels: the window is at least 1100px wide. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(WIDE)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia(WIDE).matches,
  )
}

/** A phone: App.css's phone rules (`max-width: 760px`) start here too. */
const PHONE = '(max-width: 760px)'

/**
 * Whether the window is a phone's (ui-ux 19, ADR 0017): Practice and the bot game then have the short header, the
 * line's name opens the session's sheet, and the foot's actions sit in a bar at the bottom.
 */
export function usePhone(): boolean {
  return useMediaQuery(PHONE)
}
