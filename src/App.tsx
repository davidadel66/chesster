import { useMemo, useState } from 'react'
import './App.css'
import { BandSwitcher } from './components/BandSwitcher'
import { ExplorePanel } from './components/ExplorePanel'
import { ModeToggle } from './components/ModeToggle'
import type { Mode } from './components/ModeToggle'
import { PracticePanel } from './components/PracticePanel'
import { TreeCanvas } from './components/TreeCanvas'
import { TREE } from './data/tree'
import { mulberry32, startDrill } from './drill'
import type { DrillState, Rng } from './drill'
import { DEFAULT_BAND } from './openings'
import type { BandId } from './openings'
import { formatLine } from './tree/format'
import type { BandTree } from './tree/types'

function bandOf(bandId: BandId): BandTree {
  const band = TREE.bands.find((b) => b.bandId === bandId)
  if (!band) throw new Error(`Unknown band ${bandId}`)
  return band
}

/** `?seed=<int>` makes practice deterministic (e2e); otherwise Math.random. */
function createRng(): Rng {
  const seed = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
  return Number.isFinite(seed) ? mulberry32(seed) : Math.random
}

export default function App() {
  const [bandId, setBandId] = useState<BandId>(DEFAULT_BAND)
  const [mode, setMode] = useState<Mode>('explore')
  const [selectedNodeId, setSelectedNodeId] = useState('root')
  const [drill, setDrill] = useState<DrillState>(() => startDrill(TREE, bandOf(DEFAULT_BAND)))
  const [rng] = useState<Rng>(createRng) // created once per mount; band/mode changes keep it
  const band = useMemo(() => bandOf(bandId), [bandId])

  const changeBand = (next: BandId) => {
    setBandId(next)
    setSelectedNodeId('root')
    setDrill(startDrill(TREE, bandOf(next)))
  }

  const changeMode = (next: Mode) => {
    setMode(next)
    setDrill(startDrill(TREE, band))
  }

  const activeNodeId = mode === 'explore' ? selectedNodeId : (drill.nodeId ?? 'root')

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-title">
          <h1>Italian Game</h1>
          <span className="app-trunk">{formatLine(TREE.trunkSan)}</span>
        </div>
        <BandSwitcher bands={TREE.bands} active={bandId} onChange={changeBand} />
        <ModeToggle mode={mode} onChange={changeMode} />
      </header>
      <main className="app-body">
        <TreeCanvas
          key={bandId}
          band={band}
          activeNodeId={activeNodeId}
          onSelect={mode === 'explore' ? setSelectedNodeId : undefined}
        />
        <aside className="side-panel">
          {mode === 'explore' ? (
            <ExplorePanel key={`${bandId}:${selectedNodeId}`} tree={TREE} band={band} nodeId={selectedNodeId} />
          ) : (
            <PracticePanel key={bandId} drill={drill} setDrill={setDrill} rng={rng} />
          )}
        </aside>
      </main>
    </div>
  )
}
