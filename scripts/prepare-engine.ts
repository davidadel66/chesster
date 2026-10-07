import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/**
 * Copies the browser engine for bot games (gamification spec "Bot games") into `public/engine/` (git-ignored),
 * where Vite serves it as a separate worker file: Stockfish 19 lite, single-threaded (no special headers), with
 * its licence and a pointer to the source. `src/` never imports it; the app loads it as a Web Worker speaking
 * UCI only when a game starts. Runs before `dev` and `build`.
 */
const require = createRequire(import.meta.url)
const pkg = dirname(require.resolve('stockfish/package.json'))
const out = 'public/engine'
mkdirSync(out, { recursive: true })
for (const file of ['bin/stockfish-19-lite-single.js', 'bin/stockfish-19-lite-single.wasm', 'Copying.txt']) {
  const from = join(pkg, file)
  if (!existsSync(from)) throw new Error(`prepare-engine: ${from} is missing (npm install?)`)
  copyFileSync(from, join(out, file.replace('bin/', '')))
}
writeFileSync(
  join(out, 'SOURCE.md'),
  [
    '# Engine source',
    '',
    'Stockfish 19 lite (single-threaded WebAssembly build), GPL-3.0, served here as a separate program for bot games.',
    '',
    '- Build: stockfish.js v19.0.0 by nmrugg — https://github.com/nmrugg/stockfish.js/tree/v19.0.0',
    '- Engine: Stockfish — https://github.com/official-stockfish/Stockfish',
    '- Licence: Copying.txt beside this file.',
    '',
  ].join('\n'),
)
console.log(`prepare-engine: ${out}/ ready`)
