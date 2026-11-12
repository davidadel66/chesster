/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { expectedMove, playOpponentMove, submitMove } from '../drill'
import { emptyProgress, recordReview } from '../progress/progress'
import { punishKey } from '../tree/annotations'
import { lineMoves } from '../tree/format'
import type { OpeningTree } from '../tree/types'
import { pickPunish, punishById, punishDrill, punishesOf } from './punish'
import { newSession, completeLine, learnMore, reviewAnyway } from './session'

const italian = JSON.parse(readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree
const band = italian.bands.find((b) => b.bandId === '1000-1200')!
const never = () => {
  throw new Error('rng must not be called')
}
const NOW = new Date(2026, 9, 6, 12).getTime()

describe('punishesOf', () => {
  it('lists every mistake of the level with its own id, key and weight', () => {
    const all = punishesOf(band)
    expect(all.length).toBeGreaterThan(0)
    for (const p of all) {
      const node = band.nodes[p.nodeId]
      expect(p.id).toBe(`${p.nodeId}#${p.mistake.uci}`)
      expect(node.mistakes).toContain(p.mistake)
      expect(p.key).toBe(punishKey(node, p.mistake))
      expect(p.weight).toBeCloseTo(node.pathShare * p.mistake.share)
    }
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length)
    expect(punishById(band, all[0].id)).toEqual(all[0])
    expect(punishById(band, 'nope#a1a2')).toBeNull()
  })
})

describe('pickPunish', () => {
  it('a fresh record: the heaviest New punish, counted against the allowance', () => {
    const all = punishesOf(band)
    const top = all.reduce((a, b) => (b.weight > a.weight ? b : a))
    const { session, punish } = pickPunish(newSession('1000-1200'), band, emptyProgress(), NOW, never)
    expect(punish?.id).toBe(top.id)
    expect(session.current).toEqual({ leafId: top.id, slips: 0 })
    expect(session.lineNo).toBe(1)
  })

  it('due first: a slipped punish comes before any New one', () => {
    const all = punishesOf(band)
    const light = all.reduce((a, b) => (b.weight < a.weight ? b : a))
    const p = recordReview(emptyProgress(), light.key, false, NOW)
    expect(pickPunish(newSession('1000-1200'), band, p, NOW, never).punish?.id).toBe(light.id)
  })

  it('stops at the allowance with cap while New punishes remain, then goes on after Learn more', () => {
    let s = newSession('1000-1200')
    const all = punishesOf(band)
    const n = Math.min(all.length, 10)
    s = { ...s, introduced: all.slice(0, n).map((p) => p.key) }
    let p = emptyProgress()
    for (const x of all.slice(0, n)) p = recordReview(p, x.key, true, NOW) // Learning, due tomorrow
    const r = pickPunish(s, band, p, NOW, never)
    if (all.length > n) {
      expect(r.punish).toBeNull()
      expect(r.session.stop).toBe('cap')
      expect(pickPunish(learnMore(s), band, p, NOW, never).punish).not.toBeNull()
    } else {
      expect(r.session.stop).toBe('caught-up')
    }
  })

  it('caught up when nothing is due or New; Review anyway picks by weight; a level without mistakes is caught up at once', () => {
    let p = emptyProgress()
    for (const x of punishesOf(band)) p = recordReview(p, x.key, true, NOW)
    const r = pickPunish(newSession('1000-1200'), band, p, NOW, never)
    expect(r.punish).toBeNull()
    expect(r.session.stop).toBe('caught-up')
    expect(pickPunish(reviewAnyway(newSession('1000-1200')), band, p, NOW, () => 0).punish).not.toBeNull()
    const bare = { ...band, nodes: { root: { ...band.nodes.root, mistakes: [], children: [] } } }
    expect(pickPunish(newSession('1000-1200'), bare, emptyProgress(), NOW, never).session.stop).toBe('caught-up')
  })

  it('a slipped punish comes back through the retry queue after two others', () => {
    const { session: s1, punish: first } = pickPunish(newSession('1000-1200'), band, emptyProgress(), NOW, never)
    const slipped = completeLine({ ...s1, current: { leafId: first!.id, slips: 1 } })
    expect(slipped.retry).toEqual([first!.id])
    let s = slipped
    const seen: string[] = []
    for (let i = 0; i < 3; i++) {
      const r = pickPunish(s, band, emptyProgress(), NOW, () => 0)
      seen.push(r.punish!.id)
      s = completeLine(r.session)
    }
    expect(seen[0]).not.toBe(first!.id)
    expect(seen[1]).not.toBe(first!.id)
    expect(seen[2]).toBe(first!.id)
  })
})

describe('punishDrill', () => {
  it('starts at the node with the line on the board; the opponent plays the mistake; only the punish completes it', () => {
    const punish = punishesOf(band)[0]
    const node = band.nodes[punish.nodeId]
    const line = lineMoves(italian, band, punish.nodeId).map((m) => m.uci)
    let d = punishDrill(italian, band, punish)
    expect(d.fen).toBe(node.fen)
    expect(d.moves).toEqual(line)
    expect(d.status).toBe('opponent-to-move')
    d = playOpponentMove(d, never)
    expect(d.moves.at(-1)).toBe(punish.mistake.uci)
    expect(d.status).toBe('your-move')
    expect(expectedMove(d)).toBe(punish.mistake.punish.uci)
    const wrong = submitMove(d, d.moves.length % 2 === 0 ? 'a2a3' : 'a7a6')
    expect(wrong.lastResult === 'wrong' || wrong.lastResult === 'illegal').toBe(true)
    d = submitMove(d, punish.mistake.punish.uci)
    expect(d.lastResult).toBe('correct')
    expect(d.status).toBe('complete')
    expect(d.band.nodes.m.opening).toEqual(node.opening)
  })
})
