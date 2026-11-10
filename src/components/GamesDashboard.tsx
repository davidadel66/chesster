import { useMemo, useState } from 'react'
import {
  depthSeries,
  entriesOf,
  hotspotsOf,
  kpis,
  openingMix,
  scoreSplit,
  select,
  topOpening,
  unpractisedOf,
} from '../games/dashboard'
import type { DepthPoint, GameEntry, Hotspot, Selection } from '../games/dashboard'
import { openingById } from '../openings'
import type { OpeningConfig, Side } from '../openings'
import type { LeftFirst, Progress } from '../progress/progress'
import { moveLabel } from '../tree/format'
import { learnHash } from '../route'
import { focusOfGame } from '../games/review'
import type { ReviewFocus } from '../games/review'

interface GamesDashboardProps {
  progress: Progress
  /** Show game: the popup for a focus (a hotspot's games, or one game). */
  onReview: (opening: OpeningConfig, focus: ReviewFocus, games: GameEntry[]) => void
}

const pct = (x: number) => `${Math.round(100 * x)}%`
const SIDE_LABEL: Record<Side, string> = { white: 'White', black: 'Black' }
const LEFT_LABEL: Record<LeftFirst, string> = { you: 'you left', opponent: 'the opponent left', 'line-ended': 'stayed in book' }
const RESULT_LABEL = { win: 'W', draw: 'D', loss: 'L' } as const
const dateOf = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const nameOf = (id: string) => openingById(id)?.name ?? id

/**
 * The Your games report (gamification ticket 08): filters, KPIs, two charts, the top opening, hotspots, the
 * unpractised moves and the game list, all over the games you select.
 */
