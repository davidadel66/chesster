/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AVAILABLE } from '../openings'
import { displayName, lineNames } from '../practice/names'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'

// Line names on the REAL committed trees (practice-fork spec "Names"): every line of every available opening
// has a name, and no two lines of an opening share one.

const loadTree = (id: string) => JSON.parse(readFileSync(new URL(`./${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree

describe.each(AVAILABLE)('line names: %s', (id) => {
  const tree = loadTree(id)
  const names = lineNames(tree)

  it('names every line', () => {
    const leaves = Object.values(oneTree(tree).nodes).filter((n) => n.children.length === 0)
    expect([...names.keys()].sort()).toEqual(leaves.map((n) => n.id).sort())
    for (const name of names.values()) expect(name.title).not.toBe('')
  })

  it('no two lines share a display name', () => {
    const shown = [...names.values()].map(displayName)
    expect(shown.filter((s, i) => shown.indexOf(s) !== i)).toEqual([])
  })

  it('a display name is at most 42 characters, with at most three replies', () => {
    for (const name of names.values()) {
      expect(displayName(name).length, displayName(name)).toBeLessThanOrEqual(42)
      expect(name.replies.length, displayName(name)).toBeLessThanOrEqual(3)
    }
  })
})

it('the measured spread: 801 lines; 82 / 475 / 242 / 2 need 0 / 1 / 2 / 3 replies', () => {
  const spread = [0, 0, 0, 0]
  for (const id of AVAILABLE) for (const name of lineNames(loadTree(id)).values()) spread[name.replies.length]++
  expect(spread).toEqual([82, 475, 242, 2])
})
