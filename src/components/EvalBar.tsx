import type { Side } from '../openings'
import { formatEval, whiteShare } from '../tree/annotations'
import type { Evaluation } from '../tree/types'

/**
 * Vertical bar beside a board whose bottom side is `orientation`: that side's share fills from the bottom
 * (White's fill hangs from the top when the board is flipped). `aria-valuenow` and the number stay White's view;
 * the number sits at the leading side's end of the bar.
 */
export function EvalBar({ evaluation, orientation = 'white' }: { evaluation: Evaluation | undefined; orientation?: Side }) {
  const share = evaluation ? whiteShare(evaluation) : 0.5
  const text = evaluation ? formatEval(evaluation) : ''
  const whiteAhead = share >= 0.5
  const atBottom = whiteAhead === (orientation === 'white')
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
      data-orientation={orientation}
    >
      <div className="eval-bar-white" style={{ height: `${share * 100}%` }} />
      <span
        data-testid="eval-text"
        className={`eval-text ${atBottom ? 'eval-text-bottom' : 'eval-text-top'} ${whiteAhead ? 'eval-text-on-white' : 'eval-text-on-black'}`}
      >
        {evaluation ? text : '–'}
      </span>
    </div>
  )
}
