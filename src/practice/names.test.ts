/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { oneTree } from '../tree/types'
import type { OpeningTree, TreeNode } from '../tree/types'
import { displayName, lineNames, practiceName, punishName } from './names'

const load = (id: string) => JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree
const italian = load('italian')

describe('lineNames', () => {
  it('the Fried Liver line ending 7…Ke6: its title, the reply that sets it apart, its family', () => {
    const name = lineNames(italian).get('g8f6.f3g5.d7d5.e4d5.f6d5.g5f7.e8f7.d1f3.f7e6.b1c3')!
    expect(name.full).toBe('Italian Game: Two Knights Defense, Fried Liver Attack')
    expect(name.title).toBe('Fried Liver Attack')
    expect(name.replies).toEqual(['7…Ke6'])
    expect(name.context).toBe('Two Knights Defense')
    expect(displayName(name)).toBe('Fried Liver Attack · 7…Ke6')
  })

  it('the Traxler line has a name of its own: no reply', () => {
    const name = lineNames(italian).get('g8f6.f3g5.f8c5.c4f7')!
    expect(name).toMatchObject({ title: 'Traxler Counterattack', replies: [], context: 'Two Knights Defense' })
    expect(displayName(name)).toBe('Traxler Counterattack')
  })

  it('a name from another family keeps that family as its context', () => {
    const name = lineNames(load('kings-pawn')).get('g1f3.b8c6.d2d4.e5d4.f3d4.f8c5.c2c3.g8f6')!
    expect(name.full).toBe('Scotch Game: Classical Variation')
    expect(name).toMatchObject({ title: 'Classical Variation', context: 'Scotch Game' })
  })

  // 1.e4 e5 2.Nf3, you as White. Three lines share the name "X"; a fourth has only the root's name.
  const node = (id: string, parentId: string | null, name: string | null, children: string[] = []): TreeNode => {
    const [reply, yours] = id.split('.').slice(-2)
    return {
      id,
      parentId,
      opening: name === null ? null : { eco: 'C00', name },
      opponentMove: parentId === null ? null : { uci: reply, san: '', share: 1, games: 1 },
      learnerMove: parentId === null ? null : { uci: yours, san: '', games: 1 },
      children,
    } as TreeNode
  }
  const X = 'Open Game: Test System, X'
  const fixture = {
    openingId: 'test',
    name: 'Test System',
    learner: 'white',
    trunk: ['e2e4', 'e7e5', 'g1f3'],
    bands: [
      {
        bandId: 'all',
        rootId: 'root',
        nodes: Object.fromEntries(
          [
            node('root', null, 'Open Game: Accelerated Test', ['b8c6.f1c4', 'd7d6.f1c4', 'g8f6.b1c3']),
            node('b8c6.f1c4', 'root', null, ['b8c6.f1c4.g8f6.d2d3', 'b8c6.f1c4.f8c5.c2c3']),
            node('b8c6.f1c4.g8f6.d2d3', 'b8c6.f1c4', X),
            node('b8c6.f1c4.f8c5.c2c3', 'b8c6.f1c4', X),
            node('d7d6.f1c4', 'root', null, ['d7d6.f1c4.g8f6.d2d3']),
            node('d7d6.f1c4.g8f6.d2d3', 'd7d6.f1c4', X),
            node('g8f6.b1c3', 'root', null),
          ].map((n) => [n.id, n]),
        ),
      },
    ],
  } as unknown as OpeningTree

  it('where one reply is not enough, a second is added, in move order', () => {
    const names = lineNames(fixture)
    expect(displayName(names.get('b8c6.f1c4.g8f6.d2d3')!)).toBe('X · 2…Nc6 · 3…Nf6')
    expect(displayName(names.get('d7d6.f1c4.g8f6.d2d3')!)).toBe('X · 2…d6')
    expect(displayName(names.get('b8c6.f1c4.f8c5.c2c3')!)).toBe('X · 3…Bc5')
    expect(names.get('b8c6.f1c4.g8f6.d2d3')!.context).toBeNull() // the root's "Open Game" and the opening's own name are dropped
  })

  it('a line named exactly as the root is called by the opening\'s configured name', () => {
    const name = lineNames(fixture).get('g8f6.b1c3')!
    expect(name).toEqual({ full: 'Open Game: Accelerated Test', context: null, title: 'Test System', replies: [] })
  })

  it('the London: a line with only the root\'s name is "London System" plus its replies', () => {
    const name = lineNames(load('london')).get('b8c6.e2e3.c8f5.c2c4.e7e6.b1c3')!
    expect(name.full).toBe("Queen's Pawn Game: Accelerated London System")
    expect(displayName(name)).toBe('London System · 3…Bf5 · 4…e6')
    expect(name.context).toBeNull()
  })

  it('a reply is told apart by its label: the same square with and without check is two replies', () => {
    // 5.Bb5+ here; the other Exchange line with a bishop to b5 plays it without check.
    expect(displayName(lineNames(load('caro-kann')).get('d2d4.d7d5.e4d5.c6d5.b1c3.g8f6.f1b5.b8c6')!)).toBe('Exchange Variation · 5.Bb5+')
  })

  it('is memoised per tree', () => {
    expect(lineNames(italian)).toBe(lineNames(italian))
  })
})

describe('punishName', () => {
  it('the position\'s title, then the mistake with its move number and a question mark', () => {
    const at = oneTree(italian).nodes['g8f6.f3g5'] // 4.Ng5, "Italian Game: Two Knights Defense, Knight Attack"
    const name = punishName(italian, at.id, at.mistakes!.find((m) => m.san === 'Qe7')!)
    expect(name.context).toBe('Two Knights Defense')
    expect(name.display).toBe('Knight Attack · 4…Qe7?')
  })
})

describe('practiceName', () => {
  it('a line: its title and the replies that set it apart, which join into the display name', () => {
    const [leafId, line] = [...lineNames(italian)].find(([, n]) => n.replies.length > 0)!
    expect(practiceName(italian, 'lines', leafId)).toEqual({
      display: displayName(line),
      context: line.context,
      title: line.title,
      replies: line.replies,
    })
  })

  it('a punish: the position\'s title, and the mistake where a line has its replies', () => {
    const at = oneTree(italian).nodes['g8f6.f3g5']
    const mistake = at.mistakes!.find((m) => m.san === 'Qe7')!
    expect(practiceName(italian, 'punish', `${at.id}#${mistake.uci}`)).toEqual({
      display: 'Knight Attack · 4…Qe7?',
      context: 'Two Knights Defense',
      title: 'Knight Attack',
      replies: ['4…Qe7?'],
    })
  })

  it('null for an id the tree lacks', () => {
    expect(practiceName(italian, 'lines', 'nope')).toBeNull()
    expect(practiceName(italian, 'punish', 'nope#a1a2')).toBeNull()
  })
})
