/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../drill'
import { AVAILABLE } from '../openings'
import { planLines } from '../practice/plan'
import { newSession } from '../practice/session'
import { emptyProgress } from '../progress/progress'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'

// The main line first (easier-learning 01; ADR 0012 addendum), on the REAL committed trees: a fresh record's
// first planned line is its first chapter's main line, the most played reply at every node.

const loadTree = (id: string) => JSON.parse(readFileSync(new URL(`./${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree

const NOW = new Date(2026, 11, 12, 10, 0).getTime()

describe.each(AVAILABLE)('the first line: %s', (id) => {
  const tree = loadTree(id)
  const band = oneTree(tree)

  /** The first chapter (the most played reply to the band line), then the most played reply at every node: by share, then games (as src/practice/session.test.ts). */
  const mainLeaf = (): string => {
    const playedMore = (a: string, b: string) => {
      const [x, y] = [band.nodes[a].opponentMove!, band.nodes[b].opponentMove!]
      return y.share > x.share || (y.share === x.share && y.games > x.games) ? b : a
    }
    let at = band.nodes.root.children.reduce(playedMore)
    while (band.nodes[at].children.length > 0) at = band.nodes[at].children.reduce(playedMore)
    return at
  }

  it("a fresh record's plan opens on its first chapter's main line", () => {
    const fresh = emptyProgress()
    const plan = planLines(newSession(fresh.goal), tree, fresh, NOW, mulberry32(12))
    expect(plan[0]?.leafId).toBe(mainLeaf())
  })
})
