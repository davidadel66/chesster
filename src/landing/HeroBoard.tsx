import { useEffect, useState } from 'react'
import { useWidth } from '../components/useWidth'
import { AnimatedBoard } from '../gallery/AnimatedBoard'
import type { OpeningConfig } from '../openings'
import { moveLabel, sanLine } from '../tree/format'
import { prefersReducedMotion } from '../motion'

export const HERO_PLY_MS = 950
export const HERO_HOLD_MS = 2500
const HERO_BOARD_MAX = 420
const HERO_BOARD_MIN = 200
/** The tilted board's drawn width over its side (rotateZ 30deg, then the tilt): 574px for a 420 board. */
const TILT_SPREAD = 1.37

/** The board's side for a column `width` wide: as large as fits once tilted, 200 to 420. */
const heroBoardSize = (width: number) => Math.round(Math.min(HERO_BOARD_MAX, Math.max(HERO_BOARD_MIN, (width - 20) / TILT_SPREAD)))

/** One pass through the trunk: a ply every 950ms, a 2.5s hold on the last, then `onDone` (which remounts it). */
function HeroLoop({ trunk, size, reduced, onDone }: { trunk: string[]; size: number; reduced: boolean; onDone: () => void }) {
  const [played, setPlayed] = useState(reduced ? trunk.length : 0)
  useEffect(() => {
    if (reduced) return
    const atEnd = played >= trunk.length
    const timer = setTimeout(() => (atEnd ? onDone() : setPlayed(played + 1)), atEnd ? HERO_HOLD_MS : HERO_PLY_MS)
    return () => clearTimeout(timer)
  }, [played, reduced, trunk.length, onDone])
  return <AnimatedBoard moves={trunk} played={played} size={size} upright />
}

/**
 * The hero's tilted CSS-3D board (inventory §2.1): rotateX(52deg) rotateZ(-30deg), a 10px wood frame and
 * standing pieces, sized to its column (ui-ux 06), with the last move and the opening's name as a caption under
 * it. It loops the opening's trunk; reduced motion shows the final position, still.
 */
export function HeroBoard({ config }: { config: OpeningConfig }) {
  const [reduced] = useState(prefersReducedMotion)
  const [cycle, setCycle] = useState(0)
  const [onDone] = useState(() => () => setCycle((c) => c + 1))
  const [frame, width] = useWidth(600)
  const size = heroBoardSize(width)
  const trunk = config.trunk
  const last = trunk.length - 1
  const lastLabel = moveLabel(last, sanLine(trunk)[last])
  return (
    <div className="hero-figure" ref={frame}>
      <div className="hero-visual" style={{ height: Math.round(size * 0.95) }}>
        <div className="hero-shadow" aria-hidden="true" style={{ width: Math.round((size * 4) / 3), height: Math.round(size * 0.38) }} />
        <div className="hero-board" aria-label={`The ${config.name} on a board`} role="img">
          <HeroLoop key={cycle} trunk={trunk} size={size} reduced={reduced} onDone={onDone} />
        </div>
      </div>
      <p className="hero-caption">
        <span className="hero-caption-move">{lastLabel}</span>
        <span className="visually-hidden"> · </span>
        {config.name}
      </p>
    </div>
  )
}
