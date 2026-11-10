import type { ReactNode } from 'react'
import { RANGES, openingLabel, openingOnSide } from '../analysis/aggregate'
import type { GamesFilters, RangeId } from '../analysis/aggregate'
import { GAME_SPEEDS } from '../progress/progress'
import type { GameSpeed } from '../progress/progress'

const RANGE_LABEL: Record<RangeId, string> = { '30d': '30 days', '3m': '3 months', '1y': '1 year' }
const SPEED_LABEL: Record<GameSpeed, string> = { blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical' }

interface GamesFilterBarProps {
  filters: GamesFilters
  /** The openings your analysed games are in (any side; the bar keeps those of the chosen side). */
  openings: string[]
  onChange: (next: GamesFilters) => void
  /** "Analysed N of M", or the engine's absence, at the bar's end. */
  children?: ReactNode
}

/** The Games page's filters (game-analysis spec "Filters"): segmented rows and the opening select. */
export function GamesFilterBar({ filters, openings, onChange, children }: GamesFilterBarProps) {
  const set = (patch: Partial<GamesFilters>) => onChange({ ...filters, ...patch })
  const shown = openings.filter((id) => openingOnSide(id, filters.side))
  if (filters.opening !== 'all' && !shown.includes(filters.opening)) shown.push(filters.opening)
  return (
    <div className="games-filterbar" role="group" aria-label="Which games" data-testid="games-filters">
      <Segmented
        name="range"
        label="Time range"
        value={filters.range}
        options={RANGES.map((r) => [r, RANGE_LABEL[r]] as const)}
        onChange={(range) => set({ range })}
      />
      <Segmented
        name="side"
        label="Side"
        value={filters.side}
        options={[
          ['both', 'Both'],
          ['white', 'White'],
          ['black', 'Black'],
        ]}
        // An opening is played from one side: another side clears it.
        onChange={(side) => set({ side, opening: filters.opening === 'all' || openingOnSide(filters.opening, side) ? filters.opening : 'all' })}
      />
      <label className="games-select">
        <span className="visually-hidden">Opening</span>
        <select data-testid="filter-opening" value={filters.opening} onChange={(e) => set({ opening: e.target.value })}>
          <option value="all">All openings</option>
          {shown.map((id) => (
            <option key={id} value={id}>
              {openingLabel(id)}
            </option>
          ))}
        </select>
      </label>
      <Segmented
        name="site"
        label="Site"
        value={filters.site}
        options={[
          ['both', 'Both'],
          ['lichess', 'Lichess'],
          ['chesscom', 'Chess.com'],
        ]}
        onChange={(site) => set({ site })}
      />
      <Segmented
        name="speed"
        label="Time control"
        value={filters.speed}
        options={[['all', 'All'] as const, ...GAME_SPEEDS.map((v) => [v, SPEED_LABEL[v]] as const)]}
        onChange={(speed) => set({ speed })}
      />
      {children}
    </div>
  )
}

function Segmented<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string
  label: string
  value: T
  options: (readonly [T, string])[]
  onChange: (v: T) => void
}) {
  return (
    <div className="games-segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} data-testid={`filter-${name}-${v}`} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}
