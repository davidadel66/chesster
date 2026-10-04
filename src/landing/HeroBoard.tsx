import { useEffect, useState } from 'react'
import { AnimatedBoard } from '../gallery/AnimatedBoard'
import type { OpeningConfig } from '../openings'
import { moveLabel, sanLine } from '../tree/format'
import { prefersReducedMotion } from './useInView'

export const HERO_PLY_MS = 950
export const HERO_HOLD_MS = 2500
const HERO_BOARD_PX = 420

/** One pass through the trunk: a ply every 950ms, a 2.5s hold on the last, then `onDone` (which remounts it). */
function HeroLoop({ trunk, reduced, onDone }: { trunk: string[]; reduced: boolean; onDone: () => void }) {
  const [played, setPlayed] = useState(reduced ? trunk.length : 0)
  useEffect(() => {
    if (reduced) return
    const atEnd = played >= trunk.length
    const timer = setTimeout(() => (atEnd ? onDone() : setPlayed(played + 1)), atEnd ? HERO_HOLD_MS : HERO_PLY_MS)
    return () => clearTimeout(timer)
  }, [played, reduced, trunk.length, onDone])
  return <AnimatedBoard moves={trunk} played={played} size={HERO_BOARD_PX} upright />
}

/**
 * The hero's tilted CSS-3D board (inventory §2.1): rotateX(52deg) rotateZ(-30deg), a 10px wood frame and
 * standing pieces. It loops the opening's trunk; reduced motion shows the final position, still.
 */
export function HeroBoard({ config }: { config: OpeningConfig }) {
  const [reduced] = useState(prefersReducedMotion)
  const [cycle, setCycle] = useState(0)
  const [onDone] = useState(() => () => setCycle((c) => c + 1))
  const trunk = config.trunk
  const last = trunk.length - 1
  const lastLabel = moveLabel(last, sanLine(trunk)[last])
  return (
    <div className="hero-visual">
      <div className="hero-shadow" aria-hidden="true" />
      <div className="hero-board" aria-label={`The ${config.name} on a board`} role="img">
        <HeroLoop key={cycle} trunk={trunk} reduced={reduced} onDone={onDone} />
      </div>
      <div className="hero-chip">
        <span className="hero-chip-move">{lastLabel}</span>
        <span className="visually-hidden"> · </span>
        {config.name}
      </div>
    </div>
  )
}
