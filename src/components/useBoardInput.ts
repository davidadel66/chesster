import { useEffect, useMemo, useState } from 'react'
import type { PieceDropHandlerArgs, PieceHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { isShortcut, useWindowKey } from '../keys'
import type { Side } from '../openings'
import { SELECTED, WRONG, checkLayers, destinationLayers, lastMoveLayers, pieceAt } from './boardMarks'
import type { SquareLayer } from './boardMarks'

/** How long a wrong try's square flashes (design-v2 §4.3). */
export const WRONG_FLASH_MS = 650

interface BoardInputArgs {
  fen: string
  /** You: only your pieces can be picked or dragged. */
  side: Side
  /** It is your move: a drop, or a click on a target with a piece picked, tries a move. */
  yourMove: boolean
  /** Your move as standard UCI (a pawn reaching the last rank becomes a queen); true if it was played. */
  onTry: (uci: string) => boolean
}

/**
 * Your input on a board you move on (Practice, Masters, the bot game): the piece picked by a click or held in a drag,
 * a drop or a click on a target as a try (auto-queening; the pick kept after a wrong one and dropped by the next
 * position), only your pieces picked or dragged, a wrong try's flash,
 * and the board's square layers under the panel's own, bottom first: the last move, the piece picked, the flash; on
 * your move the picked (or held) piece's legal moves, every one alike; the glow under a king in check.
 */
export function useBoardInput({ fen, side, yourMove, onTry }: BoardInputArgs) {
  const yours = side === 'white' ? 'w' : 'b' // chess.js colour and react-chessboard pieceType prefix
  // The piece picked, on the position it was picked on: a move played (by any hand) drops it.
  const [picked, setPicked] = useState<{ fen: string; square: string } | null>(null)
  const selected = picked !== null && picked.fen === fen ? picked.square : null
  const setSelected = (square: string | null) => setPicked(square === null ? null : { fen, square })
  const [dragFrom, setDragFrom] = useState<string | null>(null) // the piece held in a drag, if one is
  const [flash, setFlash] = useState<{ square: string; seq: number } | null>(null)
  useEffect(() => {
    if (flash === null) return
    const timer = setTimeout(() => setFlash(null), WRONG_FLASH_MS)
    return () => clearTimeout(timer)
  }, [flash])

  /** Tries from→to, auto-queening a pawn on the last rank; true if it was played. */
  const submit = (from: string, to: string): boolean => {
    const promotes = pieceAt(fen, from)?.type === 'p' && (to[1] === '8' || to[1] === '1')
    return onTry(from + to + (promotes ? 'q' : ''))
  }

  const options = {
    allowDragging: yourMove,
    // Only your pieces can be dragged: an opponent piece doesn't move at all, so it's never a wrong try.
    canDragPiece: ({ piece }: PieceHandlerArgs) => yourMove && piece.pieceType.startsWith(yours),
    onPieceDrag: ({ square }: PieceHandlerArgs) => setDragFrom(square),
    onPieceDragCancel: () => setDragFrom(null),
    onPieceDrop: ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
      setDragFrom(null)
      // A drop back on the source square (a jittery click, a drag back) is not a move.
      if (!targetSquare || targetSquare === sourceSquare || !yourMove) return false
      return submit(sourceSquare, targetSquare)
    },
    // Click-to-move, on squares only: a click on a piece bubbles to its square, so a piece handler too would run
    // twice. Only your pieces can be picked; an opponent piece is only ever a target (a capture).
    onSquareClick: ({ square }: SquareHandlerArgs) => {
      if (!yourMove) return
      if (square === selected) setSelected(null)
      else if (pieceAt(fen, square)?.color === yours) setSelected(square)
      else if (selected !== null) submit(selected, square)
    },
  }

  const activeFrom = dragFrom ?? selected
  const dest = useMemo(() => (yourMove ? destinationLayers(fen, activeFrom) : []), [fen, yourMove, activeFrom])
  const check = useMemo(() => checkLayers(fen), [fen])

  /** The layers under the panel's own, from the last move (standard UCI; none at the start). */
  const layers = (last: string | null | undefined): SquareLayer[] => [
    ...lastMoveLayers(last),
    ...(selected === null ? [] : [[selected, SELECTED] as const]),
    ...(flash === null ? [] : [[flash.square, WRONG] as const]),
    ...dest,
    ...check,
  ]

  return {
    selected,
    /** Drops the piece picked (a new position drops it by itself). */
    deselect: () => setSelected(null),
    /** A wrong try's target square, tinted for a moment (each call flashes again). */
    flashWrong: (square: string) => setFlash((f) => ({ square, seq: (f?.seq ?? 0) + 1 })),
    options,
    layers,
  }
}

/**
 * The move field "/" opens on your move (ui-ux 8.2), at ply `ply` while `canType`: open from the key until the move
 * is played, it is closed, or the ply moves on.
 */
export function useTypedMove(ply: number, canType: boolean) {
  const [typingAt, setTypingAt] = useState<number | null>(null)
  const typing = canType && typingAt === ply
  useWindowKey((e) => {
    if (!canType || typing || !isShortcut(e, '/')) return
    e.preventDefault() // not typed into the field it opens
    setTypingAt(ply)
  })
  return { typing, close: () => setTypingAt(null) }
}
