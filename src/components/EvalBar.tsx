import { formatEval, whiteShare } from '../tree/annotations'
import type { Evaluation } from '../tree/types'

/** Vertical bar, White's share filling from the bottom (the board is White-oriented). */
export function EvalBar({ evaluation }: { evaluation: Evaluation | undefined }) {
  const share = evaluation ? whiteShare(evaluation) : 0.5
  const text = evaluation ? formatEval(evaluation) : ''
  return (
    <div
      data-testid="eval-bar"
      className="eval-bar"
      role="meter"
      aria-label="Engine evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share * 100)}
      data-eval={text}
    >
      <div className="eval-bar-white" style={{ height: `${share * 100}%` }} />
      <span data-testid="eval-text" className={share >= 0.5 ? 'eval-text eval-text-bottom' : 'eval-text eval-text-top'}>
        {evaluation ? text : '–'}
      </span>
    </div>
  )
}
