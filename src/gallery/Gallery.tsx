import { useEffect, useRef, useState } from 'react'
import { BandSwitcher } from '../components/BandSwitcher'
import stats from '../data/openings.stats.json'
import { AVAILABLE, BANDS, DEFAULT_BAND, OPENINGS } from '../openings'
import type { BandId } from '../openings'
import { GalleryStats } from './GalleryStats'
import { GalleryStage3D } from './stage/GalleryStage3D'

/** Openings the gallery can show: White, AVAILABLE and with stats, in OPENINGS order. */
const LIST = OPENINGS.filter(
  (o) => o.learner === 'white' && AVAILABLE.includes(o.id) && stats.openings[o.id] !== undefined,
)
const BAND_OPTIONS = BANDS.map((b) => ({ bandId: b.id, label: b.label }))
const WHEEL_STEP = 60 // accumulated |deltaY| px per opening
const WHEEL_LOCK_MS = 900
const LINE_PX = 40 // deltaMode !== 0 (lines/pages) → px

/** No wrap; an empty list stays at 0. */
const clampIndex = (i: number, count: number) => Math.max(0, Math.min(count - 1, i))

/** `#/openings`: one opening per screen; ← / →, the arrows or a scroll step through them (no wrap). */
export default function Gallery() {
  const [index, setIndex] = useState(0)
  const [band, setBand] = useState<BandId>(DEFAULT_BAND)
  const mainRef = useRef<HTMLElement>(null)
  const count = LIST.length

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

  const config = LIST[index]
  const bandStats = config ? stats.openings[config.id]?.[band] : undefined

  return (
    <main className="gallery" data-testid="gallery" data-index={index} data-count={count} ref={mainRef}>
      <header className="app-header app-header--gallery">
        <div className="header-start">
          <a href="#/" className="brand" data-testid="brand-link">
            Chess <em>Tree</em>
          </a>
          <span className="gallery-label">Openings</span>
        </div>
        <BandSwitcher bands={BAND_OPTIONS} active={band} onChange={setBand} />
        <div className="header-end">
          <div className="g-dots" role="group" aria-label="Openings">
            {LIST.map((o, i) => (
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
        </div>
      </header>
      {config && bandStats ? (
        <div className="gallery-body">
          <GalleryStage3D key={`${config.id}:${band}`} config={config} band={band} stats={bandStats} />
          <GalleryStats config={config} stats={bandStats} index={index} count={count} />
        </div>
      ) : (
        <p className="gallery-empty" data-testid="gallery-empty">
          No openings to show yet. <a href="#/learn/italian">Study the Italian Game</a>.
        </p>
      )}
    </main>
  )
}
