import { memo, useContext, useMemo } from 'react'
import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { useOpeningData } from '../data/registry'
import { TB_NODE_HEIGHT, TB_NODE_WIDTH } from '../layout'
import type { PositionFlowNode } from '../layout'
import { materialDiff } from '../tree/material'
import { nodeCard } from './lineView'
import { MiniBoard } from './MiniBoard'
import { TreeActionsContext } from './treeActions'

const BOARD_SIZE = 80

const squaresOf = (uci: string) => [uci.slice(0, 2), uci.slice(2, 4)] as const

function samePositionNode(a: NodeProps<PositionFlowNode>, b: NodeProps<PositionFlowNode>): boolean {
  return (
    a.id === b.id &&
    a.data.treeNode === b.data.treeNode &&
    a.data.expanded === b.data.expanded &&
    a.data.focus === b.data.focus &&
    a.data.hovered === b.data.hovered
  )
}

/**
 * One study-tree node (top-to-bottom layout): mini board, `{move} {share}`, then `→ {reply}`. `data-focus` says
 * how it stands to your line (focusLayout); `data-hovered` marks the reply whose cell is under the pointer.
 */
export const PositionNode = memo(function PositionNode({ id, data }: NodeProps<PositionFlowNode>) {
  const { treeNode: n, expanded, focus, hovered } = data
  const { onToggle } = useContext(TreeActionsContext)
  const { config, tree } = useOpeningData()
  const { opponentMove } = n
  const score = useMemo(() => materialDiff(n.fen).score, [n.fen])
  const { move, aside, reply, lastUci } = useMemo(() => nodeCard(tree, n), [tree, n])
  const lastMove = useMemo(() => squaresOf(lastUci), [lastUci])

  return (
    <div
      className="position-node"
      data-testid="tree-node"
      data-node-id={id}
      data-focus={focus}
      data-hovered={hovered ? 'true' : undefined}
      title={n.opening?.name ?? ''}
      style={{ width: TB_NODE_WIDTH, height: TB_NODE_HEIGHT }}
    >
      {opponentMove && <Handle type="target" position={Position.Top} />}
      <div className="mini-board-wrap">
        <MiniBoard fen={n.fen} size={BOARD_SIZE} lastMove={lastMove} orientation={config.learner} />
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
}, samePositionNode)
