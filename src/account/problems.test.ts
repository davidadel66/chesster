import { describe, expect, it } from 'vitest'
import { accountProblem, problemLine } from './problems'

describe('accountProblem', () => {
  it('says accounts are offline when the service gave no answer, in any browser’s words', () => {
    // auth-js: a fetch that never reached the server is an AuthRetryableFetchError with status 0.
    expect(accountProblem('link', { message: 'Failed to fetch', status: 0 })).toBe('Accounts are offline right now')
    // postgrest-js: the fetch's TypeError, as the account reads rethrow it (Chrome, Safari, Firefox).
    expect(accountProblem('load', { message: 'TypeError: Failed to fetch' })).toBe('Accounts are offline right now')
    expect(accountProblem('load', { message: 'TypeError: Load failed' })).toBe('Accounts are offline right now')
    expect(accountProblem('load', { message: 'TypeError: NetworkError when attempting to fetch resource.' })).toBe('Accounts are offline right now')
  })

  it('says accounts are offline when the gateway answers for a service that is down', () => {
    expect(accountProblem('link', { message: 'HTTP 503', status: 503 })).toBe('Accounts are offline right now')
    expect(accountProblem('link', { message: 'Bad Gateway', status: 502 })).toBe('Accounts are offline right now')
    expect(accountProblem('link', { message: 'Gateway Timeout', status: 504 })).toBe('Accounts are offline right now')
  })

  it('asks for a minute on a rate limit, by its status or its words', () => {
    expect(accountProblem('link', { message: 'For security purposes, you can only request this after 42 seconds.', status: 429 })).toBe('Wait a minute, then try again')
    expect(accountProblem('link', { message: 'Email rate limit exceeded' })).toBe('Wait a minute, then try again')
    expect(accountProblem('load', { message: 'For security purposes, you can only request this after 9 seconds.' })).toBe('Wait a minute, then try again')
  })

  it('anything else: the link says it wasn’t sent; a read says nothing more than its title', () => {
    expect(accountProblem('link', { message: 'Signups not allowed for otp', status: 422 })).toBe('Couldn’t send the link. Try again.')
    expect(accountProblem('link', { message: 'Internal Server Error', status: 500 })).toBe('Couldn’t send the link. Try again.')
    expect(accountProblem('load', { message: 'the database is unavailable' })).toBeNull()
    expect(accountProblem('load', { message: 'permission denied for table games', status: 403 })).toBeNull()
  })

  it('Delete account: offline, a minute, or that it wasn’t deleted, never the service’s words (review pages-standards-1)', () => {
    // postgrest-js with no answer: status 0 and the fetch's TypeError in its own words.
    expect(accountProblem('delete', { message: 'TypeError: Failed to fetch', status: 0 })).toBe('Accounts are offline right now')
    expect(accountProblem('delete', { message: 'Service Unavailable', status: 503 })).toBe('Accounts are offline right now')
    expect(accountProblem('delete', { message: 'Too Many Requests', status: 429 })).toBe('Wait a minute, then try again')
    expect(accountProblem('delete', { message: 'permission denied for function delete_account', status: 403 })).toBe('Couldn’t delete the account. Try again.')
    expect(accountProblem('delete', { message: 'Internal Server Error', status: 500 })).toBe('Couldn’t delete the account. Try again.')
  })

  it('no failure, no line', () => {
    expect(accountProblem('link', null)).toBeNull()
    expect(accountProblem('load', null)).toBeNull()
  })
})

describe('problemLine', () => {
  it('is a failed read\'s title, then why when that is short to say', () => {
    expect(problemLine('Didn’t load', 'TypeError: Failed to fetch')).toBe('Didn’t load · Accounts are offline right now')
    expect(problemLine('Your games didn’t reload', 'Too Many Requests: rate limit')).toBe('Your games didn’t reload · Wait a minute, then try again')
    expect(problemLine('Didn’t load', 'permission denied for table connections')).toBe('Didn’t load')
  })
})
