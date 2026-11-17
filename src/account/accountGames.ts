import { useEffect, useState } from 'react'
import type { GameSummary } from '../progress/progress'
import { loadAccountGames } from './games'
import type { Session } from './session'
import type { VisitSync } from './visitSync'

/** The account's games as `useAccountGames` holds them. */
export type AccountGames = Record<string, GameSummary> | 'loading' | 'failed' | null

/**
 * The account's games, for your rating (one-tree spec "Bots at your rating"; restored from auto-level's): read
 * once per sign-in and again after each visit sync that fetched something (`visitSync.version`). 'loading'
 * while signed in before the first read has landed; 'failed' when it failed (a later read that lands replaces
 * it); null when signed out.
 */
export function useAccountGames(session: Session, visitSync: VisitSync): AccountGames {
  const userId = session.status === 'in' ? session.user.id : null
  // Tagged with the account it was read for: signed out or in as someone else, it doesn't count.
  const [read, setRead] = useState<{ userId: string; games: Record<string, GameSummary> | 'failed' } | null>(null)
  const { version } = visitSync
  useEffect(() => {
    if (userId === null) return
    let live = true
    loadAccountGames(userId).then(
      (games) => live && setRead({ userId, games }),
      () => live && setRead((r) => (r?.userId === userId && r.games !== 'failed' ? r : { userId, games: 'failed' })),
    )
    return () => {
      live = false
    }
  }, [userId, version])
  if (userId === null) return null
  return read?.userId === userId ? read.games : 'loading'
}
