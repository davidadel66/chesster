import { ENGINE_SOURCE_URL } from '../game/engine'
import { SiteHeader } from './SiteHeader'

/** One thing the app uses: who made it, what it is for here, its licence, and where it lives. */
interface Credit {
  name: string
  by?: string
  use: string
  licence: string
  /** The licence's own text: the engine's Copying.txt the app serves, or the licence in its author's repository. */
  licenceHref?: string
  /** None for what the app makes itself. */
  href?: string
}

/**
 * The credits (ui-ux 3.7), checked against each package's `license` and the sources' own pages: the cburnett set
 * is offered by its author under any of four licences (Wikimedia Commons); the chessnut and celtic sets (ui-ux 26)
 * are lila's copies (`public/piece/<set>`, Apache 2.0 and MIT by lila's COPYING.md), their licences committed
 * beside them in `src/assets/pieces/<set>/`; the Lichess database and the opening
 * names are CC0. The masters database states no licence: its games (ui-ux 25) are used under Lichess's terms, which
 * let its API and game databases serve your own applications. The sounds are made in the app (decisions #7): recorded files that replace them get their authors here.
 */
const GROUPS: { title: string; credits: Credit[] }[] = [
  {
    title: 'Pieces',
    credits: [
      {
        name: 'cburnett',
        by: 'Colin M.L. Burnett',
        use: 'The default pieces and the app’s icon',
        licence: 'BSD, GPL-2.0+, GFDL-1.2+ or CC BY-SA 3.0',
        href: 'https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces',
      },
      {
        name: 'chessnut',
        by: 'Alexis Luengas',
        use: 'Pieces to pick in the settings',
        licence: 'Apache 2.0',
        licenceHref: 'https://github.com/LexLuengas/chessnut-pieces/blob/master/LICENSE.txt',
        href: 'https://github.com/LexLuengas/chessnut-pieces',
      },
      {
        name: 'celtic',
        by: 'Maurizio Monge',
        use: 'Pieces to pick in the settings',
        licence: 'MIT',
        licenceHref: 'https://github.com/maurimo/chess-art/blob/main/LICENSE',
        href: 'https://github.com/maurimo/chess-art',
      },
    ],
  },
  {
    title: 'Fonts',
    credits: [
      { name: 'Inter', by: 'The Inter Project Authors', use: 'Text, via Fontsource', licence: 'SIL OFL 1.1', href: 'https://fontsource.org/fonts/inter' },
      {
        name: 'Instrument Serif',
        by: 'The Instrument Serif Project Authors',
        use: 'Titles, via Fontsource',
        licence: 'SIL OFL 1.1',
        href: 'https://fontsource.org/fonts/instrument-serif',
      },
    ],
  },
  {
    title: 'Engine',
    credits: [
      {
        name: 'Stockfish 19',
        by: 'The Stockfish developers, Nathan Rugg',
        use: 'Bot games, analysis and evals',
        licence: 'GPL-3.0',
        licenceHref: '/engine/Copying.txt',
        href: ENGINE_SOURCE_URL,
      },
    ],
  },
  {
    title: 'Sounds',
    credits: [{ name: 'Board sounds', use: 'Made in the app with Web Audio', licence: 'No recordings' }],
  },
  {
    title: 'Opening data',
    credits: [
      { name: 'Lichess opening explorer', by: 'Lichess', use: 'The trees and their numbers', licence: 'CC0', href: 'https://database.lichess.org/' },
      { name: 'Opening names', by: 'Lichess', use: 'Opening and line names', licence: 'CC0', href: 'https://github.com/lichess-org/chess-openings' },
      {
        name: 'Lichess masters database',
        by: 'Lichess',
        use: 'Practice’s master games',
        licence: 'Lichess terms of service',
        licenceHref: 'https://lichess.org/terms-of-service',
        href: 'https://lichess.org/api#tag/Opening-Explorer',
      },
    ],
  },
  {
    title: 'Libraries',
    credits: [
      { name: 'React', by: 'Meta Platforms, Inc.', use: 'The interface', licence: 'MIT', href: 'https://react.dev' },
      { name: 'chess.js', by: 'Jeff Hlywa', use: 'The rules', licence: 'BSD-2-Clause', href: 'https://github.com/jhlywa/chess.js' },
      { name: 'react-chessboard', by: 'Ryan Gregory', use: 'The boards', licence: 'MIT', href: 'https://github.com/Clariity/react-chessboard' },
      { name: 'React Flow', by: 'webkid GmbH', use: 'Explore’s tree', licence: 'MIT', href: 'https://reactflow.dev' },
      { name: 'three.js', by: 'three.js authors', use: 'The gallery’s stage', licence: 'MIT', href: 'https://threejs.org' },
      { name: 'Supabase JS', by: 'Supabase', use: 'Accounts and your games', licence: 'MIT', href: 'https://github.com/supabase/supabase-js' },
      { name: 'Workbox', by: 'Google LLC', use: 'Offline Practice', licence: 'MIT', href: 'https://github.com/GoogleChrome/workbox' },
    ],
  },
]

/** `#/credits`: whose pieces, fonts, engine, sounds and data the app uses, one ruled row each, grouped. */
export function CreditsPage() {
  return (
    <div className="simple-page" data-testid="credits-page">
      <SiteHeader current={null} />
      <main className="simple-page-body credits-body">
        <h1>Credits</h1>
        {GROUPS.map(({ title, credits }) => (
          <section key={title} className="credits-group" data-testid="credits-group" aria-labelledby={`credits-${slug(title)}`}>
            <h2 id={`credits-${slug(title)}`} className="credits-group-title type-eyebrow">
              {title}
            </h2>
            <ul className="credits-list">
              {credits.map((c) => (
                <li key={c.name} className="credits-row" data-testid="credits-row">
                  <span className="credits-name" data-testid="credits-name">
                    {c.href === undefined ? (
                      c.name
                    ) : (
                      <a href={c.href} target="_blank" rel="noreferrer">
                        {c.name}
                      </a>
                    )}
                  </span>
                  {c.by !== undefined && <span className="credits-by">{c.by}</span>}
                  <span className="credits-use" data-testid="credits-use">
                    {c.use}
                  </span>
                  <span className="credits-licence" data-testid="credits-licence">
                    {c.licenceHref === undefined ? (
                      <Licences text={c.licence} />
                    ) : (
                      <a href={c.licenceHref} target="_blank" rel="noreferrer">
                        <Licences text={c.licence} />
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  )
}

const slug = (title: string) => title.toLowerCase().replace(/\s+/g, '-')

/** A licence line that breaks only between licences ("…, GFDL-1.2+ or CC BY-SA 3.0"), never inside one. */
function Licences({ text }: { text: string }) {
  return text.split(/(, | or )/).map((part, i) =>
    i % 2 === 1 ? (
      part
    ) : (
      <span key={i} className="credits-licence-id">
        {part}
      </span>
    ),
  )
}
