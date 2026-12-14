import { useEffect, useRef, useState } from 'react'
import { SiteHeader } from '../components/SiteHeader'
import { StreakChip } from '../components/StreakChip'
import stats from '../data/openings.stats.json'
import type { OpeningConfig, Side } from '../openings'
import { readiness } from '../progress/readiness'
import type { Progress } from '../progress/progress'
import { openingsHash } from '../route'
import { openingStats } from '../tree/stats'
import { GalleryStats } from './GalleryStats'
import { galleryList } from './screens'
import { GalleryStage3D } from './stage/GalleryStage3D'

/** Each side's screens: its AVAILABLE openings with stats, in OPENINGS order. */
const LISTS: Record<Side, OpeningConfig[]> = {
  white: galleryList('white', stats.openings),
  black: galleryList('black', stats.openings),
}
const SIDES: { side: Side; label: string }[] = [
  { side: 'white', label: 'White' },
  { side: 'black', label: 'Black' },
]
const WHEEL_STEP = 60 // accumulated |deltaY| px per opening
/** At this width and under, the stage sits over the stats and the page scrolls (App.css), so the wheel is the page's. */
const STACKED = '(max-width: 760px)'
const WHEEL_LOCK_MS = 900
const LINE_PX = 40 // deltaMode !== 0 (lines/pages) → px

/** No wrap; an empty list stays at 0. */
const clampIndex = (i: number, count: number) => Math.max(0, Math.min(count - 1, i))

interface GalleryProps {
  side: Side
  /** Your progress (read only): each screen's readiness, from its index (no tree loads). */
  progress: Progress
  /** Your streak, for the header chip. */
  streak: number
}

/**
 * `#/openings` (White) and `#/openings/black`: the side's screens are keyed by side, so switching goes back to
 * its first opening.
 */
export default function Gallery({ side, progress, streak }: GalleryProps) {
  return <GalleryScreens key={side} side={side} progress={progress} streak={streak} />
}

/** One opening per screen; ← / →, the arrows or a scroll step through them (no wrap). */
function GalleryScreens({ side, progress, streak }: GalleryProps) {
  const [index, setIndex] = useState(0)
  const mainRef = useRef<HTMLElement>(null)
  const list = LISTS[side]
  const count = list.length

  useEffect(() => {
    const step = (dir: number) => setIndex((i) => clampIndex(i + dir, count))
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return // browser shortcuts (Alt+← is Back)
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    // Every wheel event is prevented; one step per |60| accumulated, then a 900ms lock (from the step) ignores events.
    // Ctrl+wheel (and trackpad pinch, which Chrome reports as one) stays the browser's zoom, and a narrow window's
    // wheel scrolls the stacked page (a touch scroll sends no wheel events at all).
    const stacked = window.matchMedia(STACKED)
    let acc = 0
    let lockedUntil = -Infinity
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || stacked.matches) return
      e.preventDefault()
      if (e.timeStamp < lockedUntil) return
      acc += e.deltaMode === 0 ? e.deltaY : e.deltaY * LINE_PX
      if (Math.abs(acc) < WHEEL_STEP) return
      step(Math.sign(acc))
      acc = 0
      lockedUntil = e.timeStamp + WHEEL_LOCK_MS
    }
    const main = mainRef.current as HTMLElement
    window.addEventListener('keydown', onKey)
    main.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', onKey)
      main.removeEventListener('wheel', onWheel)
    }
  }, [count])

  const config = list[index]
  const openingData = config ? openingStats(stats, config.id) : undefined

  return (
    <main className="gallery" data-testid="gallery" data-index={index} data-count={count} ref={mainRef}>
      <SiteHeader
        current="openings"
        testId="gallery-header"
        end={
          <>
            <StreakChip streak={streak} />
          <div className="g-dots" role="group" aria-label="Openings">
            {list.map((o, i) => (
              <button
                key={o.id}
                type="button"
                className="g-dot"
                data-testid="gallery-dot"
                aria-label={o.name}
                aria-current={i === index ? 'true' : undefined}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <div className="g-nav">
            <button
              type="button"
              data-testid="gallery-prev"
              aria-label="Previous opening"
              disabled={index === 0}
              onClick={() => setIndex((i) => clampIndex(i - 1, count))}
            >
              ←
            </button>
            <button
              type="button"
              data-testid="gallery-next"
              aria-label="Next opening"
              disabled={index >= count - 1}
              onClick={() => setIndex((i) => clampIndex(i + 1, count))}
            >
              →
            </button>
          </div>
          </>
        }
      >
        <div className="button-group" role="group" aria-label="Side" data-testid="gallery-side">
          {SIDES.map((s) => (
            <button
              key={s.side}
              type="button"
              data-testid={`gallery-side-${s.side}`}
              aria-pressed={s.side === side}
              onClick={() => {
                if (s.side !== side) window.location.hash = openingsHash(s.side)
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </SiteHeader>
      {config && openingData ? (
        <div className="gallery-body">
          <GalleryStage3D key={config.id} config={config} stats={openingData} />
          <GalleryStats
            config={config}
            stats={openingData}
            index={index}
            count={count}
            known={readiness(progress, config.id)}
          />
        </div>
      ) : (
        <p className="gallery-empty" data-testid="gallery-empty">
          No openings to show yet. <a href="#/learn/italian">Study the Italian Game</a>.
        </p>
      )}
    </main>
  )
}
