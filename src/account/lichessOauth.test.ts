import { describe, expect, it } from 'vitest'
import { webcrypto } from 'node:crypto'
import { authorizeUrl, base64url, challengeOf, parseCallback, verifierFrom } from './lichessOauth'

describe('lichess oauth (pure parts)', () => {
  it('a verifier is 64 unreserved characters from the bytes', () => {
    const v = verifierFrom(new Uint8Array(80).map((_, i) => i))
    expect(v).toHaveLength(64)
    expect(v).toMatch(/^[A-Za-z0-9\-._~]+$/)
    expect(verifierFrom(new Uint8Array(80).map((_, i) => i))).toBe(v)
  })

  it('the S256 challenge matches RFC 7636’s example', async () => {
    const challenge = await challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk', webcrypto.subtle as SubtleCrypto)
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
    expect(base64url(new Uint8Array([251, 255]))).toBe('-_8')
  })

  it('builds the authorize URL and reads the callback', () => {
    const url = new URL(authorizeUrl({ clientId: 'http://app', redirectUri: 'http://app/?connect=lichess', challenge: 'c', state: 's' }))
    expect(url.origin + url.pathname).toBe('https://lichess.org/oauth')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'http://app',
      redirect_uri: 'http://app/?connect=lichess',
      code_challenge_method: 'S256',
      code_challenge: 'c',
      state: 's',
    })
    expect(parseCallback('?connect=lichess&code=abc&state=s')).toEqual({ code: 'abc', state: 's' })
    expect(parseCallback('?code=abc')).toBeNull()
    expect(parseCallback('?connect=lichess&code=abc')).toBeNull()
  })
})
