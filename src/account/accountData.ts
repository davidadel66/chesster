import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { currentRows } from '../analysis/queue'
import type { AnalysisRow } from '../analysis/queue'
import type { GameSummary } from '../progress/progress'
import { loadAnalysisRows } from './analysis'
import { loadConnections } from './connections'
import type { Connection, SyncAnswer, SyncedGame } from './connections'
import { gamesOfRows, loadAccountGames } from './games'
import type { Session } from './session'

/**
 * The account's data, read once (fast-sync spec "One account store"; ADR 0010): the connections, the games and
 * the analysis rows, each its own load, held by Root and passed down as props. Signed in, the three are read in
 * parallel, once; after that the store changes only through its actions and no page reads: a sync's answer
 * carries its connections and the game rows it wrote, which are merged (fast-sync 07). The transitions are the
 * pure `accountReducer`; `useAccountData` runs the reads.
 */
export type Load<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'done'; value: T }

/** A load's value once it is read, else `fallback`. */
export const valueOr = <T, F>(load: Load<T>, fallback: F): T | F => (load.status === 'done' ? load.value : fallback)

export interface AccountData {
  connections: Load<Connection[]>
  games: Load<Record<string, GameSummary>>
  analysis: Load<Record<string, AnalysisRow>>
  /** The games' last reload failed after a good read (the games on show may be behind): its message, until a read lands. */
  gamesReloadError: string | null
}

export type AccountPart = 'connections' | 'games' | 'analysis'
type PartValue = { [P in AccountPart]: AccountData[P] extends Load<infer T> ? T : never }

const LOADING = { status: 'loading' } as const
export const ACCOUNT_LOADING: AccountData = { connections: LOADING, games: LOADING, analysis: LOADING, gamesReloadError: null }
/** Signed out, or accounts off: nothing, and nothing to wait for. */
export const ACCOUNT_EMPTY: AccountData = {
  connections: { status: 'done', value: [] },
  games: { status: 'done', value: {} },
  analysis: { status: 'done', value: {} },
  gamesReloadError: null,
}

/** The data with the account it belongs to: an action for another account (a read that lands late) changes nothing. */
export interface AccountState {
  userId: string | null
  data: AccountData
}

export type AccountAction =
  /** An account signed in (or out: null): everything starts over. */
  | { type: 'start'; userId: string | null }
  /** A read of the part begins: a failed part goes back to loading (the Retry); a loaded one keeps its rows on show. */
  | { type: 'reading'; userId: string; part: AccountPart }
  | { [P in AccountPart]: { type: 'loaded'; userId: string; part: P; value: PartValue[P] } }[AccountPart]
  /** A read failed: the part's error, unless it was loaded (the rows stay). */
  | { type: 'failed'; userId: string; part: AccountPart; message: string }
  /** A sync's answer: its connections replace the store's. */
  | { type: 'connections'; userId: string; connections: Connection[] }
  /** A sync's answer: the game rows it added or rewrote, merged by id among the games read. */
  | { type: 'mergeGames'; userId: string; rows: readonly SyncedGame[] }
  | { type: 'putAnalysisRow'; userId: string; row: AnalysisRow }
  | { type: 'setAnalysis'; userId: string; rows: Record<string, AnalysisRow> }

