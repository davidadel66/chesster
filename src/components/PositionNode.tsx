import { useContext, useMemo } from 'react'
import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { useOpeningData } from '../data/registry'
import { TB_NODE_HEIGHT, TB_NODE_WIDTH } from '../layout'
import type { PositionFlowNode } from '../layout'
import { formatPercent, moveLabel } from '../tree/format'
import { materialDiff } from '../tree/material'
import { MiniBoard } from './MiniBoard'
import { TreeActionsContext } from './treeActions'

const BOARD_SIZE = 80

const squaresOf = (uci: string) => [uci.slice(0, 2), uci.slice(2, 4)] as const

/** One study-tree card (top-to-bottom layout): mini board, `{move} {share}`, then `→ {reply}`. */
export function PositionNode({ id, data }: NodeProps<PositionFlowNode>) {
  const { treeNode: n, expanded } = data
  const { onToggle } = useContext(TreeActionsContext)
  const { tree } = useOpeningData()
  const { opponentMove, learnerMove } = n
  const score = useMemo(() => materialDiff(n.fen).score, [n.fen])

  let move: string
  let aside: string
  let reply = ''
  let lastUci: string | undefined
  if (!opponentMove) {
    move = moveLabel(tree.trunk.length - 1, tree.trunkSan[tree.trunkSan.length - 1])
    aside = 'Start'
    lastUci = tree.trunk[tree.trunk.length - 1]
  } else {
    // Half-moves played before the opponent's move (see decisions: §4.9's formula is off by one).
    const plyBefore = n.ply - (learnerMove ? 2 : 1)
    move = moveLabel(plyBefore, opponentMove.san)
    aside = formatPercent(opponentMove.share)
    if (learnerMove) reply = `→ ${moveLabel(n.ply - 1, learnerMove.san)}`
    lastUci = (learnerMove ?? opponentMove).uci
  }
  const lastMove = useMemo(() => (lastUci ? squaresOf(lastUci) : undefined), [lastUci])

  return (
    <div
      className="position-node"
      data-testid="tree-node"
      data-node-id={id}
      title={n.opening?.name ?? ''}
      style={{ width: TB_NODE_WIDTH, height: TB_NODE_HEIGHT }}
    >
      {opponentMove && <Handle type="target" position={Position.Top} />}
      <div className="mini-board-wrap">
        <MiniBoard fen={n.fen} size={BOARD_SIZE} lastMove={lastMove} />
        {score !== 0 && (
          <span className="material-chip" data-testid="node-material" data-side={score > 0 ? 'white' : 'black'}>
            +{Math.abs(score)}
          </span>
        )}
      </div>
      <div className="position-node-label">
        <span className="position-node-move">{move}</span>
        <span className="position-node-share">{aside}</span>
      </div>
      <div className="position-node-reply">{reply}</div>
      <Handle type="source" position={Position.Bottom} />
      {n.children.length > 0 && (
        <button
          type="button"
          data-testid="node-toggle"
          className="node-toggle nodrag nopan"
          aria-label={expanded ? 'Hide replies' : `Show ${n.children.length} replies`}
          onClick={(e) => {
            e.stopPropagation() // don't also select the node
            onToggle(id)
          }}
        >
          {expanded ? '−' : `+${n.children.length}`}
        </button>
      )}
    </div>
  )
}
