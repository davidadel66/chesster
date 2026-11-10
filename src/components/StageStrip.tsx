import { useRef } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'
import { STAGE_LABEL, focusOf, stageMeta, stageValue } from '../analysis/aggregate'
import type { StageFocus, StageRow } from '../analysis/aggregate'

/** The narrowest a segment gets, in plies, so a short stage still reads. */
const MIN_GROW = 6

/**
 * The stage strip (game-analysis spec "The strip"): a tablist of the four stages, each as wide as its average
 * length, led by its eval change a game (Book: the move it lasts to; the headline metric), its accuracy beside it. Book and After book select
 * together. A stage reached by too few games shows "–" and its count.
 */
export function StageStrip({ rows, focus, onFocus }: { rows: StageRow[]; focus: StageFocus; onFocus: (f: StageFocus) => void }) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const first = rows.findIndex((r) => focusOf(r.stage) === focus)
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (step === 0) return
    e.preventDefault()
    const next = (i + step + rows.length) % rows.length
    tabs.current[next]?.focus()
    onFocus(focusOf(rows[next].stage))
  }
  return (
    <div className="stage-strip" role="tablist" aria-label="Stages" data-testid="stage-strip">
      {rows.map((r, i) => {
        const selected = focusOf(r.stage) === focus
        return (
          <button
            key={r.stage}
            ref={(el) => {
              tabs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`stage-tab-${r.stage}`}
            aria-selected={selected}
            aria-controls="stage-panel"
            tabIndex={i === first ? 0 : -1}
            className="stage-seg"
            data-stage={r.stage}
            data-testid={`stage-${r.stage}`}
            style={{ '--grow': Math.max(r.avgPlies, MIN_GROW) } as CSSProperties}
            onClick={() => onFocus(focusOf(r.stage))}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className="stage-seg-bar" aria-hidden="true" />
            <span className="stage-seg-name">{STAGE_LABEL[r.stage]}</span>
            <span className="stage-seg-value" data-testid="stage-value">
              {stageValue(r)}
            </span>
            <span className="stage-seg-meta" data-testid="stage-meta">
              {stageMeta(r)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
