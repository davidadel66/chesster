import { describe, expect, it } from 'vitest'
import { assetsToWarm, staleCaches } from './warm'

describe('assetsToWarm', () => {
  it('hands the worker the build files the page fetched before it took over, once each', () => {
    const origin = 'https://chesster.app'
    expect(
      assetsToWarm(
        [
          'https://chesster.app/',
          'https://chesster.app/assets/index-CHR9gCYg.js',
          'https://chesster.app/assets/italian.tree-DrD1y-EU.js',
          'https://chesster.app/assets/italian.tree-DrD1y-EU.js',
          'https://chesster.app/assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2',
          'https://chesster.app/engine/stockfish-19-lite-single.wasm',
          'https://chesster.app/api/sync',
          'https://fake.supabase.co/assets/x.js',
          'https://fake.supabase.co/auth/v1/user',
        ],
        origin,
      ),
    ).toEqual([
      'https://chesster.app/assets/index-CHR9gCYg.js',
      'https://chesster.app/assets/italian.tree-DrD1y-EU.js',
      'https://chesster.app/assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2',
    ])
  })
})

describe('staleCaches', () => {
  it('names the runtime caches of earlier versions, and nothing else', () => {
    expect(staleCaches(['chesster-assets-v0', 'chesster-assets-v1', 'workbox-precache-v2-https://chesster.app/', 'other'], 'chesster-assets-v1')).toEqual([
      'chesster-assets-v0',
    ])
  })
})
