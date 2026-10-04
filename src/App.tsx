import { useCallback, useMemo, useState } from 'react'
import './App.css'
import { BandMenu } from './components/BandMenu'
import { ExplorePanel } from './components/ExplorePanel'
import { ModeToggle } from './components/ModeToggle'
import type { Mode } from './components/ModeToggle'
import { PracticePanel } from './components/PracticePanel'
import { TreeCanvas } from './components/TreeCanvas'
import type { CanvasFocus } from './components/TreeCanvas'
import { useOpeningData } from './data/registry'
import { mulberry32, startDrill } from './drill'
import type { DrillState, Rng } from './drill'
import { expandAll, expandPath } from './layout'
import { DEFAULT_BAND } from './openings'
import type { BandId } from './openings'
import type { BandTree, OpeningTree } from './tree/types'

function bandOf(tree: OpeningTree, bandId: BandId): BandTree {
  const band = tree.bands.find((b) => b.bandId === bandId)
  if (!band) throw new Error(`Unknown band ${bandId}`)
  return band
}

/** `?seed=<int>` makes practice deterministic (e2e); otherwise Math.random. */
function createRng(): Rng {
  const seed = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
  return Number.isFinite(seed) ? mulberry32(seed) : Math.random
}

const rootAndChildren = (band: BandTree) => ['root', ...band.nodes.root.children]

/** True iff `ancestorId` is a strict ancestor of `nodeId`. */
function isStrictDescendant(band: BandTree, nodeId: string, ancestorId: string): boolean {
  for (let p = band.nodes[nodeId]?.parentId ?? null; p !== null; p = band.nodes[p].parentId) {
    if (p === ancestorId) return true
  }
  return false
}

export default function App() {
  const { config, tree } = useOpeningData()
  const [bandId, setBandId] = useState<BandId>(DEFAULT_BAND)
  const [mode, setMode] = useState<Mode>('explore')
  const [selectedNodeId, setSelectedNodeId] = useState('root')
  const [drill, setDrill] = useState<DrillState>(() => startDrill(tree, bandOf(tree, DEFAULT_BAND)))
  const [rng] = useState<Rng>(createRng) // created once per mount; band/mode changes keep it
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['root']))
  const [focus, setFocus] = useState<CanvasFocus>(() => ({ ids: rootAndChildren(bandOf(tree, DEFAULT_BAND)), seq: 0 }))
  const band = useMemo(() => bandOf(tree, bandId), [tree, bandId])

  const focusOn = (ids: string[], overview = false) => setFocus((f) => ({ ids, seq: f.seq + 1, overview }))

  const activeNodeId = mode === 'explore' ? selectedNodeId : (drill.nodeId ?? 'root')
  // Derived, never written back: the active node (and in Practice the drill's path) is always visible.
  const visibleExpanded = useMemo(() => expandPath(band, expanded, activeNodeId), [band, expanded, activeNodeId])

  const changeBand = (next: BandId) => {
    if (next === bandId) return
    const nextBand = bandOf(tree, next)
    setBandId(next)
    setSelectedNodeId('root')
    setDrill(startDrill(tree, nextBand))
    setExpanded(new Set(['root']))
    focusOn(rootAndChildren(nextBand))
  }

  const changeMode = (next: Mode) => {
    if (next === mode) return
    setMode(next)
    setDrill(startDrill(tree, band))
    focusOn(rootAndChildren(band))
  }

  const select = (id: string) => {
    setSelectedNodeId(id)
    const { children } = band.nodes[id]
    if (children.length > 0) {
      setExpanded((prev) => new Set(prev).add(id))
      focusOn([id, ...children])
    }
  }

  const toggle = (id: string) => {
    if (visibleExpanded.has(id)) {
      setExpanded((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      focusOn([id])
      // Otherwise expandPath would immediately re-reveal the collapsed branch.
      if (isStrictDescendant(band, selectedNodeId, id)) setSelectedNodeId(id)
    } else {
      setExpanded((prev) => new Set(prev).add(id))
      focusOn([id, ...band.nodes[id].children])
    }
  }

  const expandAllNodes = () => {
    setExpanded(expandAll(band))
    focusOn(Object.keys(band.nodes), true)
  }

  const collapseAll = () => {
    setExpanded(new Set(['root']))
    setSelectedNodeId('root')
    focusOn(rootAndChildren(band))
  }

  /** Replaces raw setDrill for PracticePanel: also glides the canvas to each new drill node. */
  const updateDrill = useCallback(
    (next: DrillState) => {
      setDrill(next)
      if (next.nodeId !== null && next.nodeId !== drill.nodeId) {
        const children = expanded.has(next.nodeId) ? band.nodes[next.nodeId].children : []
        setFocus((f) => ({ ids: [next.nodeId as string, ...children], seq: f.seq + 1 }))
      }
    },
    [drill.nodeId, expanded, band],
  )

  return (
    <div className="app">
      <header className="app-header">
        <nav className="header-start">
          <a href="#/" className="brand" data-testid="brand-link">
            Chess <em>Tree</em>
          </a>
          <a href="#/openings" className="nav-link" data-testid="nav-openings">
            Openings
          </a>
        </nav>
        <div className="header-centre">
          <h1>{config.name}</h1>
          <BandMenu bands={tree.bands} active={bandId} onChange={changeBand} />
        </div>
        <div className="header-end">
          <ModeToggle mode={mode} onChange={changeMode} />
        </div>
      </header>
      {/* Explore: tree | study | moves panel, the panel rendering the last two (design-v2 §8.5). */}
      <main className={mode === 'explore' ? 'app-body app-body--explore' : 'app-body app-body--practice'}>
        <aside className="tree-panel">
          <TreeCanvas
            key={bandId}
            band={band}
            activeNodeId={activeNodeId}
            expanded={visibleExpanded}
            focus={focus}
            onSelect={mode === 'explore' ? select : undefined}
            onToggle={toggle}
            onExpandAll={expandAllNodes}
            onCollapseAll={collapseAll}
          />
        </aside>
        {mode === 'explore' ? (
          <ExplorePanel key={`${bandId}:${selectedNodeId}`} tree={tree} band={band} nodeId={selectedNodeId} />
        ) : (
          // Practice keeps its two-column layout until V3 redesigns it.
          <section className="study study--practice">
            <PracticePanel key={bandId} drill={drill} setDrill={updateDrill} rng={rng} />
          </section>
        )}
      </main>
    </div>
  )
}