export function GamesDashboard({ progress, onReview }: GamesDashboardProps) {
  const [sel, setSel] = useState<Selection>({ openings: new Set(), sides: new Set() })
  const entries = useMemo(() => entriesOf(progress), [progress])
  const mix = useMemo(() => openingMix(entries), [entries])
  const selected = useMemo(() => select(entries, sel), [entries, sel])
  const k = kpis(selected)
  const series = depthSeries(selected)
  const split = scoreSplit(selected)
  const top = topOpening(selected)
  const spots = hotspotsOf(selected)
  const unpractised = unpractisedOf(progress, selected)

  const toggleOpening = (id: string) =>
    setSel((s) => {
      const openings = new Set(s.openings)
      if (openings.has(id)) openings.delete(id)
      else openings.add(id)
      return { ...s, openings }
    })
  const toggleSide = (side: Side) =>
    setSel((s) => {
      const sides = new Set(s.sides)
      if (sides.has(side)) sides.delete(side)
      else sides.add(side)
      return { ...s, sides }
    })
  const reviewGame = (entry: GameEntry) => {
    const opening = openingById(entry.game.openingId)
    if (opening) onReview(opening, focusOfGame(entry.game), [entry])
  }
  const reviewHotspot = (spot: Hotspot) => {
    const opening = openingById(spot.openingId)
    if (opening) onReview(opening, { ...spot, leftFirst: 'you' }, entries.filter((e) => spot.gameIds.includes(e.id)))
  }

  return (
    <div className="games-report" data-testid="games-report">
      <div className="games-filters" role="group" aria-label="Which games">
        {mix.map((m) => (
          <button
            key={m.openingId}
            type="button"
            className="games-filter"
            data-testid={`filter-opening-${m.openingId}`}
            aria-pressed={sel.openings.has(m.openingId)}
            onClick={() => toggleOpening(m.openingId)}
          >
            <span className="games-filter-name">
              {nameOf(m.openingId)} <span className="games-filter-side">as {SIDE_LABEL[m.side]}</span>
            </span>
            <span className="games-filter-share">{pct(m.share)}</span>
            <span className="games-filter-meter" aria-hidden="true">
              <span style={{ width: pct(m.share) }} />
            </span>
          </button>
        ))}
        <span className="games-filters-sides">
          {(['white', 'black'] as const).map((side) => (
            <button
              key={side}
              type="button"
              className="games-filter games-filter--side"
              data-testid={`filter-side-${side}`}
              aria-pressed={sel.sides.has(side)}
              onClick={() => toggleSide(side)}
            >
              <span className="side-swatch" data-side={side} aria-hidden="true" />
              {SIDE_LABEL[side]}
            </button>
          ))}
          {(sel.openings.size > 0 || sel.sides.size > 0) && (
            <button type="button" className="games-filter games-filter--clear" data-testid="filter-clear" onClick={() => setSel({ openings: new Set(), sides: new Set() })}>
              All games
            </button>
          )}
        </span>
      </div>

      <dl className="games-kpis">
        <Kpi label="Games" value={String(k.games)} testId="games-count" />
        <Kpi label="Score" value={pct(k.score)} testId="games-score" sub={`${k.wins}–${k.draws}–${k.losses}`} />
        <Kpi label="Stayed in book" value={pct(k.adherence)} testId="games-adherence" />
        <Kpi label="Book depth" value={`${(k.avgDepth / 2).toFixed(1)}`} testId="games-depth" sub="moves" />
        <Kpi label="Opponents off-tree" value={pct(k.offTree)} testId="games-off-tree" />
      </dl>

      <div className="games-charts">
        <section className="games-card games-chart" aria-labelledby="depth-chart-title">
          <h3 id="depth-chart-title">Where the book ended</h3>
          <p className="games-chart-caption">One bar per game, oldest first: how many moves stayed in book, and who left it.</p>
          {/* A new selection is a new chart: the tooltip and the tab stop start over. */}
          <DepthChart key={[...sel.openings, '|', ...sel.sides].join(',')} points={series} />
          <ul className="games-legend" aria-label="Legend">
            <li>
              <span className="games-swatch" data-left="you" /> You left
            </li>
            <li>
              <span className="games-swatch" data-left="opponent" /> The opponent left
            </li>
            <li>
              <span className="games-swatch" data-left="line-ended" /> Stayed in book
            </li>
          </ul>
        </section>
        <section className="games-card games-chart" aria-labelledby="split-chart-title">
          <h3 id="split-chart-title">Does staying in book pay?</h3>
          <p className="games-chart-caption">Your score when you stayed in the book against when you left it first.</p>
          <div className="score-split" data-testid="score-split">
            <SplitBar label="Stayed in book" games={split.stayed.games} score={split.stayed.score} left="line-ended" testId="split-stayed" />
            <SplitBar label="Left first" games={split.left.games} score={split.left.score} left="you" testId="split-left" />
          </div>
        </section>
      </div>

      {top && (
        <section className="games-card games-top" data-testid="games-top-opening" aria-label="Your most played opening">
          <div className="games-top-head">
            <div>
              <div className="micro-label">Most played</div>
              <h3 className="games-top-name">
                {nameOf(top.openingId)} <span className="games-filter-side">as {SIDE_LABEL[top.side]}</span>
              </h3>
            </div>
            <a href={learnHash(top.openingId, undefined, 'practice')} className="btn-primary" data-testid="top-practise">
              Practise
            </a>
          </div>
          <p className="games-top-stats" data-testid="games-top-stats">
            {top.count} of {k.games} {k.games === 1 ? 'game' : 'games'} ({pct(top.share)}) · score {pct(top.score)} · stayed in book {pct(top.adherence)} ·{' '}
            {spots.filter((s) => s.openingId === top.openingId).length} {spots.filter((s) => s.openingId === top.openingId).length === 1 ? 'hotspot' : 'hotspots'}
          </p>
        </section>
      )}

      {spots.length > 0 && (
        <section className="games-card games-block" aria-labelledby="hotspots-title">
          <h3 id="hotspots-title">Where you leave book</h3>
          <ul className="games-hotspots games-scroll">
            {spots.map((h) => (
              <li key={`${h.openingId}|${h.key}`} className="games-hotspot" data-testid="games-hotspot" data-count={h.count}>
                <span>
                  <span className="games-hotspot-opening">{nameOf(h.openingId)}</span> · instead of <strong>{moveLabel(h.atPly, h.taughtSan)}</strong> you played{' '}
                  {h.playedSans.join(', ')} · {h.count} {h.count === 1 ? 'game' : 'games'}
                </span>
                <span className="games-hotspot-actions">
                  <button type="button" className="btn-secondary games-action" data-testid="hotspot-review" onClick={() => reviewHotspot(h)}>
                    Show game
                  </button>
                  <a
                    href={learnHash(h.openingId, h.nodeId === null ? undefined : { node: h.nodeId, band: h.bandId }, 'practice')}
                    className="btn-secondary games-action"
                    data-testid="hotspot-practise"
                  >
                    Practise
                  </a>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {unpractised.length > 0 && (
        <section className="games-card games-block" aria-labelledby="unpractised-title">
          <h3 id="unpractised-title">Moves these games needed that you haven’t practised</h3>
          <p className="games-unpractised" data-testid="games-unpractised">
            {unpractised.map((u) => `${u.label} (${u.count})`).join(' · ')}
          </p>
        </section>
      )}

      <section className="games-card games-block" aria-labelledby="games-list-title">
        <h3 id="games-list-title">
          Games <span className="games-filter-side">{selected.length}</span>
        </h3>
        <ol className="games-list games-scroll" data-testid="games-list">
          {selected.map((entry) => (
            <li key={entry.id} className="games-row" data-testid="games-row" data-result={entry.game.result}>
              <span className="games-row-date">{dateOf(entry.game.playedAt)}</span>
              <span className="games-row-opening">
                <span className="side-swatch" data-side={entry.game.side} aria-hidden="true" />
                {nameOf(entry.game.openingId)}
              </span>
              <span className="games-row-result" data-result={entry.game.result} aria-label={entry.game.result}>
                {RESULT_LABEL[entry.game.result]}
              </span>
              <span className="games-row-depth">
                book to move {Math.max(1, Math.ceil(entry.game.inBookPlies / 2))} · {LEFT_LABEL[entry.game.leftFirst]}
                {entry.game.playedSan && entry.game.leftFirst !== 'line-ended' ? ` (${entry.game.playedSan})` : ''}
              </span>
              <button type="button" className="btn-secondary games-action" data-testid="row-review" onClick={() => reviewGame(entry)}>
                Show game
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function Kpi({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId: string }) {
  return (
    <div className="games-kpi">
      <dt>{label}</dt>
      <dd>
        <span data-testid={testId}>{value}</span>
        {sub && <span className="games-kpi-sub">{sub}</span>}
      </dd>
    </div>
  )
}

const CHART_W = 480
const CHART_H = 120
const PAD_TOP = 14
const MAX_BAR = 24
const GAP = 2

const tipText = (p: DepthPoint) => `${dateOf(p.playedAt)} · ${nameOf(p.openingId)} · ${Math.ceil(p.plies / 2)} moves in book · ${LEFT_LABEL[p.leftFirst]}`

/**
 * One column per game: height = plies in book, colour = who left; the tooltip on hover, keyboard focus or a
 * tap. The bars are one tab stop (the last one focused), ←/→ step between them.
 */
function DepthChart({ points }: { points: DepthPoint[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const [tabStop, setTabStop] = useState(0)
  const n = points.length
  if (n === 0) {
    return (
      <p className="games-chart-empty" data-testid="depth-chart-empty">
        No games in this selection.
      </p>
    )
  }
  const maxPlies = Math.max(1, ...points.map((p) => p.plies))
  const slot = CHART_W / n
  const bar = Math.min(MAX_BAR, Math.max(2, slot - GAP))
  const plot = CHART_H - PAD_TOP
  const h = (plies: number) => Math.max(1, (plies / maxPlies) * plot)
  const tip = hover === null ? null : points[hover]
  return (
    <div className="depth-chart-wrap">
      <svg className="depth-chart" viewBox={`0 0 ${CHART_W} ${CHART_H}`} role="group" aria-label="Plies in book per game" data-testid="depth-chart">
        <line className="depth-axis" x1="0" x2={CHART_W} y1={CHART_H - 0.5} y2={CHART_H - 0.5} />
        {points.map((p, i) => {
          const x = i * slot + (slot - bar) / 2
          const height = h(p.plies)
          return (
            <rect
              key={p.id}
              className="depth-bar"
              data-testid="depth-bar"
              data-left={p.leftFirst}
              data-plies={p.plies}
              x={x}
              y={CHART_H - height}
              width={bar}
              height={height}
              rx={Math.min(4, bar / 2)}
              tabIndex={i === Math.min(tabStop, n - 1) ? 0 : -1}
              role="img"
              aria-label={tipText(p)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => {
                setHover(i)
                setTabStop(i)
              }}
              onKeyDown={(e) => {
                const next = e.key === 'ArrowRight' ? e.currentTarget.nextElementSibling : e.key === 'ArrowLeft' ? e.currentTarget.previousElementSibling : null
                if (next instanceof SVGRectElement) {
                  e.preventDefault()
                  next.focus()
                }
              }}
              onBlur={() => setHover(null)}
              onClick={() => setHover(i)}
            >
              <title>{tipText(p)}</title>
            </rect>
          )
        })}
        <text className="depth-max" x={CHART_W} y={10} textAnchor="end">
          {Math.ceil(maxPlies / 2)} moves
        </text>
      </svg>
      <div className="depth-tooltip" data-testid="depth-tooltip" aria-live="polite">
        {tip ? `${tipText(tip)} · ${tip.result}` : 'Hover, tap or tab to a bar for the game'}
      </div>
    </div>
  )
}

function SplitBar({ label, games, score, left, testId }: { label: string; games: number; score: number; left: LeftFirst; testId: string }) {
  return (
    <div className="split-row" data-testid={testId} data-games={games}>
      <span className="split-label">
        {label} <span className="games-filter-side">{games} {games === 1 ? 'game' : 'games'}</span>
      </span>
      <span className="split-track" aria-hidden="true">
        <span className="split-fill" data-left={left} style={{ width: games === 0 ? '0%' : pct(score) }} />
      </span>
      <span className="split-value">{games === 0 ? '—' : pct(score)}</span>
    </div>
  )
}
