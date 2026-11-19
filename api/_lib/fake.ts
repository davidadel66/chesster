import type { SupabaseClient } from '@supabase/supabase-js'
import type { Deps } from './deps'

/**
 * A fake of the slice of Supabase the functions use, for Vitest: tables as arrays of rows, the chainable
 * query builder for select/eq/order/range/upsert/delete/maybeSingle, and auth.getUser by a token→user map.
 * `maxRows`, when set, caps every select the way a project's "Max rows" does: silently, after `range`.
 * A select asked for `{ count: 'exact' }` also answers `count`: every matching row, whatever the range or the cap.
 * `failWrites` makes every upsert/insert into the named tables answer that error and write nothing.
 * `failUpdates` does the same for every update of the named tables.
 * `missingColumns` names columns a table doesn't have yet: a write naming one answers PostgREST's PGRST204 and writes nothing.
 * `log`, when given, gets one entry per round trip (each awaited query: its table and operation), in order.
 */
export interface FakeDb {
  tables: Record<string, Record<string, unknown>[]>
  users: Record<string, { id: string; email: string | null }>
  maxRows?: number
  failWrites?: Record<string, string>
  failUpdates?: Record<string, string>
  missingColumns?: Record<string, string[]>
  log?: { table: string; op: 'select' | 'delete' | 'upsert' | 'insert' | 'update' }[]
}

function builder(db: FakeDb, table: string) {
  const rows = () => (db.tables[table] ??= [])
  const filters: ((r: Record<string, unknown>) => boolean)[] = []
  let op: 'select' | 'delete' | 'upsert' | 'insert' | 'update' = 'select'
  let payload: Record<string, unknown>[] = []
  let conflict: string[] = []
  let ignoreDuplicates = false
  let single = false
  let counted = false
  const orders: string[] = []
  let window: [number, number] | null = null
  const run = () => {
    const matches = rows().filter((r) => filters.every((f) => f(r)))
    const byOrder = (a: Record<string, unknown>, b: Record<string, unknown>) => {
      for (const col of orders) {
        const x = String(a[col])
        const y = String(b[col])
        if (x !== y) return x < y ? -1 : 1
      }
      return 0
    }
    if (op === 'delete') {
      db.tables[table] = rows().filter((r) => !matches.includes(r))
      return { data: null, error: null }
    }
    if (op === 'upsert' || op === 'insert' || op === 'update') {
      const failure = (op === 'update' ? db.failUpdates : db.failWrites)?.[table]
      if (failure !== undefined) return { data: null, error: { message: failure } }
      const missing = (db.missingColumns?.[table] ?? []).find((col) => payload.some((p) => col in p))
      if (missing !== undefined) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${missing}' column of '${table}' in the schema cache` } }
      if (op === 'update') {
        for (const r of matches) Object.assign(r, payload[0])
        return { data: null, error: null }
      }
      for (const p of payload) {
        const i = conflict.length ? rows().findIndex((r) => conflict.every((k) => r[k] === p[k])) : -1
        if (i >= 0 && ignoreDuplicates) continue // ON CONFLICT DO NOTHING
        if (i >= 0) rows()[i] = { ...rows()[i], ...p }
        else rows().push({ ...p })
      }
      return { data: null, error: null }
    }
    if (single) return { data: matches[0] ?? null, error: null }
    const sorted = orders.length ? matches.slice().sort(byOrder) : matches
    const ranged = window ? sorted.slice(window[0], window[1] + 1) : sorted
    return { data: db.maxRows === undefined ? ranged : ranged.slice(0, db.maxRows), error: null, ...(counted ? { count: matches.length } : {}) }
  }
  const api = {
    select(_columns?: string, o?: { count?: 'exact' }) {
      counted = o?.count === 'exact'
      return api
    },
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
    order(col: string) {
      orders.push(col)
      return api
    },
    range(from: number, to: number) {
      window = [from, to]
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
    upsert(p: Record<string, unknown> | Record<string, unknown>[], o?: { onConflict?: string; ignoreDuplicates?: boolean }) {
      op = 'upsert'
      ignoreDuplicates = o?.ignoreDuplicates ?? false
      payload = Array.isArray(p) ? p : [p]
      conflict = (o?.onConflict ?? '').split(',').filter(Boolean)
      return api
    },
    update(p: Record<string, unknown>) {
      op = 'update'
      payload = [p]
      return api
    },
    insert(p: Record<string, unknown> | Record<string, unknown>[]) {
      op = 'insert'
      payload = Array.isArray(p) ? p : [p]
      return api
    },
    then(resolve: (v: { data: unknown; error: { message: string; code?: string } | null; count?: number }) => unknown, reject?: (e: unknown) => unknown) {
      db.log?.push({ table, op })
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
