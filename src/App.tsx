import { useMemo, useState } from 'react'
import './App.css'
import { BandSwitcher } from './components/BandSwitcher'
import { ExplorePanel } from './components/ExplorePanel'
import { ModeToggle } from './components/ModeToggle'
import type { Mode } from './components/ModeToggle'
import { TreeCanvas } from './components/TreeCanvas'
import { TREE } from './data/tree'
import { DEFAULT_BAND } from './openings'
import type { BandId } from './openings'
import { formatLine } from './tree/format'
import type { BandTree } from './tree/types'

function bandOf(bandId: BandId): BandTree {
  const band = TREE.bands.find((b) => b.bandId === bandId)
  if (!band) throw new Error(`Unknown band ${bandId}`)
  return band
}

export default function App() {
  const [bandId, setBandId] = useState<BandId>(DEFAULT_BAND)
  const [mode, setMode] = useState<Mode>('explore')
  const [selectedNodeId, setSelectedNodeId] = useState('root')
  const band = useMemo(() => bandOf(bandId), [bandId])

  const changeBand = (next: BandId) => {
    setBandId(next)
    setSelectedNodeId('root')
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-title">
          <h1>Italian Game</h1>
          <span className="app-trunk">{formatLine(TREE.trunkSan)}</span>
        </div>
        <BandSwitcher bands={TREE.bands} active={bandId} onChange={changeBand} />
        <ModeToggle mode={mode} onChange={setMode} />
      </header>
      <main className="app-body">
        <TreeCanvas
          key={bandId}
          band={band}
          activeNodeId={selectedNodeId}
          onSelect={mode === 'explore' ? setSelectedNodeId : undefined}
        />
        <aside className="side-panel">
          {mode === 'explore' ? (
            <ExplorePanel key={`${bandId}:${selectedNodeId}`} tree={TREE} band={band} nodeId={selectedNodeId} />
          ) : (
            <p className="practice-placeholder">Practice mode is coming soon.</p>
          )}
        </aside>
      </main>
    </div>
  )
}
