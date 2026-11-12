import { useEffect, useRef, useState } from 'react'
import { LevelMenu } from '../components/LevelMenu'
import { SiteHeader } from '../components/SiteHeader'
import { StreakChip } from '../components/StreakChip'
import stats from '../data/openings.stats.json'
import type { BandId, OpeningConfig, Side } from '../openings'
import type { PlayerLevel } from '../level/level'
import { readiness } from '../progress/readiness'
import type { Progress } from '../progress/progress'
import { openingsHash } from '../route'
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
const WHEEL_LOCK_MS = 900
const LINE_PX = 40 // deltaMode !== 0 (lines/pages) → px

/** No wrap; an empty list stays at 0. */
const clampIndex = (i: number, count: number) => Math.max(0, Math.min(count - 1, i))

interface GalleryProps {
  side: Side
  /** Your progress (read only): each screen's mastery at the selected level, from its index (no tree loads). */
  progress: Progress
  /** Your streak, for the header chip. */
  streak: number
  /** Your level: the gallery shows it, so it survives a side switch. */
  level: PlayerLevel
  /** The chip sets your level (null: Auto). */
  onSetLevel: (bandId: BandId | null) => void
}

/**
 * `#/openings` (White) and `#/openings/black`, at your level (the chip sets it); the side's screens are keyed
 * by side, so switching goes back to its first opening.
 */
export default function Gallery(props: GalleryProps) {
  return <GalleryScreens key={props.side} {...props} />
}

/** One opening per screen; ← / →, the arrows or a scroll step through them (no wrap). */
function GalleryScreens({ side, progress, streak, level, onSetLevel }: GalleryProps) {
  const band = level.bandId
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
    // Ctrl+wheel (and trackpad pinch, which Chrome reports as one) stays the browser's zoom.
    let acc = 0
    let lockedUntil = -Infinity
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return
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
  const bandStats = config ? stats.openings[config.id]?.[band] : undefined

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
        <LevelMenu shown={band} level={level} onPick={onSetLevel} />
      </SiteHeader>
      {config && bandStats ? (
        <div className="gallery-body">
          <GalleryStage3D key={`${config.id}:${band}`} config={config} band={band} stats={bandStats} />
          <GalleryStats
            config={config}
            stats={bandStats}
            index={index}
            count={count}
            known={readiness(progress, config.id, band)}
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
