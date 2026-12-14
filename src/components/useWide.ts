import { useSyncExternalStore } from 'react'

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
