/**
 * Supabase's Data API returns at most a project's "Max rows" per response (1000 by default), silently cutting
 * the rest. Pages of rows `[from, to]` (inclusive, as `.range()` takes them) are read, each starting after the
 * rows already read, so a cap below the page size still reads everything. The first page (`first`) may report the
 * exact total (PostgREST's count): the read then stops once it has that many rows, with no empty request after
 * them. With no total it reads until a page comes back empty. A page that throws stops the read and the error
 * reaches the caller.
 */
export const PAGE_SIZE = 1000

/** A page of rows; the first may carry the table's exact total (null or absent: unknown). */
export type Page<T> = T[] | { rows: T[]; total?: number | null }

export async function fetchAllPages<T>(fetchPage: (from: number, to: number, first: boolean) => Promise<Page<T>>, pageSize = PAGE_SIZE): Promise<T[]> {
  const rows: T[] = []
  let total: number | null = null
  for (let first = true; ; first = false) {
    const answer = await fetchPage(rows.length, rows.length + pageSize - 1, first)
    const page = Array.isArray(answer) ? answer : answer.rows
    if (first && !Array.isArray(answer)) total = answer.total ?? null
    rows.push(...page)
    // An empty page ends it either way: rows deleted since the count must not loop the read.
    if (page.length === 0 || (total !== null && rows.length >= total)) return rows
  }
}
