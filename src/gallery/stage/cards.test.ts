import { defaultPieces } from 'react-chessboard'
import { describe, expect, it } from 'vitest'
import { loadPieceSet } from '../../pieces/pieceSets'
import { pieceSources } from './cards'

const CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP']

describe('pieceSources: what the reply cards draw each piece from (ui-ux 26)', () => {
  it('cburnett: each piece as its own 90×90 SVG, in a data URL', () => {
    const sources = pieceSources(defaultPieces)
    expect(Object.keys(sources).sort()).toEqual([...CODES].sort())
    for (const code of CODES) {
      const src = sources[code]
      expect(src, code).toMatch(/^data:image\/svg\+xml;charset=utf-8,/)
      const svg = decodeURIComponent(src.slice(src.indexOf(',') + 1))
      expect(svg, code).toMatch(/^<svg [^>]*width="90" height="90"/)
      expect(svg, code).toMatch(/<\/svg>$/)
    }
    // White's pieces and Black's differ.
    expect(sources.wN).not.toBe(sources.bN)
  })

  for (const set of ['chessnut', 'celtic'] as const) {
    it(`${set}: each piece's own file, as the boards show it`, async () => {
      const sources = pieceSources(await loadPieceSet(set))
      expect(Object.keys(sources).sort()).toEqual([...CODES].sort())
      for (const code of CODES) expect(sources[code], code).toMatch(new RegExp(`${set}/${code}\\.svg$|^data:image/svg\\+xml`))
    })
  }
})
