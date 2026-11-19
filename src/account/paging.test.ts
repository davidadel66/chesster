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

  describe('with the exact total from the first page', () => {
    /** As `table`, the first page also reporting the total (PostgREST's exact count). */
    const counted = (n: number, cap = Infinity) => {
      const t = table(n, cap)
      const firsts: boolean[] = []
      const fetchPage = async (from: number, to: number, first: boolean) => {
        firsts.push(first)
        const rows = await t.fetchPage(from, to)
        return first ? { rows, total: n } : rows
      }
      return { ...t, firsts, fetchPage }
    }

    it('makes one request for an empty table', async () => {
      const t = counted(0)
      expect(await fetchAllPages(t.fetchPage, 3)).toEqual([])
      expect(t.calls).toEqual([[0, 2]])
    })

    it('makes one request when the first page holds every row, and no empty one after it', async () => {
      const t = counted(3)
      expect(await fetchAllPages(t.fetchPage, 3)).toEqual(t.rows)
      expect(t.calls).toEqual([[0, 2]])
      expect(t.firsts).toEqual([true])
    })

    it('reads a total above the server’s row cap in several pages, asking for the total once', async () => {
      const t = counted(7, 2)
      expect(await fetchAllPages(t.fetchPage, 5)).toEqual(t.rows)
      expect(t.calls).toEqual([
        [0, 4],
        [2, 6],
        [4, 8],
        [6, 10],
      ])
      expect(t.firsts).toEqual([true, false, false, false])
    })

    it('stops at an empty page when rows went away after the count', async () => {
      const t = table(2)
      const fetchPage = async (from: number, to: number, first: boolean) => {
        const rows = await t.fetchPage(from, to)
        return first ? { rows, total: 5 } : rows
      }
      expect(await fetchAllPages(fetchPage, 3)).toEqual(t.rows)
      expect(t.calls).toEqual([
        [0, 2],
        [2, 4],
      ])
    })

    it('reads to an empty page when the first page reports no total', async () => {
      const t = table(3)
      const fetchPage = async (from: number, to: number) => ({ rows: await t.fetchPage(from, to), total: null })
      expect(await fetchAllPages(fetchPage, 3)).toEqual(t.rows)
      expect(t.calls).toEqual([
        [0, 2],
        [3, 5],
      ])
    })
  })
})
