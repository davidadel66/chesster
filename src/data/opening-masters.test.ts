/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { Chess } from 'chess.js'
import { AVAILABLE, openingById } from '../openings'
import type { MasterGame, MastersFile } from '../tree/types'
import { loadMasters, mastersByOpening } from './registry'

// Invariants on the committed master games (ui-ux 25, ADR 0019): `npm run build-masters` writes 1–3 per opening, as
// `src/data/<id>.masters.json`; an opening may have none (no file). Each game replays legally from the start
// through the opening's trunk, reaches move 25, and your side won or drew it; nothing but the listed fields.

const DIR = new URL('./', import.meta.url)
const files = readdirSync(DIR).filter((f) => f.endsWith('.masters.json'))
const idOf = (file: string) => file.replace(/\.masters\.json$/, '')
const FIELDS = new Set(['id', 'white', 'black', 'whiteElo', 'blackElo', 'year', 'event', 'result', 'sans'])

describe('the masters files', () => {
  it('exist only for available openings', () => {
    for (const file of files) expect(AVAILABLE as string[], file).toContain(idOf(file))
  })

  describe.each(files)('%s', (file) => {
    const opening = openingById(idOf(file))!
    const data = JSON.parse(readFileSync(new URL(file, DIR), 'utf8')) as MastersFile

    it('holds 1–3 games, each once', () => {
      expect(data.games.length).toBeGreaterThanOrEqual(1)
      expect(data.games.length).toBeLessThanOrEqual(3)
      expect(new Set(data.games.map((g) => g.id)).size).toBe(data.games.length)
    })

    it.each(data.games.map((g): [string, MasterGame] => [g.id, g]))('game %s: the listed fields only, typed', (_id, game) => {
      for (const key of Object.keys(game)) expect(FIELDS.has(key), key).toBe(true)
      expect(typeof game.id).toBe('string')
      expect(game.white.length).toBeGreaterThan(0)
      expect(game.black.length).toBeGreaterThan(0)
      expect(Number.isInteger(game.year)).toBe(true)
      for (const elo of [game.whiteElo, game.blackElo]) if (elo !== undefined) expect(Number.isInteger(elo)).toBe(true)
      expect(['1-0', '0-1', '1/2-1/2']).toContain(game.result)
    })

    it.each(data.games.map((g): [string, MasterGame] => [g.id, g]))('game %s: replays legally through the trunk, to move 25 at least, not lost', (_id, game) => {
      const chess = new Chess()
      const ucis = game.sans.map((san) => {
        const move = chess.move(san) // throws on an illegal move
        return move.from + move.to + (move.promotion ?? '')
      })
      expect(ucis.slice(0, opening.trunk.length)).toEqual(opening.trunk)
      expect(Math.ceil(game.sans.length / 2)).toBeGreaterThanOrEqual(25)
      expect(game.result).not.toBe(opening.learner === 'white' ? '0-1' : '1-0')
    })
  })
})

describe('mastersByOpening: the files the registry finds (decisions #18)', () => {
  it('keys each `./<id>.masters.json` by its opening, so an opening without a file has no entry', () => {
    const load = () => Promise.resolve({ default: { games: [] } })
    const found = mastersByOpening({ './italian.masters.json': load, './dutch.masters.json': load, './retired.masters.json': load })
    expect(Object.keys(found).sort()).toEqual(['dutch', 'italian'])
    expect(found.italian).toBe(load)
  })
})

describe('loadMasters', () => {
  it('loads each opening’s file, and null for an opening without one', async () => {
    for (const id of AVAILABLE) {
      const loaded = await loadMasters(id)
      if (files.includes(`${id}.masters.json`)) {
        const committed = JSON.parse(readFileSync(new URL(`${id}.masters.json`, DIR), 'utf8')) as MastersFile
        expect(loaded, id).toEqual(committed)
      } else expect(loaded, id).toBeNull()
    }
  })
})
