import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { STAGE_LABEL, formatPawns } from '../analysis/aggregate'
import type { AnalysedGame, StageRow } from '../analysis/aggregate'
import { blunderMeta, blunders, errorsByMove, evalScale, stageNumbers } from '../analysis/laterStages'
import type { BlunderCard, MoveBin } from '../analysis/laterStages'
import { GRADE_LABEL } from '../analysis/oneGame'
import { STAGES } from '../analysis/stages'
import { Board } from './StudyBoard'

const LAST_MOVE: CSSProperties = { background: 'var(--last-move)' }

interface LaterStageProps {
  stage: 'middlegame' | 'endgame'
  /** The selection's `stageRows`. */
  rows: StageRow[]
  /** The selection's games. */
  games: AnalysedGame[]
  now: number
  /** Opens the one-game dialog at a ply (GamesAnalysis's `showGame`). */
  onShow: (id: string, ply: number) => void
}

/**
 * The Middlegame or Endgame view (game-analysis spec "The page" 5): the stage's four numbers, your biggest
 * blunders there as board pairs with Show game, your errors by move number and the eval change of every stage.
 * Shown only when enough games reached the stage.
 */
export function LaterStage({ stage, rows, games, now, onShow }: LaterStageProps) {
  const row = rows.find((r) => r.stage === stage)!
  const numbers = stageNumbers(row)
  const worst = useMemo(() => blunders(games, stage), [games, stage])
  const bins = useMemo(() => errorsByMove(games), [games])
  return (
    <div className="later-stage" data-testid="later-stage">
      <dl className="later-kpis" data-testid="later-kpis">
        <div>
          <dt>Accuracy</dt>
          <dd data-testid="later-accuracy">{numbers.accuracy}</dd>
        </div>
        <div>
          <dt>Eval a game</dt>
          <dd data-testid="later-eval">{numbers.evalChange}</dd>
        </div>
        <div>
          <dt>Errors + blunders / 100 moves</dt>
          <dd data-testid="later-errors">{numbers.errors}</dd>
        </div>
        <div>
          <dt>Games reached</dt>
          <dd data-testid="later-games">{numbers.games}</dd>
        </div>
      </dl>
      <section className="games-card later-section" aria-labelledby="later-blunders-title" data-testid="later-blunders">
        <h3 id="later-blunders-title">Biggest blunders</h3>
        {worst.length === 0 ? (
          <div className="later-none" data-testid="later-blunders-none">
            None
          </div>
        ) : (
          <ol className="later-blunders">
            {worst.map((c) => (
              <li key={`${c.id}:${c.move.ply}`} className="later-blunder" data-testid="blunder" data-id={c.id} data-ply={c.move.ply}>
                <div className="later-blunder-meta" data-testid="blunder-meta">
                  {blunderMeta(c, now)}
                </div>
                <BlunderBoards card={c} />
                <button type="button" className="btn-secondary later-show" data-testid="blunder-show" onClick={() => onShow(c.id, c.move.ply)}>
                  Show game
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
      <div className="later-charts">
        <section className="games-card later-section" aria-labelledby="later-moves-title" data-testid="later-errors-by-move">
          <h3 id="later-moves-title">Errors by move</h3>
          <ErrorsByMove bins={bins} />
        </section>
        <section className="games-card later-section" aria-labelledby="later-evals-title" data-testid="later-eval-by-stage">
          <h3 id="later-evals-title">Eval by stage</h3>
          <EvalByStage rows={rows} focus={stage} />
        </section>
      </div>
    </div>
  )
}

/** The position after the blunder beside the one after the best move. */
function BlunderBoards({ card }: { card: BlunderCard }) {
  const { move } = card
  const boards = [{ key: 'played', caption: 'Played', label: move.label, uci: move.uci, fen: card.fenPlayed }]
  if (card.fenBest !== null && card.bestLabel !== null) boards.push({ key: 'best', caption: 'Best', label: card.bestLabel, uci: move.bestUci!, fen: card.fenBest })
  return (
    <div className="later-boards">
      {boards.map((b) => (
        <figure key={b.key} className="game-board later-board" data-testid={`blunder-board-${b.key}`} data-fen={b.fen}>
          <figcaption>
            <span className="game-board-caption">{b.caption}</span> {b.label}
          </figcaption>
          <Board
            fen={b.fen}
            orientation={card.game.game.side}
            inert
            options={{
              id: `blunder-${card.id}-${move.ply}-${b.key}`,
              allowDragging: false,
              squareStyles: { [b.uci.slice(0, 2)]: LAST_MOVE, [b.uci.slice(2, 4)]: LAST_MOVE },
              showNotation: false,
            }}
          />
        </figure>
      ))}
    </div>
  )
}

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

/** A bar with a rounded data end (top) and a square base. */
function topBar(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}v${-(h - r)}a${r},${r} 0 0 1 ${r},${-r}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - r}Z`
}

/** A horizontal bar with a rounded data end, to the right (`dir` 1) or the left (−1) of `x0`. */
function sideBar(x0: number, y: number, w: number, h: number, dir: 1 | -1): string {
  const r = Math.min(4, w, h / 2)
  return dir === 1
    ? `M${x0},${y}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - r)}Z`
    : `M${x0},${y}h${-(w - r)}a${r},${r} 0 0 0 ${-r},${r}v${h - 2 * r}a${r},${r} 0 0 0 ${r},${r}h${w - r}Z`
}

const binTick = (b: MoveBin) => (b.to === null ? `${b.from}+` : String(b.from))
const binLabel = (b: MoveBin) => (b.to === null ? binTick(b) : `${b.from}–${b.to}`)
const GAP = 2 // the surface gap between stacked fills

const MOVES_H = 210
const MOVES_PAD = { top: 10, right: 4, bottom: 44, left: 30 }

/**
 * Your errors and blunders per 100 of your moves, by move number in bins of five (blunders at the base, errors
 * above), each bin's stage mix as a thin strip under it. A bin under 10 of your moves draws no bar.
 */
function ErrorsByMove({ bins }: { bins: MoveBin[] }) {
  const [frame, width] = useWidth(480)
  const [hover, setHover] = useState<number | null>(null)
  const plotH = MOVES_H - MOVES_PAD.top - MOVES_PAD.bottom
  const top = Math.max(5, ...bins.map((b) => (b.per100 ? b.per100.errors + b.per100.blunders : 0)))
  const step = top > 40 ? 20 : top > 20 ? 10 : 5
  const max = Math.ceil((top * 1.1) / step) * step // headroom above the tallest bar
  const slot = (width - MOVES_PAD.left - MOVES_PAD.right) / bins.length
  const bw = Math.max(4, Math.min(28, slot - 6))
  const y = (v: number) => MOVES_PAD.top + plotH - (v / max) * plotH
  const every = slot < 30 ? 2 : 1
  const hovered = hover === null ? null : bins[hover]
  return (
    <div className="later-chart" ref={frame}>
      <svg width={width} height={MOVES_H} role="img" aria-label="Errors and blunders per 100 moves, by move number" onPointerLeave={() => setHover(null)}>
        {Array.from({ length: max / step + 1 }, (_, i) => i * step).map((t) => (
          <g key={t}>
            <line className={t === 0 ? 'later-base' : 'later-grid'} x1={MOVES_PAD.left} x2={width - MOVES_PAD.right} y1={y(t)} y2={y(t)} />
            <text className="win-axis" x={MOVES_PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {bins.map((b, i) => {
          const cx = MOVES_PAD.left + slot * i + slot / 2
          const x0 = cx - bw / 2
          const bl = b.per100?.blunders ?? 0
          const er = b.per100?.errors ?? 0
          const blH = y(0) - y(bl)
          const erH = y(bl) - y(bl + er) - (bl > 0 ? GAP : 0)
          const errorDrawn = er > 0 && erH > 0
          let sx = x0
          return (
            <g key={b.from} data-testid="move-bin" data-from={b.from} onPointerEnter={() => setHover(i)}>
              <rect className="later-hit" x={cx - slot / 2} y={0} width={slot} height={MOVES_H} />
              {bl > 0 && <path className="later-bar" data-grade="blunder" d={errorDrawn ? `M${x0},${y(0)}h${bw}v${-blH}h${-bw}Z` : topBar(x0, y(bl), bw, blH)} />}
              {errorDrawn && <path className="later-bar" data-grade="error" d={topBar(x0, y(bl + er), bw, erH)} />}
              {b.moves > 0 &&
                STAGES.map((s) => {
                  const w = (b.mix[s] / b.moves) * bw
                  if (w <= 0) return null
                  const seg = <rect key={s} className="later-mix" data-stage={s} x={sx} y={y(0) + 6} width={Math.max(0.5, w - 1)} height={5} />
                  sx += w
                  return seg
                })}
              {(i % every === 0 || b.to === null) && (
                <text className="win-axis" x={cx} y={y(0) + 26} textAnchor="middle">
                  {binTick(b)}
                </text>
              )}
            </g>
          )
        })}
        <text className="win-axis" x={width - MOVES_PAD.right} y={MOVES_H - 2} textAnchor="end">
          move →
        </text>
      </svg>
      {hovered && (
        <div className="win-tip later-tip" style={{ left: Math.max(0, Math.min(MOVES_PAD.left + slot * (hover! + 0.5) + 12, width - 170)), top: MOVES_PAD.top }} aria-hidden="true">
          <strong>Moves {binLabel(hovered)}</strong>
          {hovered.per100 ? (
            <>
              <div>
                {GRADE_LABEL.blunder}s {hovered.per100.blunders.toFixed(1)}
              </div>
              <div>
                {GRADE_LABEL.error}s {hovered.per100.errors.toFixed(1)}
              </div>
            </>
          ) : null}
          <div className="later-tip-sub">
            {hovered.moves} {hovered.moves === 1 ? 'move' : 'moves'}
          </div>
        </div>
      )}
      <div className="win-legend" aria-hidden="true">
        {(['error', 'blunder'] as const).map((g) => (
          <span key={g}>
            <span className="later-key" data-grade={g} />
            {GRADE_LABEL[g]}s
          </span>
        ))}
        {STAGES.map((s) => (
          <span key={s}>
            <span className="later-key later-key-stage" data-stage={s} />
            {STAGE_LABEL[s]}
          </span>
        ))}
      </div>
      <table className="visually-hidden">
        <caption>Errors and blunders per 100 of your moves</caption>
        <thead>
          <tr>
            <th scope="col">Moves</th>
            <th scope="col">Errors</th>
            <th scope="col">Blunders</th>
            <th scope="col">Your moves</th>
          </tr>
        </thead>
        <tbody>
          {bins.map((b) => (
            <tr key={b.from}>
              <th scope="row">{binLabel(b)}</th>
              <td>{b.per100 ? b.per100.errors.toFixed(1) : '–'}</td>
              <td>{b.per100 ? b.per100.blunders.toFixed(1) : '–'}</td>
              <td>{b.moves}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const EVAL_ROW = 36
const EVAL_LABEL = 104
const EVAL_VALUE = 44 // room for the value beside the bar's end

/** The eval change a game of every stage as bars either side of zero (red a loss, blue a gain), the focused one strong. */
function EvalByStage({ rows, focus }: { rows: StageRow[]; focus: StageRow['stage'] }) {
  const [frame, width] = useWidth(420)
  const [hover, setHover] = useState<number | null>(null)
  const lim = evalScale(rows)
  const half = Math.max(20, (width - EVAL_LABEL) / 2 - EVAL_VALUE)
  const mid = EVAL_LABEL + (width - EVAL_LABEL) / 2
  const h = rows.length * EVAL_ROW + 22
  const hovered = hover === null ? null : rows[hover]
  return (
    <div className="later-chart" ref={frame}>
      <svg width={width} height={h} role="img" aria-label="Eval change a game, by stage" onPointerLeave={() => setHover(null)}>
        <line className="later-base" x1={mid} x2={mid} y1={0} y2={h - 20} />
        <text className="win-axis" x={mid - 8} y={h - 4} textAnchor="end">
          ← lost
        </text>
        <text className="win-axis" x={mid + 8} y={h - 4}>
          gained →
        </text>
        {rows.map((r, i) => {
          const cy = i * EVAL_ROW + EVAL_ROW / 2
          const v = r.evalChange
          const w = v === null ? 0 : (Math.abs(v) / lim) * half
          const dir = v !== null && v < 0 ? -1 : 1
          const value = v === null ? '–' : formatPawns(v)
          return (
            <g
              key={r.stage}
              className="later-eval-row"
              data-stage={r.stage}
              data-focused={r.stage === focus || undefined}
              data-testid="eval-row"
              onPointerEnter={() => setHover(i)}
            >
              <rect className="later-hit" x={0} y={cy - EVAL_ROW / 2} width={width} height={EVAL_ROW} />
              <rect className="later-eval-key" x={0} y={cy - 5} width={10} height={10} rx={2} />
              <text className="later-eval-label" x={16} y={cy + 4}>
                {STAGE_LABEL[r.stage]}
              </text>
              {w > 0.5 && <path className="later-eval-bar" data-dir={dir === 1 ? 'gain' : 'loss'} d={sideBar(mid, cy - 9, w, 18, dir)} />}
              <text className="later-eval-value" data-testid="eval-value" x={dir === 1 ? mid + w + 6 : Math.max(EVAL_LABEL + EVAL_VALUE - 6, mid - w - 6)} y={cy + 4} textAnchor={dir === 1 ? 'start' : 'end'}>
                {value}
              </text>
            </g>
          )
        })}
      </svg>
      {hovered && (
        <div className="win-tip later-tip" style={{ left: Math.max(0, Math.min(mid + 12, width - 170)), top: (hover! + 1) * EVAL_ROW }} aria-hidden="true">
          <strong>{STAGE_LABEL[hovered.stage]}</strong> {hovered.evalChange === null ? '–' : `${formatPawns(hovered.evalChange)} a game`}
          <div className="later-tip-sub">
            {hovered.games} {hovered.games === 1 ? 'game' : 'games'}
          </div>
        </div>
      )}
    </div>
  )
}
