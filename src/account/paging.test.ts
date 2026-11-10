import { describe, expect, it } from 'vitest'
import { fetchAllPages } from './paging'

/** A table of `n` rows served in pages, as PostgREST would with `.range(from, to)` and a row cap. */
const table = (n: number, cap = Infinity) => {
  const rows = Array.from({ length: n }, (_, i) => i)
  const calls: [number, number][] = []
  const fetchPage = async (from: number, to: number) => {
    calls.push([from, to])
    return rows.slice(from, Math.min(to + 1, from + cap))
  }
  return { rows, calls, fetchPage }
}

describe('fetchAllPages', () => {
  it('reads one empty page for an empty table', async () => {
    const t = table(0)
    expect(await fetchAllPages(t.fetchPage, 3)).toEqual([])
    expect(t.calls).toEqual([[0, 2]])
  })

  it('reads every row across pages, then stops at the first empty page', async () => {
    const t = table(7)
    expect(await fetchAllPages(t.fetchPage, 3)).toEqual(t.rows)
    expect(t.calls).toEqual([
      [0, 2],
      [3, 5],
      [6, 8],
      [7, 9],
    ])
  })

  it('still reads every row when the server caps a response below the page size', async () => {
    const t = table(7, 2)
    expect(await fetchAllPages(t.fetchPage, 5)).toEqual(t.rows)
  })

  it('passes a failed page on to the caller', async () => {
    const failing = async () => {
      throw new Error('permission denied')
    }
    await expect(fetchAllPages(failing, 3)).rejects.toThrow('permission denied')
  })
})
