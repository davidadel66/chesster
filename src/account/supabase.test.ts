import { describe, expect, it } from 'vitest'
import { lazyClient } from './supabase'

// ui-ux 20: the Supabase client is made on first use from its own chunk, so the landing never downloads it.

describe('lazyClient', () => {
  it('answers null at once, and never loads the library, when accounts are not set up', async () => {
    let loads = 0
    const get = lazyClient(null, async () => {
      loads++
      return 'client'
    })
    expect(await get()).toBeNull()
    expect(await get()).toBeNull()
    expect(loads).toBe(0)
  })

  it('makes one client, however many callers ask and however early', async () => {
    let loads = 0
    const get = lazyClient({ url: 'https://x.supabase.co', anonKey: 'k' }, async ({ url }) => {
      loads++
      return { url }
    })
    const [a, b] = await Promise.all([get(), get()])
    const c = await get()
    expect(a).toEqual({ url: 'https://x.supabase.co' })
    expect(b).toBe(a)
    expect(c).toBe(a)
    expect(loads).toBe(1)
  })

  it('tries again on the next call after a load that failed (a chunk that did not arrive)', async () => {
    let loads = 0
    const get = lazyClient({ url: 'https://x.supabase.co', anonKey: 'k' }, async () => {
      loads++
      if (loads === 1) throw new Error('chunk failed')
      return 'client'
    })
    await expect(get()).rejects.toThrow('chunk failed')
    expect(await get()).toBe('client')
    expect(await get()).toBe('client')
    expect(loads).toBe(2)
  })
})
