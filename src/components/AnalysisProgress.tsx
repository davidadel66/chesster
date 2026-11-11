import { useEffect, useState } from 'react'
import { remainingMs, remainingText } from '../analysis/pool'
import type { AnalysisQueue } from '../account/analysisQueue'

export interface AnalysisProgressProps {
  /** The queue's state and its pace (Root). */
  status: AnalysisQueue['status']
  pace: AnalysisQueue['pace']
  /** The page's live count: games with a current analysis, of those that can be analysed. */
  done: number
  total: number
}

/** How long "All N games analysed" shows before it goes. */
const DONE_SHOWN_MS = 3_000

/**
 * The analysis's progress on My Games (owner's brief: a bar, short labels only): "Analysing 37 of 255" with the
 * time left once a few games have finished, over a slim bar that eases forward (and shimmers while the engine
 * runs); "Paused" or "Analysing in another tab" in place of "Analysing"; the engine's absence on its own. When the
 * last game lands it says "All 255 games analysed" for a moment and goes; a page opened with everything analysed
 * shows nothing.
 */
export function AnalysisProgress({ status, pace, done, total }: AnalysisProgressProps) {
  const waiting = done < total
  // The finish note shows only if this page saw games waiting (adjusting state while rendering, not in an effect).
  const [sawWaiting, setSawWaiting] = useState(waiting)
  if (waiting && !sawWaiting) setSawWaiting(true)

  if (status === 'unavailable') {
    return (
      <p className="games-analysis" role="status" data-testid="games-analysis">
        Analysis isn’t available in this browser
      </p>
    )
  }
  if (!waiting) return sawWaiting && total > 0 ? <AnalysisDone total={total} /> : null

  const verb = status === 'paused' ? 'Paused ·' : status === 'elsewhere' ? 'Analysing in another tab ·' : 'Analysing'
  const left = status === 'running' ? remainingMs(pace, total - done) : null
  return (
    <div className="analysis-progress" data-testid="analysis-progress" data-status={status}>
      <p className="analysis-progress-text">
        <span className="games-analysis" role="status" data-testid="games-analysis">
          {verb} {done} of {total}
        </span>
        {left !== null && (
          <span className="analysis-progress-eta" data-testid="games-analysis-eta">
            {remainingText(left)}
          </span>
        )}
      </p>
      <div className="analysis-bar" role="progressbar" aria-label="Games analysed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span className="analysis-bar-fill" style={{ transform: `scaleX(${total > 0 ? done / total : 0})` }} />
      </div>
    </div>
  )
}

/** "All 255 games analysed", fading, then gone. */
function AnalysisDone({ total }: { total: number }) {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), DONE_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [])
  if (!shown) return null
  return (
    <p className="games-analysis analysis-done" role="status" data-testid="games-analysis-done">
      All {total} {total === 1 ? 'game' : 'games'} analysed
    </p>
  )
}

/** The page's shape while nothing is analysed yet: the headline, the strip and the panel as shimmering placeholders. */
export function GamesSkeleton() {
  return (
    <div className="games-skeleton" data-testid="games-skeleton" aria-hidden="true">
      <div className="games-skeleton-headline">
        {[0, 1, 2].map((i) => (
          <div key={i} className="games-skeleton-kpi">
            <span className="skeleton skeleton-label" />
            <span className="skeleton skeleton-number" />
          </div>
        ))}
        <span className="skeleton skeleton-insight" />
      </div>
      <div className="games-skeleton-strip">
        {['book', 'afterBook', 'middlegame', 'endgame'].map((s) => (
          <div key={s} className="games-skeleton-seg" data-stage={s}>
            <span className="skeleton skeleton-label" />
            <span className="skeleton skeleton-value" />
          </div>
        ))}
      </div>
      <span className="skeleton skeleton-panel" />
    </div>
  )
}
