import { createElement } from 'react'
import type { PieceRenderObject } from 'react-chessboard'

/**
 * A downloaded set's pieces in react-chessboard's shape (`defaultPieces`): one render per piece code (`wK`…`bP`),
 * each an `<img>` of the piece's SVG file, out of `urls` (file path → URL, as `import.meta.glob` gives them).
 *
 * An image, never the SVG inlined into the page: lila's files carry `<style>` rules and gradient ids (celtic's
 * `.base`, `#main-gradient`) that would apply to the whole page and collide between a white and a black piece.
 * An image is its own document, and runs nothing. It fills its square like react-chessboard's pieces, has no name
 * of its own (the board names the piece; a mini board's pieces are pictures) and isn't natively draggable (the
 * board drags the piece).
 */
export function imagePieces(urls: Record<string, string>): PieceRenderObject {
  const pieces: PieceRenderObject = {}
  for (const [path, src] of Object.entries(urls)) {
    const code = path.slice(path.lastIndexOf('/') + 1).replace(/\.svg$/, '')
    pieces[code] = (props) =>
      createElement('img', { src, alt: '', draggable: false, style: { display: 'block', width: '100%', height: '100%', ...props?.svgStyle } })
  }
  return pieces
}
