// Test fixture for scripts/stockfish.test.ts: a UCI engine whose search can hang, like Stockfish's wasm build
// does now and then on a long run. With FLAKY_ENGINE_MARKER set, the first `go` across all processes hangs (it
// creates the marker file) and every later one answers; with FLAKY_ENGINE_MARKER unset, every `go` hangs.
import { existsSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const marker = process.env.FLAKY_ENGINE_MARKER
for await (const line of createInterface({ input: process.stdin })) {
  if (line === 'uci') console.log('uciok')
  else if (line === 'isready') console.log('readyok')
  else if (line === 'quit') process.exit(0)
  else if (line.startsWith('go')) {
    if (!marker || !existsSync(marker)) {
      if (marker) writeFileSync(marker, '')
      continue // hang: never answer this search
    }
    console.log('info depth 1 score cp 12 pv e2e4')
    console.log('bestmove e2e4')
  }
}
