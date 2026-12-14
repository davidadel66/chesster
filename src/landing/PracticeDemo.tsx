import { use, useEffect, useMemo, useState } from 'react'
import { useWidth } from '../components/useWidth'
import { loadOpening } from '../data/registry'
import { AnimatedBoard } from '../gallery/AnimatedBoard'
import type { OpeningConfig } from '../openings'
import { lineMoves } from '../tree/format'
import { oneTree } from '../tree/types'
import { prefersReducedMotion } from '../motion'

export const DEMO_PLY_MS = 950
const DEMO_BOARD_MAX = 520

/**
 * §03's visual: the trunk plus the opening's most played reply and its answer (to 4.c3 in the Italian,
 * §8.19), a ply every 950ms once the section is revealed, then the "Line complete!" chip. Reduced motion
 * shows the end. The board stands alone in the one board frame, as wide as its column (at most 520). Needs the opening's tree (it suspends; the landing gives it its own ErrorBoundary).
 */
export function PracticeDemo({ config, active }: { config: OpeningConfig; active: boolean }) {
  const { tree } = use(loadOpening(config.id))
  const moves = useMemo(() => {
    const band = oneTree(tree)
    const first = band.nodes[band.rootId].children[0]
    return lineMoves(tree, band, first ?? band.rootId).map((m) => m.uci)
  }, [tree])
  const [reduced] = useState(prefersReducedMotion)
  const [played, setPlayed] = useState(reduced ? moves.length : 0)
  const [frame, width] = useWidth(DEMO_BOARD_MAX)
  const size = Math.min(DEMO_BOARD_MAX, width)

  useEffect(() => {
    if (!active || reduced || played >= moves.length) return
    const timer = setTimeout(() => setPlayed(played + 1), DEMO_PLY_MS)
    return () => clearTimeout(timer)
  }, [active, reduced, played, moves.length])

  return (
    <div className="practice-demo" ref={frame}>
      <AnimatedBoard moves={moves} played={played} size={size} />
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
