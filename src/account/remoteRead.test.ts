import { describe, expect, it } from 'vitest'
import { emptyProgress } from '../progress/progress'
import { afterRemoteRead, readRecord, retryDelayMs } from './remoteRead'

const KNOWN = { state: 'known' as const, clean: 3, due: '2026-10-26', last: 0 }
const local = { ...emptyProgress(), moves: { 'l|1': KNOWN } }
const remote = { ...emptyProgress(), moves: { 'r|1': KNOWN } }

describe('afterRemoteRead', () => {
  it('a failed read merges nothing and saves nothing: retry', () => {
    expect(afterRemoteRead(local, { status: 'failed' })).toEqual({ kind: 'retry' })
  })

  it('no account record yet: the browser record is the merge, to be saved', () => {
    const step = afterRemoteRead(local, { status: 'none' })
    expect(step.kind).toBe('merged')
    if (step.kind === 'merged') expect(Object.keys(step.progress.moves)).toEqual(['l|1'])
  })

  it('an account record: both sides merge', () => {
    const step = afterRemoteRead(local, { status: 'found', record: remote, updatedAt: 0 })
    expect(step.kind).toBe('merged')
    if (step.kind === 'merged') expect(Object.keys(step.progress.moves).sort()).toEqual(['l|1', 'r|1'])
  })
})

describe('retryDelayMs', () => {
  it('backs off from 2 s, doubling, capped at a minute', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map(retryDelayMs)).toEqual([2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000, 60_000])
  })
})

describe('readRecord', () => {
  const stored = { version: 1, moves: { 'r|1': KNOWN }, openingIndex: {}, days: {}, goal: 20 }

  it('a readable record is found, as an object or as text', () => {
    for (const raw of [stored, JSON.stringify(stored)]) {
      const read = readRecord(raw, '2026-10-05T10:00:00Z')
      expect(read.status).toBe('found')
      if (read.status === 'found') {
        expect(Object.keys(read.record.moves)).toEqual(['r|1'])
        expect(read.updatedAt).toBe(Date.parse('2026-10-05T10:00:00Z'))
      }
    }
  })

  it('a record this app cannot read fails, so it is never overwritten: another version, damage, bad text', () => {
    expect(readRecord({ ...stored, version: 2 }, '')).toEqual({ status: 'failed' })
    expect(readRecord({ ...stored, moves: { 'r|1': KNOWN, 'r|2': { state: 'nonsense' } } }, '')).toEqual({ status: 'failed' })
    expect(readRecord('{not json', '')).toEqual({ status: 'failed' })
    expect(readRecord(null, '')).toEqual({ status: 'failed' })
  })
})
