import { use, useEffect, useMemo, useState } from 'react'
import { loadOpening } from '../data/registry'
import { AnimatedBoard } from '../gallery/AnimatedBoard'
import { DEFAULT_BAND } from '../openings'
import type { OpeningConfig } from '../openings'
import { lineMoves } from '../tree/format'
import { prefersReducedMotion } from './useInView'

export const DEMO_PLY_MS = 950
const DEMO_BOARD_PX = 508

/**
 * §03's visual: the trunk plus the default band's most played reply and its answer (to 4.c3 in the Italian,
 * §8.19), a ply every 950ms once the section is revealed, then the "Line complete!" chip. Reduced motion
 * shows the end. Needs the opening's tree (it suspends; the landing gives it its own ErrorBoundary).
 */
export function PracticeDemo({ config, active }: { config: OpeningConfig; active: boolean }) {
  const { tree } = use(loadOpening(config.id))
  const moves = useMemo(() => {
    const band = tree.bands.find((b) => b.bandId === DEFAULT_BAND) ?? tree.bands[0]
    const first = band.nodes[band.rootId].children[0]
    return lineMoves(tree, band, first ?? band.rootId).map((m) => m.uci)
  }, [tree])
  const [reduced] = useState(prefersReducedMotion)
  const [played, setPlayed] = useState(reduced ? moves.length : 0)

  useEffect(() => {
    if (!active || reduced || played >= moves.length) return
    const timer = setTimeout(() => setPlayed(played + 1), DEMO_PLY_MS)
    return () => clearTimeout(timer)
  }, [active, reduced, played, moves.length])

  return (
    <div className="board-card practice-demo">
      <AnimatedBoard moves={moves} played={played} size={DEMO_BOARD_PX} />
      {played >= moves.length && (
        <div className="success-chip practice-demo-chip" data-testid="practice-chip">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="10" />
            <path d="M2.5 6.2l2.3 2.3 4.7-5" transform="translate(4 4)" />
          </svg>
          Line complete!
        </div>
      )}
    </div>
  )
}
