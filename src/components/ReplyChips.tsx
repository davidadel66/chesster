import { formatPercent, moveLabel } from '../tree/format'
import type { Mistake } from '../tree/types'
import type { ReplyOption } from './replyOptions'

interface ReplyChipsProps {
  options: ReplyOption[] // the replies at the cursor; none at the end of a line
  hoveredId: string | null // the option whose arrow is highlighted
  onHover: (id: string | null) => void
  onPick: (id: string) => void // select that child node
  onPractise: () => void // Practice on this line (shown only at its end)
  onPlayOn?: () => void // a bot game from this position (shown only at the end of a line)
  botRating?: number // the rating that bot would play at now: it follows your games as they load (`data-bot-rating`)
  /** The opponent's common mistakes at the board's position (gamification "Deviation drills"); [] when the board shows another position. */
  mistakes?: Mistake[]
  ply?: number // the ply of that position, for the mistakes' labels
  showMistakes?: boolean // the row shows the mistakes instead of the replies
  onToggleMistakes?: () => void
  activeUci?: string | null // the mistake being shown on the board
  onPickMistake?: (uci: string) => void // show (or hide, when active) that mistake and your punish
}

/**
 * The row under the Explore board: one chip per reply at the cursor (`{reply} {share}` over `→ {your move}`),
 * or, at the end of a line, "End of line" with "Practise this line". Hover or focus highlights a chip's arrow.
 * With mistakes at the position (a leaf's too), a dimmed "?" chip ends the row; it swaps the row for the mistakes
 * (`{mistake}? {share}` over `→ {punish}!`) and a chip back. The row keeps one height either way (Explore fits one screen).
 */
export function ReplyChips({
  options,
  hoveredId,
  onHover,
  onPick,
  onPractise,
  onPlayOn,
  botRating,
  mistakes = [],
  ply = 0,
  showMistakes = false,
  onToggleMistakes,
  activeUci = null,
  onPickMistake,
}: ReplyChipsProps) {
  // The "?" chip ends the row (the replies, or the end of the line) when the position has mistakes.
  const toggle = mistakes.length > 0 && (
    <button
      type="button"
      className="reply-option mistakes-toggle"
      data-testid="mistakes-toggle"
      aria-label={`Common mistakes: ${mistakes.length}`}
      title="Common mistakes"
      onClick={onToggleMistakes}
    >
      <span className="mistakes-toggle-mark">?</span>
      <span className="mistakes-toggle-count">{mistakes.length}</span>
    </button>
  )
  if (showMistakes && mistakes.length > 0) {
    return (
      <div className="reply-options reply-options--mistakes" role="group" aria-label="Common mistakes" data-testid="mistake-options">
        {mistakes.map((m) => (
          <button
            key={m.uci}
            type="button"
            className="reply-option mistake-option"
            data-testid="mistake-option"
            data-uci={m.uci}
            aria-pressed={m.uci === activeUci}
            onClick={() => onPickMistake?.(m.uci)}
          >
            <span className="reply-option-head">
              <span className="reply-option-move" data-testid="mistake-move">
                {moveLabel(ply, m.san)}?
              </span>
              <span className="reply-option-share">{formatPercent(m.share)}</span>
            </span>
            <span className="reply-option-yours" data-testid="mistake-punish">
              → {moveLabel(ply + 1, m.punish.san)}!
            </span>
          </button>
        ))}
        <button type="button" className="reply-option mistakes-back" data-testid="mistakes-back" onClick={onToggleMistakes}>
          <span className="reply-option-move">{options.length === 0 ? '← End of line' : '← Replies'}</span>
          <span className="reply-option-yours">Common mistakes shown</span>
        </button>
      </div>
    )
  }
  if (options.length === 0) {
    const end = (
      <div className="reply-options--end" data-testid="end-of-line">
        <span className="end-of-line-text">End of line</span>
        <button type="button" className="btn-primary practise-line" data-testid="practise-line" onClick={onPractise}>
          Practise this line
        </button>
        {onPlayOn && (
          <button type="button" className="btn-secondary practise-line" data-testid="play-on" data-bot-rating={botRating} onClick={onPlayOn}>
            Play on
          </button>
        )}
      </div>
    )
    return (
      <div className="reply-options reply-options--leaf" data-has-mistakes={mistakes.length > 0 ? 'true' : undefined}>
        {end}
        {toggle}
      </div>
    )
  }
  return (
    <div
      className="reply-options"
      role="group"
      aria-label="Replies"
      data-testid="reply-options"
      data-has-mistakes={mistakes.length > 0 ? 'true' : undefined}
    >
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
        </button>
      ))}
      {toggle}
    </div>
  )
}
