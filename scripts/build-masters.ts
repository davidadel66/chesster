import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { AVAILABLE } from '../src/openings'
import type { MasterGame, MastersFile, OpeningTree } from '../src/tree/types'
import { createCachedGet } from './explorer-http'
import { PGN, TOP_GAMES, candidateFromPgn, enoughModelGames, mastersPgnUrl, mastersUrl, pickModelGames, pickOpening, positionsToAsk } from './masters'
import type { Candidate } from './masters'
import { dataPath, selectOpeningsWithTree } from './openings-cli'

// `npm run build-masters -- <id>` (ui-ux 25, ADR 0019; decisions #17, #18): 1–3 model games per opening from the
// Lichess masters database, written to src/data/<id>.masters.json (none picked: no file, and the registry finds the
// files by glob, so nothing else changes). With no id, every AVAILABLE opening with a tree. It asks the masters
// explorer for the top games at the trunk's position, each chapter's, then the main line's (`positionsToAsk`),
// until three classical over-the-board wins over three chapters are picked (`enoughModelGames`), and reads the PGN
// of each game your side didn't lose. Requests go through the data scripts' shared client (`createCachedGet`:
// 3100 ms apart, a 429 waits a minute), cached by URL under scripts/.cache/masters/.

const CACHE_DIR = 'scripts/.cache/masters'

// A named opening must have a tree (`selectOpeningsWithTree` exits otherwise) and be AVAILABLE.
const openings = selectOpeningsWithTree().filter((o) => AVAILABLE.includes(o.id))
if (openings.length === 0) {
  console.error(`${process.argv.slice(2).join(' ')} isn't in AVAILABLE (src/openings.ts) — add its data first`)
  process.exit(1)
}

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const token = process.env.LICHESS_API_KEY
if (!token) {
  console.error('Set LICHESS_API_KEY in .env.local — create a token at https://lichess.org/account/oauth/token (no scopes needed)')
  process.exit(1)
}

const get = createCachedGet({
  token,
  cacheDir: CACHE_DIR,
  service: 'The masters explorer',
  onRateLimit: () => console.log('  rate limited, waiting a minute'),
})

/** One game per line, so a diff shows which games changed. */
const formatFile = (file: MastersFile): string => `{\n  "games": [\n${file.games.map((g) => `    ${JSON.stringify(g)}`).join(',\n')}\n  ]\n}\n`

const describe = (g: MasterGame) => `${g.white} – ${g.black}, ${g.event ?? '?'} ${g.year}, ${g.result}, ${Math.ceil(g.sans.length / 2)} moves`

const none: string[] = []
for (const opening of openings) {
  console.log(`=== ${opening.name} ===`)
  const tree = JSON.parse(readFileSync(dataPath(opening.id, 'tree'), 'utf8')) as OpeningTree
  const pick = pickOpening(tree, opening.learner)
  const candidates = new Map<string, Candidate>()
  for (const play of positionsToAsk(tree)) {
    const { body: top } = await get(mastersUrl(play), TOP_GAMES)
    // A game your side lost is never picked: its PGN isn't read.
    const wanted = top.filter((g) => g.winner === null || g.winner === opening.learner).filter((g) => !candidates.has(g.id))
    console.log(`${play.length} plies: ${top.length} top games, ${wanted.length} new not lost`)
    for (const g of wanted) candidates.set(g.id, candidateFromPgn(g.id, (await get(mastersPgnUrl(g.id), PGN)).body))
    if (enoughModelGames([...candidates.values()], pick)) break
  }
  const games = pickModelGames([...candidates.values()], pick)
  const out = dataPath(opening.id, 'masters')
  if (games.length === 0) {
    none.push(opening.id)
    if (existsSync(out)) rmSync(out)
    console.log('no model game')
    continue
  }
  const classical = new Set([...candidates.values()].filter((c) => c.classical).map((c) => c.id))
  for (const g of games) console.log(`  ${describe(g)}${classical.has(g.id) ? '' : ' (not classical over the board)'}`)
  writeFileSync(out, formatFile({ games }))
}
if (none.length > 0) console.log(`# no model games: ${none.join(', ')}`)
