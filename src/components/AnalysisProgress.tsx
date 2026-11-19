import { useEffect, useState } from 'react'
import { remainingMs, remainingText } from '../analysis/pace'
import type { AnalysisQueue } from '../account/analysisQueue'

export interface AnalysisProgressProps {
  /** The queue's state and its pace (Root). */
  status: AnalysisQueue['status']
  pace: AnalysisQueue['pace']
  /** The page's live count: games with a current analysis, of those that can be analysed. */
  done: number
  total: number
  /** Starts the queue over, offered when it failed. */
  onRetry: () => void
}

/** The label before the count: 'done' with games left means they failed on this start (they wait for the next). */
const LEAD: Record<AnalysisQueue['status'], string> = {
  idle: 'Analysing',
  running: 'Analysing',
  paused: 'Paused ·',
  elsewhere: 'Analysing in another tab ·',
  done: 'Analysed',
  unavailable: 'Analysed',
  failed: 'Analysis failed ·',
}

/** How long "All N games analysed" shows before it goes. */
const DONE_SHOWN_MS = 3_000

/**
 * The analysis's progress on My Games (owner's brief: a bar, short labels only): "Analysing 37 of 255" with the
 * time left once a few games have finished, over a slim bar that eases forward (and shimmers while the engine
 * runs); "Paused", "Analysing in another tab" or (games failed on this start) "Analysed" in place of "Analysing";
 * the engine's absence on its own; "Analysis failed" with a Retry when the queue itself broke. When the
 * last game lands it says "All 255 games analysed" for a moment and goes; a page opened with everything analysed
 * shows nothing.
 */
export function AnalysisProgress({ status, pace, done, total, onRetry }: AnalysisProgressProps) {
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

  const left = status === 'running' ? remainingMs(pace, total - done) : null
  return (
    <div className="analysis-progress" data-testid="analysis-progress" data-status={status}>
      <p className="analysis-progress-text">
        <span className="games-analysis" role="status" data-testid="games-analysis">
          {LEAD[status]} {done} of {total}
        </span>
        {left !== null && (
          <span className="analysis-progress-eta" data-testid="games-analysis-eta">
            {remainingText(left)}
          </span>
        )}
        {status === 'failed' && (
          <button type="button" className="btn-secondary pf-small" data-testid="games-analysis-retry" onClick={onRetry}>
            Retry
          </button>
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

