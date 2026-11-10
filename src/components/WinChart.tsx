import { useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { STAGE_LABEL } from '../analysis/aggregate'
import { GRADE_LABEL, MARKED, moveNumberAt } from '../analysis/oneGame'
import type { GameDrill, MarkedGrade } from '../analysis/oneGame'

const HEIGHT = 220
const PAD = { top: 26, right: 10, bottom: 10, left: 36 }
/** Dot radius by grade: size repeats the colour, so the grade never rests on colour alone. */
const RADIUS: Record<MarkedGrade, number> = { inaccuracy: 4, error: 5.5, blunder: 7 }
/** A band narrower than this (px) gets no name above it. */
const NAME_MIN = 70

/** The element's width, followed as it resizes. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => el.clientWidth > 0 && setWidth(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/**
 * One game's winning chances, your view (game-analysis spec "One game"): the line through every position, the
 * stages as bands, the book exit as a vertical, a dot on each of your inaccuracies, errors and blunders (click
 * or Enter picks it), and a crosshair with the move under the pointer.
 */
export function WinChart({ drill, picked, onPick }: { drill: GameDrill; picked: number | null; onPick: (ply: number) => void }) {
  const [frame, width] = useWidth(640)
  const [hover, setHover] = useState<number | null>(null) // a position, 1..n
  const n = Math.max(1, drill.points.length - 1)
  const plotW = Math.max(1, width - PAD.left - PAD.right)
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (pos: number) => PAD.left + (pos / n) * plotW
  const y = (pct: number) => PAD.top + ((100 - pct) / 100) * plotH
  const line = drill.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join('')
  const area = `${line}L${x(n)},${y(50)}L${x(0)},${y(50)}Z`

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setHover(Math.max(1, Math.min(n, Math.round(((e.clientX - box.left - PAD.left) / plotW) * n))))
  }
  const hovered = hover === null ? null : drill.moves[hover - 1]

  return (
    <div className="win-chart" ref={frame} data-testid="win-chart">
      <svg width={width} height={HEIGHT} role="img" aria-label="Your winning chances" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {drill.bands.map((b) => (
          <g key={b.stage} data-stage={b.stage} className="win-band" data-testid="win-band">
            <rect className="win-band-fill" x={x(b.start)} y={PAD.top} width={x(b.end) - x(b.start)} height={plotH} />
            <rect className="win-band-bar" x={x(b.start)} y={PAD.top - 8} width={Math.max(0, x(b.end) - x(b.start) - 2)} height={4} rx={2} />
            {x(b.end) - x(b.start) >= NAME_MIN && (
              <text className="win-axis" x={x(b.start) + 2} y={PAD.top - 13}>
                {STAGE_LABEL[b.stage]}
              </text>
            )}
          </g>
        ))}
        {[0, 50, 100].map((t) => (
          <g key={t}>
            <line className={t === 50 ? 'win-mid' : 'win-grid'} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="win-axis" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {t}%
            </text>
          </g>
        ))}
        <path className="win-area" d={area} />
        <path className="win-line" d={line} />
        {drill.bookExit !== null && (
          <g data-testid="win-book-exit">
            <line className="win-exit" x1={x(drill.bookExit)} x2={x(drill.bookExit)} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
            <text className="win-axis" x={x(drill.bookExit) + 4} y={HEIGHT - PAD.bottom - 6}>
              out of book · move {moveNumberAt(drill.bookExit)}
            </text>
          </g>
        )}
        {hovered && (
          <line className="win-cross" x1={x(hovered.ply + 1)} x2={x(hovered.ply + 1)} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
        )}
        {drill.dots.map((m) => {
          const on = m.ply === picked
          return (
            <g
              key={m.ply}
              className="win-dot"
              data-grade={m.grade}
              data-testid="win-dot"
              data-ply={m.ply}
              role="button"
              tabIndex={0}
              aria-label={`${m.label}, ${m.grade}`}
              aria-pressed={on}
              onClick={() => onPick(m.ply)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                onPick(m.ply)
              }}
            >
              <circle cx={x(m.ply + 1)} cy={y(m.after)} r={12} className="win-dot-hit" />
              <circle cx={x(m.ply + 1)} cy={y(m.after)} r={RADIUS[m.grade as MarkedGrade] + (on ? 2 : 0)} className="win-dot-mark" data-on={on || undefined} />
            </g>
          )
        })}
      </svg>
      {hovered && (
        <div className="win-tip" style={{ left: Math.max(0, Math.min(x(hovered.ply + 1) + 10, width - 150)), top: PAD.top }} aria-hidden="true">
          <strong>{hovered.label}</strong> {Math.round(hovered.after)}%
        </div>
      )}
      <div className="win-legend" aria-hidden="true">
        <span>
          <span className="win-key-line" />
          Your winning chances
        </span>
        {MARKED.map((g) => (
          <span key={g}>
            <span className="win-key-dot" data-grade={g} />
            {GRADE_LABEL[g]}
          </span>
        ))}
      </div>
    </div>
  )
}
