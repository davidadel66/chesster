import { mergeProgress } from '../progress/merge'
import type { Progress } from '../progress/progress'

/**
 * Reading the account's progress record has three outcomes: the record, no record yet (a new account), or
 * a failed read (a network blip, a Supabase error, a paused project). Only the first two may merge: after a
 * failure nothing is known about the account's copy, so writing the browser's over it could lose progress.
 */
export type RemoteRead = { status: 'found'; record: Progress; updatedAt: number } | { status: 'none' } | { status: 'failed' }

/** What sign-in does with a read: merge (then save the merge to the account), or keep the browser copy and retry. */
export type AfterRead = { kind: 'merged'; progress: Progress } | { kind: 'retry' }

export function afterRemoteRead(local: Progress, read: RemoteRead): AfterRead {
  if (read.status === 'failed') return { kind: 'retry' }
  return { kind: 'merged', progress: mergeProgress(local, read.status === 'found' ? read.record : null) }
}

/** The wait before retry `attempt` (0 = the first retry): 2 s, doubling, capped at a minute. */
export const retryDelayMs = (attempt: number): number => Math.min(60_000, 2_000 * 2 ** attempt)
