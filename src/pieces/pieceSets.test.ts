import { existsSync, readdirSync, readFileSync } from 'node:fs'
import type { ReactElement } from 'react'
import { defaultPieces } from 'react-chessboard'
import { describe, expect, it } from 'vitest'
import { PIECE_SETS, loadPieceSet } from './pieceSets'

const CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP']
/** The downloaded sets: every set but react-chessboard's own. */
const DOWNLOADED = PIECE_SETS.filter((s) => s !== 'cburnett')
const folder = (set: string) => new URL(`../assets/pieces/${set}/`, import.meta.url)

describe('the committed piece sets (ui-ux 26)', () => {
  it('are the two the settings offer beside cburnett', () => {
    expect(DOWNLOADED).toEqual(['chessnut', 'celtic'])
  })

  for (const set of DOWNLOADED) {
    it(`${set}: all twelve pieces and nothing else but its licence files`, () => {
      const files = readdirSync(folder(set)).sort()
      expect(files.filter((f) => f.endsWith('.svg')).sort()).toEqual(CODES.map((c) => `${c}.svg`).sort())
      expect(files.filter((f) => !f.endsWith('.svg'))).toEqual(['LICENSE', 'NOTICE'])
    })

    it(`${set}: its licence and notice name the author and the licence`, () => {
      const licence = readFileSync(new URL('LICENSE', folder(set)), 'utf8')
      const notice = readFileSync(new URL('NOTICE', folder(set)), 'utf8')
      if (set === 'chessnut') {
        expect(licence).toContain('Apache License')
        expect(licence).toContain('Version 2.0, January 2004')
        expect(notice).toContain('Copyright 2015 Alexis Luengas')
      } else {
        expect(licence).toMatch(/^MIT License/)
        expect(licence).toContain('Copyright (c) Maurizio Monge')
        expect(licence).toContain('The above copyright notice and this permission notice shall be included')
        expect(notice).toContain('Maurizio Monge')
      }
      expect(notice).toContain(`lichess-org/lila`)
    })

    for (const code of CODES) {
      it(`${set}/${code}.svg: a plain picture (no script, handler, foreign content or outside reference)`, () => {
        const path = new URL(`${code}.svg`, folder(set))
        expect(existsSync(path)).toBe(true)
        const svg = readFileSync(path, 'utf8')
        expect(svg).toMatch(/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
        expect(svg).toMatch(/<\/svg>\s*$/)
        expect(svg).not.toMatch(/<script/i)
        expect(svg, 'an event handler attribute').not.toMatch(/\son[a-z]+\s*=/i)
        expect(svg).not.toMatch(/foreignObject/i)
        expect(svg, 'a document type or entity').not.toMatch(/<!(DOCTYPE|ENTITY)/i)
        expect(svg, 'an image or a stylesheet import').not.toMatch(/<image|@import/i)
        expect(svg).not.toMatch(/javascript:/i)
        // Every reference points inside the file: hrefs and url()s name a fragment (#id) only.
        for (const [, href] of svg.matchAll(/href\s*=\s*["']([^"']*)["']/gi)) expect(href, 'an href').toMatch(/^#[\w-]+$/)
        for (const [, url] of svg.matchAll(/url\(\s*([^)]*)\)/gi)) expect(url, 'a url()').toMatch(/^["']?#[\w-]+["']?$/)
        // The only addresses are the SVG and XLink namespaces.
        for (const [address] of svg.matchAll(/[a-z]+:\/\/[^"'\s)]*/gi)) expect(['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink']).toContain(address)
      })
    }
  }
})

type ImgProps = { src: string; alt: string; draggable: boolean; style: Record<string, unknown> }

describe('loadPieceSet', () => {
  it("gives cburnett as react-chessboard's own pieces, with no download", async () => {
    expect(await loadPieceSet('cburnett')).toBe(defaultPieces)
  })

  for (const set of DOWNLOADED) {
    it(`${set}: a render per piece code, each a picture of that piece's file, filling its square, unnamed and not natively draggable`, async () => {
      const pieces = await loadPieceSet(set)
      expect(Object.keys(pieces).sort()).toEqual(Object.keys(defaultPieces).sort())
      for (const code of CODES) {
        const el = pieces[code]() as ReactElement<ImgProps>
        expect(el.type, code).toBe('img')
        expect(el.props.src, code).toMatch(new RegExp(`${set}/${code}\\.svg$|^data:image/svg\\+xml`))
        expect(el.props.alt, `${code}: the board or the row names the piece, not the picture`).toBe('')
        expect(el.props.draggable, `${code}: the board drags it, not the browser`).toBe(false)
        expect(el.props.style).toMatchObject({ display: 'block', width: '100%', height: '100%' })
      }
    })

    it(`${set}: a caller's svgStyle is kept (the shape of defaultPieces)`, async () => {
      const el = (await loadPieceSet(set)).wK({ svgStyle: { width: 20, opacity: 0.5 } }) as ReactElement<ImgProps>
      expect(el.props.style).toMatchObject({ display: 'block', width: 20, height: '100%', opacity: 0.5 })
    })

    it(`${set}: loading it again gives the same set`, async () => {
      expect(await loadPieceSet(set)).toBe(await loadPieceSet(set))
    })
  }

  it('the two sets are different pictures', async () => {
    const [a, b] = await Promise.all(DOWNLOADED.map(loadPieceSet))
    const src = (pieces: typeof a) => (pieces.wN() as ReactElement<ImgProps>).props.src
    expect(src(a)).not.toBe(src(b))
  })
})
