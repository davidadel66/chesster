import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { MiniBoard } from '../components/MiniBoard'
import type { BandId, OpeningConfig } from '../openings'
import { formatPercent, moveLabel, sanLine } from '../tree/format'
import type { OpeningBandStats } from '../tree/stats'
import { AnimatedBoard } from './AnimatedBoard'
import { layoutBranches } from './branchLayout'
import type { LaidNode, StageSize } from './branchLayout'
import { DRAW_MS, FLATTEN_MS, STAGGER_MS, galleryTimeline } from './timeline'
import type { GalleryPhase } from './timeline'

const BOARD_PX = 440
const TILTED = 'perspective(1400px) translate(0px, 0px) scale(1) rotateX(52deg) rotateZ(-10deg)'
const LEVEL1_PHASES: GalleryPhase[] = ['branch1', 'branch2', 'done']
const LEVEL2_PHASES: GalleryPhase[] = ['branch2', 'done']

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const box = (n: LaidNode): CSSProperties => ({ left: n.x, top: n.y, width: n.w, height: n.h })
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` })

/** One opening × band: the trunk on a tilted board, which flattens into the root of its two-level reply tree. */
export function GalleryStage({ config, band, stats }: { config: OpeningConfig; band: BandId; stats: OpeningBandStats }) {
  const ref = useRef<HTMLElement>(null)
  const [reduced] = useState(prefersReducedMotion)
  const [size, setSize] = useState<StageSize | null>(null)
  const [phase, setPhase] = useState<GalleryPhase>(reduced ? 'done' : 'board3d')
  const [played, setPlayed] = useState(reduced ? config.trunk.length : 0)
  const trunk = config.trunk
  const trunkSan = useMemo(() => sanLine(trunk), [trunk])

  // Measured once per mount (window resizes are out of scope).
  useLayoutEffect(() => {
    const r = (ref.current as HTMLElement).getBoundingClientRect()
    setSize({ width: r.width, height: r.height })
  }, [])

  // Every event is scheduled at once, with absolute delays from the timeline: no chained timers.
  const measured = size !== null
  useEffect(() => {
    if (!measured || reduced) return
    const tl = galleryTimeline(trunk.length)
    const marks: [GalleryPhase, number][] = [
      ['flatten', tl.flattenAt],
      ['branch1', tl.branch1At],
      ['branch2', tl.branch2At],
      ['done', tl.doneAt],
    ]
    const ids = [
      ...tl.moveStarts.map((t, i) => window.setTimeout(() => setPlayed(i + 1), t)),
      ...marks.map(([p, t]) => window.setTimeout(() => setPhase(p), t)),
    ]
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [measured, reduced, trunk.length])

  const layout = useMemo(
    () => (size ? layoutBranches({ trunk, branches: stats.branches, stage: size }) : null),
    [size, trunk, stats.branches],
  )

  let content = null
  if (layout && size) {
    const { root } = layout
    const rootBoard = root.boardSize as number
    const flat = phase !== 'board3d'
    const boardStyle: CSSProperties = {
      left: (size.width - BOARD_PX) / 2,
      top: (size.height - BOARD_PX) / 2,
      transform: flat
        ? `perspective(1400px) translate(${root.x + rootBoard / 2 - size.width / 2}px, ${root.y + rootBoard / 2 - size.height / 2}px) scale(${rootBoard / BOARD_PX}) rotateX(0deg) rotateZ(0deg)`
        : TILTED,
      transition: flat ? `transform ${FLATTEN_MS}ms ease-in-out, box-shadow ${FLATTEN_MS}ms ease-in-out` : undefined,
    }
    const showL1 = LEVEL1_PHASES.includes(phase)
    const showL2 = LEVEL2_PHASES.includes(phase)
    const cards = layout.nodes.filter((n) => n.level === 1)
    const pills = layout.nodes.filter((n) => n.level === 2)
    const edges = layout.edges.filter((e) => (e.level === 1 ? showL1 : showL2))
    // Level-1 edge i and every level-2 edge under card i start i·STAGGER_MS into their phase; nodes appear as their edge ends.
    const cardIndex = new Map(cards.map((c, i) => [c.key, i]))
    const staggerOf = (cardKey: string) => (cardIndex.get(cardKey) ?? 0) * STAGGER_MS

    content = (
      <>
        <svg className="g-edges" width={size.width} height={size.height}>
          {edges.map((e) => (
            <path
              key={e.key}
              className={e.top ? 'g-edge g-edge--top' : 'g-edge'}
              d={e.path}
              pathLength={1}
              strokeWidth={e.width}
              style={delay(staggerOf(e.level === 1 ? e.to : e.from))}
            />
          ))}
        </svg>
        {showL1 && (
          <div className="g-node g-node--root" data-testid="gallery-node" data-level="0" data-key="root" style={box(root)}>
            <div className="g-root-label">Start · {moveLabel(trunk.length - 1, trunkSan[trunkSan.length - 1])}</div>
          </div>
        )}
        <div className={flat ? 'g-board3d g-board3d--flat' : 'g-board3d'} data-testid="g-board3d" style={boardStyle}>
          <AnimatedBoard moves={trunk} played={played} size={BOARD_PX} />
        </div>
        {showL1 &&
          cards.map((n, i) => (
            <div
              key={n.key}
              className="g-node g-card"
              data-testid="gallery-node"
              data-level="1"
              data-key={n.key}
              style={{ ...box(n), ...delay(i * STAGGER_MS + DRAW_MS) }}
            >
              <div className="g-card-label">
                {moveLabel(trunk.length, n.san as string)} · {formatPercent(n.share as number)}
              </div>
              <MiniBoard fen={n.fen} size={n.boardSize as number} />
              <div className="g-card-reply">{n.reply === null ? '' : `→ ${moveLabel(trunk.length + 1, n.reply)}`}</div>
            </div>
          ))}
        {showL2 &&
          pills.map((n) => (
            <div
              key={n.key}
              className="g-pill"
              data-testid="gallery-node"
              data-level="2"
              data-key={n.key}
              style={{ ...box(n), ...delay((n.parentIndex as number) * STAGGER_MS + DRAW_MS) }}
            >
              {moveLabel(trunk.length + 2, n.san as string)} · {formatPercent(n.share as number)}
            </div>
          ))}
      </>
    )
  }

  return (
    <section
      ref={ref}
      className={reduced ? 'g-stage g-reduced' : 'g-stage'}
      data-testid="gallery-stage"
      data-opening-id={config.id}
      data-band={band}
      data-phase={phase}
      data-scale={layout?.scale.toFixed(3)}
      style={{ '--s': layout?.scale ?? 1 } as CSSProperties}
    >
      {content}
    </section>
  )
}
