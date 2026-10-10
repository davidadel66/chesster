/**
 * Smoke test of a deployment (profiles spec, ticket 04): the static app, the engine files for bot games,
 * and the API functions answering as they should without credentials. Usage: npm run smoke-account -- https://<app>.vercel.app
 * The signed-in path (Google, a connection, a sync) is checked by hand after this passes.
 */
const base = (process.argv[2] ?? '').replace(/\/$/, '')
if (!base) {
  console.error('usage: npm run smoke-account -- https://<app>.vercel.app')
  process.exit(2)
}

interface Check {
  name: string
  path: string
  init?: RequestInit
  expect: (res: Response, text: string) => string | null // a problem, or null
}

const checks: Check[] = [
  { name: 'the app', path: '/', expect: (r, t) => (r.ok && /<div id="root">/.test(t) ? null : `status ${r.status}`) },
  { name: 'the engine worker', path: '/engine/stockfish-19-lite-single.js', expect: (r) => (r.ok ? null : `status ${r.status}`) },
  { name: 'the engine wasm', path: '/engine/stockfish-19-lite-single.wasm', expect: (r) => (r.ok ? null : `status ${r.status}`) },
  { name: 'the engine licence', path: '/engine/Copying.txt', expect: (r) => (r.ok ? null : `status ${r.status}`) },
  { name: 'sync needs a user', path: '/api/sync', init: { method: 'POST' }, expect: (r) => (r.status === 401 ? null : `status ${r.status}, wanted 401`) },
  { name: 'the cron needs its secret', path: '/api/cron/sync', init: { method: 'POST' }, expect: (r) => (r.status === 401 ? null : `status ${r.status}, wanted 401`) },
  { name: 'connect needs a user', path: '/api/connect/chesscom', init: { method: 'POST', body: '{}' }, expect: (r) => (r.status === 401 ? null : `status ${r.status}, wanted 401`) },
  { name: 'disconnect needs a user', path: '/api/connect/lichess', init: { method: 'DELETE' }, expect: (r) => (r.status === 401 ? null : `status ${r.status}, wanted 401`) },
]

let failed = 0
for (const c of checks) {
  try {
    const res = await fetch(base + c.path, c.init)
    const text = c.path === '/' ? await res.text() : ''
    const problem = c.expect(res, text)
    console.log(`${problem ? '✗' : '✓'} ${c.name}${problem ? `: ${problem}` : ''}`)
    if (problem) failed++
  } catch (e) {
    console.log(`✗ ${c.name}: ${e instanceof Error ? e.message : e}`)
    failed++
  }
}
console.log(failed === 0 ? 'all good' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

export {}