export function accountReducer(state: AccountState, action: AccountAction): AccountState {
  if (action.type === 'start') return { userId: action.userId, data: ACCOUNT_LOADING }
  if (action.userId !== state.userId) return state
  const { data } = state
  const next = (change: Partial<AccountData>): AccountState => ({ ...state, data: { ...data, ...change } })
  switch (action.type) {
    case 'reading':
      return data[action.part].status === 'error' ? next({ [action.part]: LOADING }) : state
    case 'loaded':
      if (action.part !== 'games') return next({ [action.part]: { status: 'done', value: action.value } })
      // The rows of games that are gone, or whose moves changed, go with them (`currentRows`): a disconnect reads no rows again.
      return next({ games: { status: 'done', value: action.value }, gamesReloadError: null, analysis: standing(data.analysis, valueOr(data.games, NO_GAMES), action.value) })
    case 'failed':
      if (data[action.part].status !== 'done') return next({ [action.part]: { status: 'error', message: action.message } })
      return action.part === 'games' ? next({ gamesReloadError: action.message }) : state
    case 'connections':
      return next({ connections: { status: 'done', value: action.connections } })
    case 'mergeGames': {
      // Before the games are read there is nothing to merge into: the read brings them (`gamesAfterSync` asks for it).
      if (data.games.status !== 'done' || action.rows.length === 0) return state
      const value = { ...data.games.value, ...gamesOfRows(action.rows) }
      return next({ games: { status: 'done', value }, analysis: standing(data.analysis, data.games.value, value) })
    }
    case 'putAnalysisRow':
      // Before the rows are read there is nothing to put one among: the read brings it.
      // Nor for a game that went while its row was written.
      if (data.analysis.status !== 'done' || (data.games.status === 'done' && !(action.row.id in data.games.value))) return state
      return next({ analysis: { status: 'done', value: { ...data.analysis.value, [action.row.id]: action.row } } })
    case 'setAnalysis':
      // Read while a game went: its row isn't kept.
      return next({ analysis: { status: 'done', value: data.games.status === 'done' ? currentRows(action.rows, NO_GAMES, data.games.value) : action.rows } })
  }
}

const NO_GAMES: Record<string, GameSummary> = {}

/** The loaded rows that still stand for the games as they now are (read again, or merged); the same load when all do. */
function standing(analysis: AccountData['analysis'], before: Record<string, GameSummary>, now: Record<string, GameSummary>): AccountData['analysis'] {
  if (analysis.status !== 'done') return analysis
  const value = currentRows(analysis.value, before, now)
  return value === analysis.value ? analysis : { status: 'done', value }
}

/** What the pages see: the data of the account signed in; loading until its reads start; empty when signed out or off. */
export function accountDataOf(state: AccountState, session: Session['status'], userId: string | null): AccountData {
  if (session === 'off' || session === 'out') return ACCOUNT_EMPTY
  return userId !== null && state.userId === userId ? state.data : ACCOUNT_LOADING
}

/**
 * What a sync's answer means for the store's games (fast-sync 07). 'merge': the answer carries the rows it wrote,
 * and nothing is read. 'read': it says `reload` (more rows than it carries); or the games on show are `behind` (the
 * last reload failed); or there are rows but the store isn't `ready` for them (the games aren't read yet, or a read
 * is on its way that may be from before the sync). 'none': the sync wrote nothing.
 *
 * An answer without `games` falls back to reading when the stored games may differ: a throttled answer (another
 * tab or device synced, and its games aren't in this one), or a server from before the rows that added or rewrote
 * games, or from before `changed` (it may have rewritten some).
 */
export function gamesAfterSync(answer: SyncAnswer, store: { ready: boolean; behind: boolean }): 'merge' | 'read' | 'none' {
  if (store.behind || answer.reload) return 'read'
  if (answer.games === undefined) return answer.skipped || answer.changed === undefined || answer.added + answer.changed > 0 ? 'read' : 'none'
  if (answer.games.length === 0) return 'none'
  return store.ready ? 'merge' : 'read'
}

/** The store as Root passes it down: the data and its actions. */
export interface AccountStore extends AccountData {
  /** Reads a part again (all three with none): after a failed read (the Retry), or a disconnect. */
  reload: (part?: AccountPart) => void
  /** Applies a sync's answer: its connections replace the store's and its game rows are merged; the games are read only when it can't carry them (`gamesAfterSync`). */
  applySync: (answer: SyncAnswer) => void
  /** One analysis row written (the queue's, from ticket 03). */
  putAnalysisRow: (row: AnalysisRow) => void
  /** Every analysis row, read again by the queue (ticket 03). */
  setAnalysis: (rows: Record<string, AnalysisRow>) => void
}

