import type { SupabaseClient } from '@supabase/supabase-js'
import type { Deps } from './deps'

/**
 * A fake of the slice of Supabase the functions use, for Vitest: tables as arrays of rows, the chainable
 * query builder for select/eq/upsert/delete/maybeSingle, and auth.getUser by a token→user map.
 */
export interface FakeDb {
  tables: Record<string, Record<string, unknown>[]>
  users: Record<string, { id: string; email: string | null }>
}

function builder(db: FakeDb, table: string) {
  const rows = () => (db.tables[table] ??= [])
  const filters: ((r: Record<string, unknown>) => boolean)[] = []
  let op: 'select' | 'delete' | 'upsert' | 'insert' = 'select'
  let payload: Record<string, unknown>[] = []
  let conflict: string[] = []
  let single = false
  const run = () => {
    const matches = rows().filter((r) => filters.every((f) => f(r)))
    if (op === 'delete') {
      db.tables[table] = rows().filter((r) => !matches.includes(r))
      return { data: null, error: null }
    }
    if (op === 'upsert' || op === 'insert') {
      for (const p of payload) {
        const i = conflict.length ? rows().findIndex((r) => conflict.every((k) => r[k] === p[k])) : -1
        if (i >= 0) rows()[i] = { ...rows()[i], ...p }
        else rows().push({ ...p })
      }
      return { data: null, error: null }
    }
    if (single) return { data: matches[0] ?? null, error: null }
    return { data: matches, error: null }
  }
  const api = {
    select: () => api,
    eq(col: string, v: unknown) {
      filters.push((r) => r[col] === v)
      return api
    },
    in(col: string, vs: unknown[]) {
      filters.push((r) => vs.includes(r[col]))
      return api
    },
    lt(col: string, v: string) {
      filters.push((r) => r[col] === null || String(r[col]) < v)
      return api
    },
    or() {
      return api
    },
    limit() {
      return api
    },
    order() {
      return api
    },
    maybeSingle() {
      single = true
      return api
    },
    delete() {
      op = 'delete'
      return api
    },
    upsert(p: Record<string, unknown> | Record<string, unknown>[], o?: { onConflict?: string }) {
      op = 'upsert'
      payload = Array.isArray(p) ? p : [p]
      conflict = (o?.onConflict ?? '').split(',').filter(Boolean)
      return api
    },
    insert(p: Record<string, unknown> | Record<string, unknown>[]) {
      op = 'insert'
      payload = Array.isArray(p) ? p : [p]
      return api
    },
    then(resolve: (v: { data: unknown; error: null }) => unknown, reject?: (e: unknown) => unknown) {
      return Promise.resolve(run()).then(resolve, reject)
    },
  }
  return api
}

export function fakeDeps(db: FakeDb, fetchImpl: typeof fetch, now = () => 1_700_000_000_000): Deps {
  const supabase = {
    from: (table: string) => builder(db, table),
    auth: {
      getUser: async (token: string) => {
        const user = db.users[token]
        return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'bad token' } }
      },
    },
  } as unknown as SupabaseClient
  return { supabase, fetch: fetchImpl, now }
}
