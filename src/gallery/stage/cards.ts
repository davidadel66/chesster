import { CanvasTexture, SRGBColorSpace } from 'three'
import type { PieceRenderObject } from 'react-chessboard'
import type { Side } from '../../openings'
import type { BoardColours, StagePalette } from './colors'
import { cardCell } from './layout'

/** Piece SVGs are drawn into the card canvas at this size (and declared with it, so they load at 90×90). */
const PIECE_PX = 90
export const CARD_FONT = '"Inter Variable", ui-sans-serif, system-ui, sans-serif'

// ---- A tiny React-element → SVG serializer (design-v2 §8.10; no react-dom/server) ----

interface ElementLike {
  type: unknown
  props: Record<string, unknown> & { children?: unknown; style?: Record<string, unknown> }
}

const isElement = (n: unknown): n is ElementLike =>
  typeof n === 'object' && n !== null && 'type' in n && 'props' in n && typeof (n as ElementLike).type === 'string'

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

/** Attribute names kept as written (SVG's own camelCase); everything else is a CSS-style kebab-case name. */
const VERBATIM = new Set(['viewBox', 'xmlns', 'version'])

/** Serializes a host-element tree (strings, arrays, `<svg>`/`<g>`/`<path>`…) to markup. `size` sets the root's width/height. */
export function serializeSvg(node: unknown, size?: number): string {
  if (node === null || node === undefined || node === false || node === true) return ''
  if (typeof node === 'string' || typeof node === 'number') return escape(String(node))
  if (Array.isArray(node)) return node.map((n) => serializeSvg(n)).join('')
  if (!isElement(node)) return ''
  const { children, style, ...props } = node.props
  if (size !== undefined) {
    props.width = String(size)
    props.height = String(size)
  }
  let attrs = Object.entries(props)
    .filter(([, v]) => v !== null && v !== undefined && v !== false && typeof v !== 'function')
    .map(([k, v]) => ` ${k === 'className' ? 'class' : VERBATIM.has(k) ? k : kebab(k)}="${escape(String(v))}"`)
    .join('')
  if (style) {
    const css = Object.entries(style)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([k, v]) => `${kebab(k)}:${String(v)}`)
      .join(';')
    if (css) attrs += ` style="${escape(css)}"`
  }
  return `<${node.type as string}${attrs}>${serializeSvg(children)}</${node.type as string}>`
}

/**
 * Each piece of the chosen set (ui-ux 26) as an image source, keyed `wP`…`bK`: a downloaded set's piece is already
 * an `<img>` of its file, so its own source; react-chessboard's cburnett pieces are inline SVG, serialized to
 * standalone 90×90 markup in a data URL.
 */
export function pieceSources(pieces: PieceRenderObject): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, render] of Object.entries(pieces)) {
    const el = render() as { type: unknown; props: { src?: unknown } }
    out[key] =
      el.type === 'img' && typeof el.props.src === 'string'
        ? el.props.src
        : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serializeSvg(el, PIECE_PX))
  }
  return out
}

/** The 12 piece images; resolves once every one has loaded or failed (a failed one is just not drawn). */
export function loadPieceImages(pieces: PieceRenderObject): Promise<Record<string, HTMLImageElement>> {
  const images: Record<string, HTMLImageElement> = {}
  const loads = Object.entries(pieceSources(pieces)).map(
    ([key, src]) =>
      new Promise<void>((resolve) => {
        const img = new Image(PIECE_PX, PIECE_PX)
        img.onload = () => resolve()
        img.onerror = () => resolve()
        img.src = src
        images[key] = img
      }),
  )
  return Promise.all(loads).then(() => images)
}

// ---- The reply card texture (inventory §4.5): 360×468 logical, drawn at 2× ----

export interface CardSpec {
  label: string // e.g. "3…Bc5"
  pct: string // e.g. "33%"
  share: number // 0..1, for the bar
  reply: string | null // e.g. "4.c3"
  board: Record<string, string> // square → FEN letter, after the reply
  lastMove: [string, string] // the reply's from/to squares
  hot: boolean // the most played reply
  orientation: Side // the side at the bottom of the card's board: yours
}

const W = 360
const H = 468
const SCALE = 2

/**
 * `board`: the squares and the last move's tint, as the stage read them when it started (`readBoardColours`);
 * `card`: the card's own colours, from the palette it picked then (`stagePalette`).
 */
export function drawCard(spec: CardSpec, images: Record<string, HTMLImageElement>, board: BoardColours, card: StagePalette['card']): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const x = canvas.getContext('2d')
  if (!x) return canvas
  x.scale(SCALE, SCALE)
  const roundRect = (rx: number, ry: number, w: number, h: number, r: number) => {
    x.beginPath()
    x.roundRect(rx, ry, w, h, r)
  }

  roundRect(3, 3, W - 6, H - 6, 22)
  x.fillStyle = card.bg
  x.fill()
  x.lineWidth = spec.hot ? 5 : 2
  x.strokeStyle = spec.hot ? card.borderHot : card.border
  x.stroke()

  // The board after the reply, its move tinted, from your side (the square colours are the same either way up).
  const bx = 24
  const by = 24
  const q = 312 / 8
  const at = (sq: string) => cardCell(sq, spec.orientation)
  x.save()
  roundRect(bx, by, 312, 312, 8)
  x.clip()
  for (let i = 0; i < 64; i++) {
    x.fillStyle = ((i % 8) + Math.floor(i / 8)) % 2 ? board.dark : board.light
    x.fillRect(bx + (i % 8) * q, by + Math.floor(i / 8) * q, q, q)
  }
  x.fillStyle = board.lastMove
  for (const sq of spec.lastMove) {
    const { col, row } = at(sq)
    x.fillRect(bx + col * q, by + row * q, q, q)
  }
  for (const [sq, letter] of Object.entries(spec.board)) {
    const img = images[(letter === letter.toUpperCase() ? 'w' : 'b') + letter.toUpperCase()]
    if (!img?.complete || img.naturalWidth === 0) continue
    const { col, row } = at(sq)
    x.drawImage(img, bx + col * q, by + row * q, q, q)
  }
  x.restore()

  // "3…Bc5 · 33%", "→ 4.c3", then the share bar.
  x.textBaseline = 'alphabetic'
  x.fillStyle = card.text
  x.font = `600 36px ${CARD_FONT}`
  x.fillText(spec.label, 24, 384)
  const w = x.measureText(spec.label).width
  x.fillStyle = card.muted
  x.font = `500 36px ${CARD_FONT}`
  x.fillText(` · ${spec.pct}`, 24 + w, 384)
  if (spec.reply) {
    x.fillStyle = spec.hot ? card.barHot : card.text
    x.font = `600 30px ${CARD_FONT}`
    x.fillText(`→ ${spec.reply}`, 24, 424)
  }
  roundRect(24, 444, 312, 8, 4)
  x.fillStyle = card.track
  x.fill()
  roundRect(24, 444, Math.max(8, 312 * spec.share), 8, 4)
  x.fillStyle = spec.hot ? card.barHot : card.bar
  x.fill()
  return canvas
}

export function cardTexture(spec: CardSpec, images: Record<string, HTMLImageElement>, board: BoardColours, card: StagePalette['card']): CanvasTexture {
  const texture = new CanvasTexture(drawCard(spec, images, board, card))
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
