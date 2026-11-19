import { useEffect, useState } from 'react'

/** How often the status lines' time moves on. */
export const NOW_TICK_MS = 30_000

/**
 * The time for the "synced 3 min ago" lines (fast-sync spec "Ticking"): it moves on every 30 seconds while the
 * tab is visible, and at once when the tab is shown again.
 */
export function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') setNow(Date.now())
    }
    const timer = setInterval(tick, NOW_TICK_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}
