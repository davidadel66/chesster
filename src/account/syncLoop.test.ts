import { describe, expect, it } from 'vitest'
import { SYNC_CALLS_MAX, syncLoop, syncingText } from './syncLoop'

interface Answer {
  connections: string[]
  added: number
  skipped: boolean
  more?: boolean
}
const scripted = (answers: (Answer | Error)[]) => {
  let calls = 0
  const post = () => {
    const next = answers[Math.min(calls++, answers.length - 1)]
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next)
  }
  return { post, calls: () => calls }
}

describe('syncLoop', () => {
  it('one call when the server has no more: an ordinary sync', async () => {
    const server = scripted([{ connections: ['a'], added: 2, skipped: false }])
    const applied: Answer[] = []
    expect(await syncLoop(server.post, (a) => applied.push(a))).toEqual({ connections: ['a'], added: 2, skipped: false })
    expect(server.calls()).toBe(1)
    expect(applied).toHaveLength(1)
  })

  it('calls again while the answer says more, applying each answer as it lands and summing `added`', async () => {
    const server = scripted([
      { connections: ['oct'], added: 3, skipped: false, more: true },
      { connections: ['sep'], added: 0, skipped: false, more: true },
      { connections: ['done'], added: 4, skipped: false },
    ])
    const applied: string[] = []
    const total = await syncLoop(server.post, (a: Answer) => applied.push(a.connections[0]))
    expect(applied).toEqual(['oct', 'sep', 'done'])
    expect(total).toEqual({ connections: ['done'], added: 7, skipped: false })
  })

  it('a throttled answer is skipped; a sync that worked anything is not', async () => {
    expect((await syncLoop(scripted([{ connections: [], added: 0, skipped: true }]).post, () => {})).skipped).toBe(true)
  })

  it(`stops after ${SYNC_CALLS_MAX} calls, whatever the server says`, async () => {
    const server = scripted([{ connections: [], added: 1, skipped: false, more: true }])
    expect((await syncLoop(server.post, () => {})).added).toBe(SYNC_CALLS_MAX)
    expect(server.calls()).toBe(40)
  })

  it('stops on a call that fails, keeping what was applied; the failure is the caller’s', async () => {
    const server = scripted([{ connections: ['oct'], added: 3, skipped: false, more: true }, new Error('the sync is down')])
    const applied: Answer[] = []
    await expect(syncLoop(server.post, (a) => applied.push(a))).rejects.toThrow('the sync is down')
    expect(applied).toHaveLength(1)
    expect(server.calls()).toBe(2)
  })

  it('stops at a sign-out: the answer that lands after it is not applied, and nothing more is asked', async () => {
    const server = scripted([{ connections: ['oct'], added: 3, skipped: false, more: true }])
    const applied: Answer[] = []
    let signedIn = true
    let calls = 0
    const post = () => {
      // Signed out while the third call is on its way.
      if (++calls === 3) signedIn = false
      return server.post()
    }
    const total = await syncLoop(post, (a) => applied.push(a), () => signedIn)
    expect(applied).toHaveLength(2)
    expect(calls).toBe(3)
    expect(total.added).toBe(6)
    // Signed out between two calls: the next one is never made.
    let made = 0
    signedIn = true
    await syncLoop(
      () => {
        made++
        return server.post()
      },
      () => (signedIn = false),
      () => signedIn,
    )
    expect(made).toBe(1)
  })
})

describe('syncingText', () => {
  it('names the month in flight, short, and is plain without one', () => {
    expect(syncingText('2026/10')).toBe('Syncing · Oct 2026')
    expect(syncingText('2025/01')).toBe('Syncing · Jan 2025')
    expect(syncingText(undefined)).toBe('Syncing…')
    expect(syncingText(undefined, 'Syncing your games…')).toBe('Syncing your games…')
    expect(syncingText('2026/13')).toBe('Syncing…')
    expect(syncingText('soon')).toBe('Syncing…')
  })
})
