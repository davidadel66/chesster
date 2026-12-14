import { useMemo } from 'react'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { MiniBoard } from '../components/MiniBoard'
import { useWidth } from '../components/useWidth'
import type { OpeningConfig } from '../openings'
import { formatLine, formatPercent, moveLabel, replayUcis, sanLine } from '../tree/format'
import type { Branch } from '../tree/stats'
import { NARROW_TREE, WIDE_TREE, layoutLandingTree } from './treeLayout'
import type { LandingTreeNode } from './treeLayout'

const STAGGER_MS = 110 // between consecutive cards; their replies and edges follow their card

type Squares = readonly [string, string]

const squaresOf = (uci: string): Squares => [uci.slice(0, 2), uci.slice(2, 4)]

/**
 * The landing §01 diagram (inventory §2.2, ui-ux 06): the trunk's end on a root board, one card per reply (a mini
 * board alone with its labels and share bar) and the follow-up replies as text labels on the curves, laid out by
 * `layoutLandingTree`. Its box always holds the layout's size: the wide geometry where it fits, else the narrow
 * one, scaled down to the width if need be. The drawing mounts once the section is revealed (`active`): the edges
 * draw and the cards pop in, staggered (CSS; reduced motion shows the end state).
 */
export function BranchTree({ config, branches, active }: { config: OpeningConfig; branches: Branch[]; active: boolean }) {
  const wide = useMemo(() => layoutLandingTree(branches, WIDE_TREE), [branches])
  const narrow = useMemo(() => layoutLandingTree(branches, NARROW_TREE), [branches])
  const [frame, width] = useWidth(wide.width)
  const isWide = width >= wide.width
  const layout = isWide ? wide : narrow
  const geometry = isWide ? WIDE_TREE : NARROW_TREE
  const scale = Math.min(1, width / layout.width)

  const n = config.trunk.length
  const trunkSan = useMemo(() => sanLine(config.trunk), [config.trunk])
  const boards = useMemo(() => {
    const rootFen = replayUcis(config.trunk).at(-1)?.fen ?? DEFAULT_POSITION
    const replies = branches.map((b) => {
      const after = new Chess(rootFen)
      const m = after.move(b.san)
      return { fen: after.fen(), lastMove: [m.from, m.to] as Squares }
    })
    return { rootFen, replies }
  }, [config.trunk, branches])
  const delay = (node: LandingTreeNode) => ({ animationDelay: `${(node.branchIndex ?? 0) * STAGGER_MS}ms` })
  const byId = new Map(layout.nodes.map((nd) => [nd.id, nd]))

  return (
    <div className="lt-frame" ref={frame}>
      <div
        className="landing-tree"
        data-testid="landing-tree"
        data-geometry={isWide ? 'wide' : 'narrow'}
        style={{ width: layout.width * scale, height: layout.height * scale }}
      >
        <div
          className={isWide ? 'lt-canvas' : 'lt-canvas lt-canvas--narrow'}
          style={{ width: layout.width, height: layout.height, transform: scale < 1 ? `scale(${scale})` : undefined }}
        >
          {active && (
            <>
              <div className="lt-trunk" style={{ left: layout.trunk.x, top: layout.trunk.y }}>
                {formatLine(trunkSan.slice(0, -1))} <b>{moveLabel(n - 1, trunkSan[n - 1])}</b>
              </div>
              <svg className="lt-edges" width={layout.width} height={layout.height} aria-hidden="true">
                {layout.edges.map((e) => (
                  <path
                    key={`${e.from}->${e.to}`}
                    d={e.path}
                    pathLength={1}
                    className={e.hot ? 'lt-edge lt-edge--hot' : 'lt-edge'}
                    strokeWidth={e.strokeWidth}
                    style={delay(byId.get(e.to) as LandingTreeNode)}
                  />
                ))}
              </svg>
              {layout.nodes.map((node) => {
                const box = { left: node.x, top: node.y, width: node.w, height: node.h }
                if (node.kind === 'root') {
                  return (
                    <div key={node.id} className="lt-root" style={box}>
                      <MiniBoard fen={boards.rootFen} size={geometry.root} lastMove={squaresOf(config.trunk[n - 1])} />
                    </div>
                  )
                }
                const i = node.branchIndex as number
                const b = branches[i]
                if (node.kind === 'card') {
                  return (
                    <div
                      key={node.id}
                      className={node.hot ? 'lt-card lt-card--hot' : 'lt-card'}
                      data-testid="landing-tree-card"
                      style={{ ...box, gap: geometry.card.gap, ...delay(node) }}
                    >
                      <MiniBoard fen={boards.replies[i].fen} size={geometry.card.board} lastMove={boards.replies[i].lastMove} />
                      <div className="lt-card-text">
                        <div className="lt-card-label">
                          {moveLabel(n, b.san)} <span>· {formatPercent(b.share)}</span>
                        </div>
                        {b.reply && <div className="lt-card-reply">→ {moveLabel(n + 1, b.reply)}</div>}
                        <div className="lt-bar" aria-hidden="true">
                          <span style={{ width: `${Math.max(3, b.share * 100)}%` }} />
                        </div>
                      </div>
                    </div>
                  )
                }
                const c = b.children[node.childIndex as number]
                return (
                  <div
                    key={node.id}
                    className={node.hot ? 'lt-reply lt-reply--hot' : 'lt-reply'}
                    data-testid="landing-tree-reply"
                    style={{ ...box, lineHeight: `${node.h}px`, ...delay(node) }}
                  >
                    {moveLabel(n + 2, c.san)} · {formatPercent(c.share)}
                  </div>
                )
              })}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
