import { use, useEffect, useMemo, useState } from 'react'
import { loadOpening } from '../data/registry'
import { DEFAULT_BAND } from '../openings'
import { lineMoves, mainLineLeaf } from '../tree/format'
import { lineView } from './lineView'
import { MaterialRow } from './MaterialRow'
import { MoveNote } from './MoveNote'
import { StudyBoard } from './StudyBoard'

export const DEMO_STEP_MS = 1400
export const DEMO_LOOP_PAUSE_MS = 3000

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Auto-plays the Italian default band's main line with eval and note, looping; reduced motion shows the final
 * position. Suspends until the Italian data has loaded (Landing wraps it in Suspense and starts the preload).
 */
export function LandingDemo() {
  // Before the cursor state, so its reduced-motion initializer runs on the first render that has data.
  const { tree, evals, notes } = use(loadOpening('italian'))
  const moves = useMemo(() => {
    const band = tree.bands.find((b) => b.bandId === DEFAULT_BAND) ?? tree.bands[0]
    return lineMoves(tree, band, mainLineLeaf(band))
  }, [tree])
  const last = moves.length - 1
  const [reducedMotion] = useState(prefersReducedMotion)
  // Set synchronously so reduced motion never renders another position, even for one frame.
  const [cursor, setCursor] = useState(() => (reducedMotion ? last : -1))

  useEffect(() => {
    if (reducedMotion) return
    const atEnd = cursor >= last
    const timer = setTimeout(() => setCursor(atEnd ? -1 : cursor + 1), atEnd ? DEMO_LOOP_PAUSE_MS : DEMO_STEP_MS)
    return () => clearTimeout(timer)
  }, [cursor, last, reducedMotion])

  const view = lineView(moves, cursor, evals, notes)
  return (
    <div className="landing-demo" data-testid="landing-demo">
      <MaterialRow fen={view.fen} side="black" />
      <StudyBoard
        size="demo"
        fen={view.fen}
        evaluation={view.evaluation}
        options={{
          id: 'landing',
          allowDragging: false,
          showAnimations: true,
          animationDurationInMs: 300,
          squareStyles: view.squareStyles,
        }}
      />
      <MaterialRow fen={view.fen} side="white" />
      <MoveNote label={view.label} note={view.note} />
    </div>
  )
}
