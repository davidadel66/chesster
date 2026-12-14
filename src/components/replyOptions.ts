import type { Arrow } from 'react-chessboard'
import { moveLabel } from '../tree/format'
import type { BandTree, OpeningTree, TreeNode } from '../tree/types'
import { nodeAtPly } from './lineView'

/** One reply at the cursor's position (a child of the node there): picking it selects that child. */
export interface ReplyOption {
  id: string // the child node
  replySan: string // `Bc5`
  reply: string // `3…Bc5`
  share: number // the reply's share of the games at the position
  yourMoveSan: string | null // `c3`; null when the tree has no move of yours after the reply
  yourMove: string | null // `4.c3`
  from: string // the reply's squares, for its arrow
  to: string
}

export interface CursorOptions {
  node: TreeNode // whose replies these are
  options: ReplyOption[] // `node.children`, in order
  onBoard: boolean // the board shows `node`'s position, so the replies' arrows fit it
}

/** The replies at line index `cursor` of `nodeId`'s line (as `lineMoves` lists it). */
export function optionsAt(tree: OpeningTree, band: BandTree, nodeId: string, cursor: number): CursorOptions {
  const node = nodeAtPly(tree, band, nodeId, cursor) ?? band.nodes[band.rootId]
  const options = node.children.map((id): ReplyOption => {
    const child = band.nodes[id]
    const opponentMove = child.opponentMove!
    const { learnerMove } = child
    return {
      id,
      replySan: opponentMove.san,
      reply: moveLabel(child.ply - (learnerMove ? 2 : 1), opponentMove.san),
      share: opponentMove.share,
      yourMoveSan: learnerMove?.san ?? null,
      yourMove: learnerMove ? moveLabel(child.ply - 1, learnerMove.san) : null,
      from: opponentMove.uci.slice(0, 2),
      to: opponentMove.uci.slice(2, 4),
    }
  })
  return { node, options, onBoard: cursor === node.ply - 1 }
}

/*
 * Arrow colours: react-chessboard draws each arrow with SVG `stroke`/`fill` attributes, which can't read CSS
 * variables, so the ink (--text) and the accent (--accent) are read from the page's tokens when the arrows are
 * built (ui-ux 22: a dark system's light ink draws light arrows), with the light theme's values as fallbacks. Its
 * arrow width is one setting for every arrow, so a reply's popularity shows as its arrow's alpha instead.
 */
const INK = '28, 25, 23' // --text #1c1917 (light)
const ACCENT = '29, 78, 216' // --accent #1d4ed8 (light)
const MIN_ALPHA = 0.25 // the least popular reply
const MAX_ALPHA = 0.7 // the most popular reply
const HOT_ALPHA = 0.9 // the hovered option

/** The arrows' two colours as `r, g, b` channels, for `rgba(…, alpha)`. */
export interface ArrowColours {
  ink: string
  accent: string
}

/** A token's value as the page computes it ('' with no document). */
function cssToken(token: string): string {
  return typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue(token)
}

/** A hex (#rgb, #rrggbb) or rgb()/rgba() colour as `r, g, b`; null for anything else. */
function channels(css: string): string | null {
  const value = css.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\)$/.exec(value)
  return rgb ? `${rgb[1]}, ${rgb[2]}, ${rgb[3]}` : null
}

/** The ink and the accent from the page's tokens (`read`: getComputedStyle on <html>), each falling back to light's. */
export function arrowColours(read: (token: string) => string = cssToken): ArrowColours {
  return { ink: channels(read('--text')) ?? INK, accent: channels(read('--accent')) ?? ACCENT }
}

/**
 * One arrow per option, opacity by share (relative to the most popular), and the `hoveredId` option's arrow
 * in the accent colour, last so it is drawn on top. `colours`: read from the page's tokens unless given.
 */
export function optionArrows(options: ReplyOption[], hoveredId: string | null, colours: ArrowColours = arrowColours()): Arrow[] {
  const top = Math.max(...options.map((o) => o.share))
  const arrow = (o: ReplyOption): Arrow => {
    const alpha = MIN_ALPHA + (MAX_ALPHA - MIN_ALPHA) * (o.share / top)
    const color = o.id === hoveredId ? `rgba(${colours.accent}, ${HOT_ALPHA})` : `rgba(${colours.ink}, ${alpha.toFixed(2)})`
    return { startSquare: o.from, endSquare: o.to, color }
  }
  const hovered = options.filter((o) => o.id === hoveredId)
  return [...options.filter((o) => o.id !== hoveredId), ...hovered].map(arrow)
}
