/// <reference types="node" />
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { autoChapter, chapterForNode, chapterOf, chapterStatus, chaptersOf, currentChapter, nextChapter, subtreeLeaves } from './chapters'
import { linesOf } from './session'
import { emptyProgress, setChapter } from '../progress/progress'
import type { Progress } from '../progress/progress'
import type { OpeningTree } from '../tree/types'

// practice-chapters decisions.md: a chapter is one of the opponent's first replies after the trunk (the root's
// children), learned most played first; a chapter is learned when none of its moves is New. The expected names
// and counts are read off the committed trees by hand (the root's children, their opening names and leaves).

const read = (id: string): OpeningTree =>
  JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree
const ITALIAN = read('italian')
const NOW = new Date(2026, 9, 5, 10, 0).getTime()

/** Every move of `leafIds`' lines Learning, due well after NOW. */
function learning(tree: OpeningTree, leafIds: string[], p: Progress = emptyProgress()): Progress {
  const out = { ...p, moves: { ...p.moves } }
  for (const line of linesOf(tree)) {
    if (!leafIds.includes(line.leafId)) continue
    for (const key of line.keys) out.moves[key] = { state: 'learning', clean: 1, due: '2026-11-01', last: NOW }
  }
  return out
}

describe('chaptersOf', () => {
  it('the Italian: the four replies to 3.Bc4, most played first, named by the opening they reach, with their lines', () => {
    const chapters = chaptersOf(ITALIAN)
    expect(chapters.map((c) => [c.id, c.reply, c.name, c.leafIds.length])).toEqual([
      ['g8f6', '3…Nf6', 'Two Knights Defense', 13],
      ['f8c5', '3…Bc5', 'Classical Variation', 9],
      ['h7h6', '3…h6', 'Anti-Fried Liver Defense', 10],
      ['d7d6', '3…d6', 'Paris Defense', 5],
    ])
  })

  it('every line is in exactly one chapter', () => {
    const all = chaptersOf(ITALIAN).flatMap((c) => c.leafIds)
    expect([...all].sort()).toEqual(linesOf(ITALIAN).map((l) => l.leafId).sort())
    for (const c of chaptersOf(ITALIAN)) for (const leafId of c.leafIds) expect(chapterOf(ITALIAN, leafId)).toBe(c.id)
  })

  it('a Black opening: White’s replies after 1.e4 c6; a reply whose position has no name of its own is called by the reply', () => {
    expect(chaptersOf(read('caro-kann')).map((c) => c.name)).toEqual(['2.d4', '2.Nf3', 'Hillbilly Attack', '2.Nc3'])
  })

  it('the London: replies that keep the root’s name are called by the reply alone', () => {
    expect(chaptersOf(read('london')).map((c) => c.name)).toEqual(['2…Nc6', '2…Nf6', '2…e6', '2…Bf5', 'Steinitz Countergambit'])
  })

  it('every opening: chapter names are unique within it', () => {
    for (const id of ['caro-kann', 'dutch', 'french', 'italian', 'kings-pawn', 'london', 'queens-gambit', 'queens-pawn', 'ruy-lopez', 'scandinavian', 'scotch', 'sicilian']) {
      const names = chaptersOf(read(id)).map((c) => c.name)
      expect(new Set(names).size, id).toBe(names.length)
    }
  })

  it('a chapter’s own moves leave out the trunk’s (they are in every chapter)', () => {
    const [twoKnights] = chaptersOf(ITALIAN)
    const trunk = linesOf(ITALIAN)[0].keys.slice(0, 3) // 1.e4, 2.Nf3, 3.Bc4
    expect(twoKnights.keys.some((k) => trunk.includes(k))).toBe(false)
    expect(twoKnights.keys.length).toBeGreaterThan(0)
  })
})

