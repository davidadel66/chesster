/**
 * Supabase's Data API returns at most a project's "Max rows" per response (1000 by default), silently cutting
 * the rest. Pages of rows `[from, to]` (inclusive, as `.range()` takes them) are read until one comes back
 * empty, each starting after the rows already read, so a cap below the page size still reads everything.
 * A page that throws stops the read and the error reaches the caller.
 */
export const PAGE_SIZE = 1000

export async function fetchAllPages<T>(fetchPage: (from: number, to: number) => Promise<T[]>, pageSize = PAGE_SIZE): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const page = await fetchPage(rows.length, rows.length + pageSize - 1)
    if (page.length === 0) return rows
    rows.push(...page)
  }
}
