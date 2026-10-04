import { useContext, useMemo } from 'react'
import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { useOpeningData } from '../data/registry'
import { NODE_HEIGHT, NODE_WIDTH } from '../layout'
import type { PositionFlowNode } from '../layout'
import { formatPercent, moveLabel } from '../tree/format'
import { materialDiff } from '../tree/material'
import { MiniBoard } from './MiniBoard'
import { TreeActionsContext } from './treeActions'

export function PositionNode({ id, data }: NodeProps<PositionFlowNode>) {
  const { treeNode: n, expanded } = data
  const { onToggle } = useContext(TreeActionsContext)
  const { tree } = useOpeningData()
  const { opponentMove, learnerMove } = n
  const score = useMemo(() => materialDiff(n.fen).score, [n.fen])

  let top: string
  let bottom: string
  if (!opponentMove) {
    top = `Start · ${moveLabel(tree.trunk.length - 1, tree.trunkSan[tree.trunkSan.length - 1])}`
    bottom = 'Black to move'
  } else {
    // Half-moves played before the opponent's move (see decisions: §4.9's formula is off by one).
    const plyBefore = n.ply - (learnerMove ? 2 : 1)
    top = `${moveLabel(plyBefore, opponentMove.san)} · ${formatPercent(opponentMove.share)}`
    bottom = learnerMove ? `→ ${moveLabel(n.ply - 1, learnerMove.san)}` : 'line ends'
  }

  return (
    <div
      className="position-node"
      data-testid="tree-node"
      data-node-id={id}
      title={n.opening?.name ?? ''}
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
    >
      {opponentMove && <Handle type="target" position={Position.Left} />}
      <div className="position-node-line">{top}</div>
      <div className="mini-board-wrap">
        <MiniBoard fen={n.fen} size={136} />
        {score !== 0 && (
          <span className="material-chip" data-testid="node-material" data-side={score > 0 ? 'white' : 'black'}>
            +{Math.abs(score)}
          </span>
        )}
      </div>
      <div className="position-node-line position-node-reply">{bottom}</div>
      <Handle type="source" position={Position.Right} />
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
          {expanded ? '\u2212' : `+${n.children.length}`}
        </button>
      )}
    </div>
  )
}