describe('the learned rule and the current chapter', () => {
  const [twoKnights, classical, antiFried, paris] = chaptersOf(ITALIAN)

  it('a fresh record: nothing learned, the most played chapter is current', () => {
    expect(currentChapter(ITALIAN, emptyProgress())).toBe('g8f6')
    expect(chapterStatus(ITALIAN, emptyProgress(), NOW).map((s) => [s.chapter.id, s.learned, s.total, s.due, s.done])).toEqual([
      ['g8f6', 0, 13, 0, false],
      ['f8c5', 0, 9, 0, false],
      ['h7h6', 0, 10, 0, false],
      ['d7d6', 0, 5, 0, false],
    ])
  })

  it('a line is learned when none of its moves is New; a chapter when all its lines are, and the next becomes current', () => {
    const one = learning(ITALIAN, [twoKnights.leafIds[0]])
    expect(chapterStatus(ITALIAN, one, NOW)[0].learned).toBe(1)
    expect(currentChapter(ITALIAN, one)).toBe('g8f6')
    const all = learning(ITALIAN, twoKnights.leafIds)
    expect(chapterStatus(ITALIAN, all, NOW)[0]).toMatchObject({ learned: 13, total: 13, done: true })
    expect(currentChapter(ITALIAN, all)).toBe('f8c5')
  })

  it('learned, not Known: Learning moves are enough', () => {
    const all = learning(ITALIAN, twoKnights.leafIds)
    expect(Object.values(all.moves).every((m) => m.state === 'learning')).toBe(true)
    expect(chapterStatus(ITALIAN, all, NOW)[0].done).toBe(true)
  })

  it('due counts a chapter’s own moves whose review has come', () => {
    const p = learning(ITALIAN, classical.leafIds)
    for (const key of classical.keys.slice(0, 2)) p.moves[key] = { ...p.moves[key], due: '2026-10-05' }
    expect(chapterStatus(ITALIAN, p, NOW).map((s) => s.due)).toEqual([0, 2, 0, 0])
  })

  it('a picked chapter is current, learned or not; an unknown id is ignored', () => {
    expect(currentChapter(ITALIAN, setChapter(emptyProgress(), 'italian', 'h7h6', NOW))).toBe('h7h6')
    const learnedPick = setChapter(learning(ITALIAN, paris.leafIds), 'italian', 'd7d6', NOW)
    expect(currentChapter(ITALIAN, learnedPick)).toBe('d7d6')
    expect(currentChapter(ITALIAN, setChapter(emptyProgress(), 'italian', 'nope', NOW))).toBe('g8f6')
    expect(currentChapter(ITALIAN, setChapter(emptyProgress(), 'scotch', 'h7h6', NOW))).toBe('g8f6')
  })

  it('autoChapter ignores the pick: the first chapter not learned', () => {
    const p = setChapter(learning(ITALIAN, twoKnights.leafIds), 'italian', 'd7d6', NOW)
    expect(autoChapter(ITALIAN, p)).toBe('f8c5')
    expect(currentChapter(ITALIAN, p)).toBe('d7d6')
  })

  it('every chapter learned and none picked: no current chapter', () => {
    const all = learning(ITALIAN, linesOf(ITALIAN).map((l) => l.leafId))
    expect(currentChapter(ITALIAN, all)).toBe(null)
  })

  it('nextChapter: the next one not learned after it, wrapping round; null when none is left', () => {
    const p = learning(ITALIAN, [...twoKnights.leafIds, ...antiFried.leafIds])
    expect(nextChapter(ITALIAN, p, 'f8c5')).toBe('d7d6')
    expect(nextChapter(ITALIAN, p, 'd7d6')).toBe('f8c5')
    expect(nextChapter(ITALIAN, learning(ITALIAN, linesOf(ITALIAN).map((l) => l.leafId)), 'g8f6')).toBe(null)
  })

  it('subtreeLeaves and chapterForNode cover internal branches as well as leaves', () => {
    const polerio = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5'
    expect(chapterForNode(ITALIAN, polerio)).toBe('g8f6')
    expect(chapterForNode(ITALIAN, 'root')).toBeNull()
    expect(chapterForNode(ITALIAN, 'nope')).toBeNull()
    const underPolerio = subtreeLeaves(ITALIAN, polerio)
    expect(underPolerio.size).toBe(7)
    for (const id of underPolerio) expect(chapterOf(ITALIAN, id)).toBe('g8f6')
    expect(subtreeLeaves(ITALIAN, twoKnights.nodeId).size).toBe(13)
    expect(subtreeLeaves(ITALIAN, 'nope').size).toBe(0)
  })
})
