import { useState } from 'react'
import type { PointerEvent } from 'react'
import { formatPawns, formatPercent } from '../analysis/aggregate'
import { CURVE_MOVES, EXIT_MOVES, openingName } from '../analysis/book'
import type { BookExitBin, CurveSeries, DumbbellRow } from '../analysis/book'
import { SIDE_LABEL } from '../openings'
import { useWidth } from './useWidth'

/** The three ways a book ends, stacked from the bottom (spec "Who leaves the book, when"). */
const EXIT_KINDS = [
  { key: 'lineEnded', label: 'Line ended' },
  { key: 'opponent', label: 'Opponent left' },
  { key: 'you', label: 'You left' },
] as const

/** Stacked columns: per move the book ended, the games you left, the opponent left, or whose line ended. */
export function BookExitsChart({ bins }: { bins: BookExitBin[] }) {
  const [frame, width] = useWidth(420)
  const [hover, setHover] = useState<number | null>(null)
  const height = 180
  const pad = { top: 8, right: 4, bottom: 22, left: 26 }
  const plotH = height - pad.top - pad.bottom
  const slot = (width - pad.left - pad.right) / EXIT_MOVES
  const barW = Math.max(6, Math.min(24, slot - 6))
  const total = (b: BookExitBin) => b.you + b.opponent + b.lineEnded
  const top = Math.max(2, ...bins.map(total))
  const y = (v: number) => pad.top + plotH - (v / top) * plotH
  const ticks = [...new Set([0, Math.round(top / 2), top])]
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const i = Math.floor((e.clientX - box.left - pad.left) / slot)
    setHover(i >= 0 && i < EXIT_MOVES ? i : null)
  }
  const hovered = hover === null ? null : bins[hover]
  return (
    <div className="book-chart" ref={frame} data-testid="book-exits">
      <svg width={width} height={height} role="img" aria-label="Who leaves the book, by move" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="win-grid" x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
            <text className="win-axis" x={pad.left - 6} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {bins.map((b, i) => {
          const cx = pad.left + slot * i + slot / 2
          const segs = EXIT_KINDS.filter((k) => b[k.key] > 0)
          let acc = 0
          return (
            <g
              key={b.move}
              data-testid="book-exit-col"
              data-move={b.move}
              data-you={b.you}
              data-opponent={b.opponent}
              data-line-ended={b.lineEnded}
              opacity={hover === null || hover === i ? 1 : 0.55}
            >
              {segs.map((k, j) => {
                const y0 = y(acc)
                acc += b[k.key]
                const y1 = y(acc)
                const last = j === segs.length - 1
                const h = Math.max(1, y0 - y1 - (last ? 0 : 2)) // a 2px gap between segments
                const r = last ? Math.min(4, h / 2, barW / 2) : 0 // rounded only at the data end
                const x0 = cx - barW / 2
                const d = `M${x0},${y0}V${y0 - h + r}${r ? `a${r},${r} 0 0 1 ${r},${-r}` : ''}H${x0 + barW - r}${r ? `a${r},${r} 0 0 1 ${r},${r}` : ''}V${y0}Z`
                return <path key={k.key} className="book-exit-seg" data-kind={k.key} d={d} />
              })}
              {(slot >= 28 || (i % 2 === 0 && i !== EXIT_MOVES - 2) || i === EXIT_MOVES - 1) && (
                <text className="win-axis" x={cx} y={height - 6} textAnchor="middle">
                  {b.move === EXIT_MOVES ? `${EXIT_MOVES}+` : b.move}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {hovered && (
        <div className="win-tip" style={{ left: Math.max(0, Math.min(pad.left + slot * (hover! + 1), width - 150)), top: 0 }} aria-hidden="true">
          <strong>Move {hovered.move === EXIT_MOVES ? `${EXIT_MOVES}+` : hovered.move}</strong>
          {[...EXIT_KINDS].reverse().map((k) => (
            <div key={k.key}>
              <span className="book-key" data-kind={k.key} /> {hovered[k.key]} {k.label.toLowerCase()}
            </div>
          ))}
        </div>
      )}
      <div className="win-legend">
        {[...EXIT_KINDS].reverse().map((k) => (
          <span key={k.key}>
            <span className="book-key" data-kind={k.key} />
            {k.label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Your k-th move after the book: the chosen opening's accuracy in colour, your other openings in grey. */
export function AfterBookCurve({ series, focus }: { series: CurveSeries[]; focus: string }) {
  const [frame, width] = useWidth(420)
  const [hover, setHover] = useState<number | null>(null)
  const height = 180
  const pad = { top: 10, right: 30, bottom: 22, left: 30 }
  const values = series.flatMap((s) => s.points.filter((p): p is number => p !== null))
  const lo = Math.min(50, Math.floor(Math.min(100, ...values) / 10) * 10)
  const x = (k: number) => pad.left + (k / (CURVE_MOVES - 1)) * (width - pad.left - pad.right)
  const y = (v: number) => pad.top + ((100 - v) / (100 - lo)) * (height - pad.top - pad.bottom)
  const path = (points: (number | null)[]) =>
    points.map((p, k) => (p === null ? '' : `${k === 0 || points[k - 1] === null ? 'M' : 'L'}${x(k).toFixed(1)},${y(p).toFixed(1)}`)).join('')
  const chosen = series.find((s) => s.openingId === focus) ?? null
  const ordered = [...series.filter((s) => s !== chosen), ...(chosen ? [chosen] : [])] // the chosen one on top
  const lastK = chosen ? chosen.points.findLastIndex((p) => p !== null) : -1
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const k = Math.round(((e.clientX - box.left - pad.left) / (width - pad.left - pad.right)) * (CURVE_MOVES - 1))
    setHover(Math.max(0, Math.min(CURVE_MOVES - 1, k)))
  }
  return (
    <div className="book-chart" ref={frame} data-testid="after-book-curve">
      <svg width={width} height={height} role="img" aria-label="Accuracy of your moves after the book" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {[lo, (lo + 100) / 2, 100].map((t) => (
          <g key={t}>
            <line className="win-grid" x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
            <text className="win-axis" x={pad.left - 6} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {hover !== null && <line className="win-cross" x1={x(hover)} x2={x(hover)} y1={pad.top} y2={height - pad.bottom} />}
        {ordered.map((s) => (
          <path key={s.openingId} className="book-curve-line" data-testid="curve-line" data-opening={s.openingId} data-focus={s === chosen || undefined} d={path(s.points)} />
        ))}
        {chosen?.points.map((p, k) => p !== null && <circle key={k} className="book-curve-dot" cx={x(k)} cy={y(p)} r={4} data-testid="curve-dot" />)}
        {chosen && lastK >= 0 && (
          <text className="book-value" x={x(lastK) + 8} y={y(chosen.points[lastK]!) + 4}>
            {Math.round(chosen.points[lastK]!)}
          </text>
        )}
        {Array.from({ length: CURVE_MOVES }, (_, k) => (
          <text key={k} className="win-axis" x={x(k)} y={height - 6} textAnchor="middle">
            {k + 1}
          </text>
        ))}
      </svg>
      {hover !== null && (
        <div className="win-tip" style={{ left: Math.max(0, Math.min(x(hover) + 10, width - 190)), top: 0 }} aria-hidden="true">
          <strong>Move {hover + 1} after the book</strong>
          {[...(chosen ? [chosen] : []), ...series.filter((s) => s !== chosen)].map((s) => (
            <div key={s.openingId}>
              <span className="book-key-line" data-focus={s === chosen || undefined} /> {openingName(s.openingId)} {formatPercent(s.points[hover])}
            </div>
          ))}
        </div>
      )}
      <div className="win-legend">
        {chosen && (
          <span>
            <span className="book-key-line" data-focus />
            {openingName(focus)}
          </span>
        )}
        {series.some((s) => s !== chosen) && (
          <span>
            <span className="book-key-line" />
            Other openings
          </span>
        )}
      </div>
    </div>
  )
}

/** Per opening: the eval just after the book (ring) and when the middlegame starts (dot), red when worse. */
export function Dumbbell({ rows, focus, onPick }: { rows: DumbbellRow[]; focus: string; onPick: (id: string) => void }) {
  const [frame, width] = useWidth(640)
  const [hover, setHover] = useState<string | null>(null)
  const narrow = width < 520
  const labelW = narrow ? 128 : 200
  const rowH = 40
  const right = 16
  const reach = Math.max(1, Math.ceil(Math.max(...rows.flatMap((r) => [Math.abs(r.exitEval), Math.abs(r.middlegameEval)])))) // whole pawns
  const x = (v: number) => labelW + ((v + reach) / (2 * reach)) * (width - labelW - right)
  const height = rows.length * rowH + 24
  const ticks = narrow ? [-reach, 0, reach] : [-reach, -reach / 2, 0, reach / 2, reach]
  const hovered = rows.find((r) => r.openingId === hover) ?? null
  return (
    <div className="book-chart" ref={frame} data-testid="dumbbell">
      <svg width={width} height={height} role="group" aria-label="Eval just after the book and when the middlegame starts, per opening">
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? 'win-mid' : 'win-grid'} x1={x(t)} x2={x(t)} y1={0} y2={height - 20} />
            <text className="win-axis" x={x(t)} y={height - 4} textAnchor="middle">
              {t === 0 ? '0' : formatPawns(t)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cy = i * rowH + rowH / 2
          const on = r.openingId === focus
          return (
            <g
              key={r.openingId}
              className="dumbbell-row"
              data-testid="dumbbell-row"
              data-opening={r.openingId}
              data-worse={r.worse || undefined}
              data-on={on || undefined}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${openingName(r.openingId)} as ${SIDE_LABEL[r.side]} · ${r.games} games: ${formatPawns(r.exitEval)} after the book, ${formatPawns(r.middlegameEval)} at the middlegame`}
              onClick={() => onPick(r.openingId)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                onPick(r.openingId)
              }}
              onPointerEnter={() => setHover(r.openingId)}
              onPointerLeave={() => setHover(null)}
            >
              <rect className="win-dot-hit" x={0} y={cy - rowH / 2} width={width} height={rowH} />
              <text className="book-label" x={0} y={cy - 1}>
                {openingName(r.openingId)}
              </text>
              {/* A space between the two lines: the row's text then reads as the start of its name (axe: label-content-name-mismatch). */}
              {' '}
              <text className="win-axis" x={0} y={cy + 13}>
                as {SIDE_LABEL[r.side]} · {r.games} games
              </text>
              <line className="dumbbell-bar" x1={x(r.exitEval)} x2={x(r.middlegameEval)} y1={cy} y2={cy} />
              <circle className="dumbbell-exit" cx={x(r.exitEval)} cy={cy} r={5} />
              <circle className="dumbbell-middle" cx={x(r.middlegameEval)} cy={cy} r={6} />
            </g>
          )
        })}
      </svg>
      {hovered && (
        <div className="win-tip" style={{ left: Math.max(0, Math.min(x(hovered.middlegameEval) + 12, width - 200)), top: rows.indexOf(hovered) * rowH + rowH }} aria-hidden="true">
          <strong>{openingName(hovered.openingId)}</strong>
          <div>{formatPawns(hovered.exitEval)} after the book</div>
          <div>{formatPawns(hovered.middlegameEval)} at the middlegame</div>
        </div>
      )}
      <div className="win-legend">
        <span>
          <span className="book-key-ring" />
          After the book
        </span>
        <span>
          <span className="book-key-dot" data-worse />
          Middlegame, worse
        </span>
        <span>
          <span className="book-key-dot" />
          better
        </span>
      </div>
    </div>
  )
}
