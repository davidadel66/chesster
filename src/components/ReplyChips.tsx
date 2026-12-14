import { formatPercent } from '../tree/format'
import type { ReplyOption } from './replyOptions'

interface ReplyChipsProps {
  options: ReplyOption[] // the replies at the cursor; none at the end of a line
  hoveredId: string | null // the option whose arrow is highlighted
  onHover: (id: string | null) => void
  onPick: (id: string) => void // select that child node
  onPractise: () => void // Practice on this line (shown only at its end)
  onPlayOn?: () => void // a bot game from this position (shown only at the end of a line)
  botRating?: number // the rating that bot would play at now: it follows your games as they load (`data-bot-rating`)
}

/**
 * The row under the Explore board: one cell per reply at the cursor (`{reply} {share}` over `→ {your move}`, a
 * bar as long as the share under them), split by hairlines; or, at the end of a line, "End of line" with
 * "Practise this line" and "Play on". Hover or focus highlights a cell's arrow. The reply never truncates: a
 * narrow cell drops its share figure first (the bar still shows it), and a row too narrow for its replies wraps.
 */
export function ReplyChips({
  options,
  hoveredId,
  onHover,
  onPick,
  onPractise,
  onPlayOn,
  botRating,
}: ReplyChipsProps) {
  if (options.length === 0) {
    return (
      <div className="reply-options reply-options--end" data-testid="end-of-line">
        <span className="end-of-line-text">End of line</span>
        <button type="button" className="btn-primary practise-line" data-testid="practise-line" onClick={onPractise}>
          Practise this line
        </button>
        {onPlayOn && (
          <button type="button" className="text-button practise-line" data-testid="play-on" data-bot-rating={botRating} onClick={onPlayOn}>
            Play on
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="reply-options" role="group" aria-label="Replies" data-testid="reply-options">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className="reply-option"
          data-testid="reply-option"
          data-node-id={o.id}
          data-hovered={o.id === hoveredId ? 'true' : undefined}
          onMouseEnter={() => onHover(o.id)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover(o.id)}
          onBlur={() => onHover(null)}
          onClick={() => onPick(o.id)}
        >
          <span className="reply-option-head">
            <span className="reply-option-move" data-testid="option-move">
              {o.reply}
            </span>
            <span className="reply-option-share" data-testid="option-share">
              {formatPercent(o.share)}
            </span>
          </span>
          <span className="reply-option-yours" data-testid="option-your-move">
            {o.yourMove === null ? '' : `→ ${o.yourMove}`}
          </span>
          <span className="reply-option-bar" aria-hidden="true">
            <span style={{ width: `${Math.round(o.share * 1000) / 10}%` }} />
          </span>
        </button>
      ))}
    </div>
  )
}
