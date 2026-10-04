import { useMemo } from 'react'
import { Chess } from 'chess.js'
import { MiniBoard } from '../components/MiniBoard'
import type { OpeningConfig } from '../openings'
import { formatLine, formatPercent, moveLabel, sanLine } from '../tree/format'
import type { Branch } from '../tree/stats'
import { layoutLandingTree } from './treeLayout'
import type { LandingTreeNode } from './treeLayout'

const ROOT_BOARD_PX = 220
const CARD_BOARD_PX = 76
const STAGGER_MS = 110 // between consecutive cards; their pills and edges follow their card

type Squares = readonly [string, string]

const squaresOf = (uci: string): Squares => [uci.slice(0, 2), uci.slice(2, 4)]

/**
 * The landing §01 diagram (inventory §2.2): the trunk's end, one card per reply (board, label, answer, share
 * bar) and the follow-up replies as pills, laid out by `layoutLandingTree`. Mounted when the section is
 * revealed: the edges draw and the cards pop in, staggered (CSS; reduced motion shows the end state).
 */
export function BranchTree({ config, branches }: { config: OpeningConfig; branches: Branch[] }) {
  const layout = useMemo(() => layoutLandingTree(branches), [branches])
  const n = config.trunk.length
  const trunkSan = useMemo(() => sanLine(config.trunk), [config.trunk])
  const boards = useMemo(() => {
    const chess = new Chess()
    for (const uci of config.trunk) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    const rootFen = chess.fen()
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
    <div className="landing-tree" data-testid="landing-tree" style={{ width: layout.width, height: layout.height }}>
      <div className="lt-trunk">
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
              <MiniBoard fen={boards.rootFen} size={ROOT_BOARD_PX} lastMove={squaresOf(config.trunk[n - 1])} />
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
              style={{ ...box, ...delay(node) }}
            >
              <MiniBoard fen={boards.replies[i].fen} size={CARD_BOARD_PX} lastMove={boards.replies[i].lastMove} />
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
            className={node.hot ? 'lt-pill lt-pill--hot' : 'lt-pill'}
            data-testid="landing-tree-pill"
            style={{ left: node.x, top: node.y, height: node.h, ...delay(node) }}
          >
            {moveLabel(n + 2, c.san)} · {formatPercent(c.share)}
          </div>
        )
      })}
    </div>
  )
}