const READS: { [P in AccountPart]: (userId: string) => Promise<PartValue[P]> } = { connections: loadConnections, games: loadAccountGames, analysis: loadAnalysisRows }
const PARTS: readonly AccountPart[] = ['connections', 'games', 'analysis']

export function useAccountData(session: Session): AccountStore {
  const userId = session.status === 'in' ? session.user.id : null
  const [state, dispatch] = useReducer(accountReducer, { userId: null, data: ACCOUNT_LOADING })
  // Only the latest read of a part lands (a reload can overlap the one before).
  const latest = useRef<Record<AccountPart, number>>({ connections: 0, games: 0, analysis: 0 })
  // The account the reads were started for: a sync or a Retry of an account since signed out touches nothing.
  const startedFor = useRef<string | null>(null)
  // Where the games' reads stand, for a sync's answer (`gamesAfterSync`); refs, since the answer of a sync begun
  // before the games landed is applied by a callback from that render. `reading`: a read is on its way (rows
  // merged now could be overwritten by it, were it from before their sync); `read`: one has landed for this
  // account; `behind`: the last one failed after that.
  const gamesReads = useRef({ reading: false, read: false, behind: false })
  const read = useCallback(
    (part: AccountPart) => {
      if (userId === null || startedFor.current !== userId) return
      const ticket = ++latest.current[part]
      const land = (action: AccountAction) => {
        if (latest.current[part] !== ticket) return
        if (part === 'games') gamesReads.current = action.type === 'loaded' ? { reading: false, read: true, behind: false } : { ...gamesReads.current, reading: false, behind: gamesReads.current.read }
        dispatch(action)
      }
      if (part === 'games') gamesReads.current.reading = true
      dispatch({ type: 'reading', userId, part })
      READS[part](userId).then(
        (value) => land({ type: 'loaded', userId, part, value } as AccountAction),
        (e: unknown) => land({ type: 'failed', userId, part, message: e instanceof Error ? e.message : String(e) }),
      )
    },
    [userId],
  )
  // Signing in reads the three once; signing out (or in as someone else) starts over. Once per account: an effect
  // run again for the same one (StrictMode's second run in development) reads nothing.
  useEffect(() => {
    if (startedFor.current === userId) return
    startedFor.current = userId
    gamesReads.current = { reading: false, read: false, behind: false }
    dispatch({ type: 'start', userId })
    for (const part of PARTS) read(part)
  }, [userId, read])

  const data = accountDataOf(state, session.status, userId)
  const reload = useCallback((part?: AccountPart) => (part ? [part] : PARTS).forEach(read), [read])
  const applySync = useCallback(
    (answer: SyncAnswer) => {
      if (userId === null || startedFor.current !== userId) return
      latest.current.connections++ // a read of the connections still on its way is older than the answer: it no longer lands
      dispatch({ type: 'connections', userId, connections: answer.connections })
      const { reading, read: landed, behind } = gamesReads.current
      const step = gamesAfterSync(answer, { ready: landed && !reading, behind })
      if (step === 'merge') dispatch({ type: 'mergeGames', userId, rows: answer.games ?? [] })
      else if (step === 'read') read('games')
    },
    [userId, read],
  )
  const putAnalysisRow = useCallback((row: AnalysisRow) => userId !== null && dispatch({ type: 'putAnalysisRow', userId, row }), [userId])
  const setAnalysis = useCallback((rows: Record<string, AnalysisRow>) => userId !== null && dispatch({ type: 'setAnalysis', userId, rows }), [userId])
  return useMemo(() => ({ ...data, reload, applySync, putAnalysisRow, setAnalysis }), [data, reload, applySync, putAnalysisRow, setAnalysis])
}
