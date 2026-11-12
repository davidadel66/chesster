import { useEffect, useRef, useState } from 'react'
import type { GameSummary } from '../progress/progress'
import { loadAccountGames } from './games'
import type { Session } from './session'
import type { VisitSync } from './visitSync'

/** The account's games as `useAccountGames` holds them. */
export type AccountGames = Record<string, GameSummary> | 'loading' | 'failed' | null

/**
 * The account's games, for your level (auto-level spec, "Where the level is held"): read once per sign-in and
 * again after each visit sync that fetched something (`visitSync.version`). 'loading' while signed in before
 * the first read has landed (a failed read counts as landed, with no games: the cached level stays the
 * fallback); null when signed out. `onRead` hears each read as it lands.
 */
export function useAccountGames(session: Session, visitSync: VisitSync, onRead: (games: Record<string, GameSummary>) => void): AccountGames {
  const userId = session.status === 'in' ? session.user.id : null
  // Tagged with the account it was read for: signed out or in as someone else, it doesn't count.
  const [read, setRead] = useState<{ userId: string; games: Record<string, GameSummary> | 'failed' } | null>(null)
  const { version } = visitSync
  const heard = useRef(onRead)
  useEffect(() => {
    heard.current = onRead
  })
  useEffect(() => {
    if (userId === null) return
    let live = true
    loadAccountGames(userId).then(
      (games) => {
        if (!live) return
        setRead({ userId, games })
        heard.current(games)
      },
      () => live && setRead((r) => (r?.userId === userId && r.games !== 'failed' ? r : { userId, games: 'failed' })),
    )
    return () => {
      live = false
    }
  }, [userId, version])
  if (userId === null) return null
  return read?.userId === userId ? read.games : 'loading'
}
