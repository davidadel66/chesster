import { useCallback, useEffect, useMemo, useState } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { MiniBoard } from '../../components/MiniBoard'
import { prefersReducedMotion } from '../../motion'
import { BANDS } from '../../openings'
import type { BandId, OpeningConfig } from '../../openings'
import { formatLine, formatPercent, moveLabel, replayUcis, sanLine } from '../../tree/format'
import type { OpeningBandStats } from '../../tree/stats'
import { statsBandLine } from '../screens'
import { Stage, WebGLUnavailableError } from './Stage'
import { stageTimeline } from './timeline'
import type { StagePhase } from './timeline'

let webgl2: boolean | undefined
/** Whether a WebGL2 context can be created (three r186 needs WebGL2). Probed once; the probe's context is released. */
function hasWebGL2(): boolean {
  if (webgl2 === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2')
    webgl2 = gl !== null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return webgl2
}

interface GalleryStage3DProps {
  config: OpeningConfig
  band: BandId
  stats: OpeningBandStats
}

/**
 * One opening × band on the three.js stage; the gallery remounts it per `${id}:${band}` (§8.8). It plays the
 * band line (the trunk, plus your first move at this level as Black), then the replies, seen from your side
 * (the opening's `learner`). The wrapper mirrors the WebGL animation in `data-phase` / `data-played` (timers
 * from the same `stageTimeline`), and a visually hidden list carries the replies for screen readers and e2e.
 * Without WebGL it shows a 2D fallback, flipped to your side.
 */
export function GalleryStage3D({ config, band, stats }: GalleryStage3DProps) {
  const [reduced] = useState(prefersReducedMotion)
  const [noWebGL] = useState(() => !hasWebGL2())
  const [rendererFailed, setRendererFailed] = useState(false) // WebGL2 exists, but this renderer couldn't get a context
  const fallback = noWebGL || rendererFailed
  const side = config.learner
  const line = useMemo(() => statsBandLine(config.trunk, stats), [config.trunk, stats])
  const branches = stats.branches
  const [phase, setPhase] = useState<StagePhase>(reduced ? 'done' : 'drop')
  const [played, setPlayed] = useState(reduced ? line.length : 0)

  const lineSan = useMemo(() => sanLine(line), [line])
  const lineEnd = useMemo(() => replayUcis(line).at(-1)?.fen, [line])
  const lastMove = useMemo(() => {
    const uci = line.at(-1)
    return uci ? ([uci.slice(0, 2), uci.slice(2, 4)] as const) : undefined
  }, [line])

  // The stage lives as long as its container (a ref callback with cleanup; StrictMode's re-attach included).
  // If the renderer can't get a context after all, this mount switches to the 2D fallback.
  const mountStage = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return
      let stage: Stage
      try {
        stage = new Stage(el)
      } catch (e) {
        if (!(e instanceof WebGLUnavailableError)) throw e
        setRendererFailed(true)
        return
      }
      stage.setReducedMotion(reduced)
      stage.play({ side, trunk: line, branches: branches.map(({ san, share, reply }) => ({ san, share, reply })) })
      return () => stage.dispose()
    },
    [reduced, side, line, branches],
  )

  // data-phase / data-played, on the stage's schedule.
  useEffect(() => {
    if (reduced || fallback) return
    const tl = stageTimeline(line.length, branches.length)
    const marks: [number, () => void][] = [
      ...tl.moveStarts.map((t, i): [number, () => void] => [
        t,
        () => {
          setPhase('trunk')
          setPlayed(i + 1)
        },
      ]),
      [tl.branchesAt, () => setPhase(tl.doneAt === tl.branchesAt ? 'done' : 'branches')],
      [tl.doneAt, () => setPhase('done')],
    ]
    const ids = marks.map(([t, fn]) => window.setTimeout(fn, t))
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [reduced, fallback, line.length, branches.length])

  const bandLabel = BANDS.find((b) => b.id === band)?.label ?? band
  const plyBefore = line.length

  return (
    <section
      className="g-stage"
      data-testid="gallery-stage"
      data-opening-id={config.id}
      data-band={band}
      data-phase={fallback ? 'done' : phase}
      data-played={fallback ? line.length : played}
      data-fallback={fallback ? 'true' : undefined}
      aria-label={`${config.name}: most played replies`}
    >
      {fallback ? (
        <div className="g-fallback">
          <MiniBoard fen={lineEnd ?? DEFAULT_POSITION} size={320} lastMove={lastMove} orientation={side} />
        </div>
      ) : (
        <div className="g-canvas" ref={mountStage} aria-hidden="true" />
      )}
      <div className="g-overlay g-overlay-top">
        <span className="micro-label">Most played replies · {bandLabel}</span>
        <span className="g-overlay-trunk">{formatLine(lineSan)}</span>
      </div>
      <ol className={fallback ? 'g-replies' : 'g-replies visually-hidden'} data-testid="gallery-replies">
        {branches.map((b) => (
          <li key={b.san} data-testid="gallery-reply">
            {moveLabel(plyBefore, b.san)} · {formatPercent(b.share)}
            {b.reply ? ` → ${moveLabel(plyBefore + 1, b.reply)}` : ''}
          </li>
        ))}
      </ol>
      {!fallback && !reduced && <div className="g-overlay g-overlay-hint">Move your cursor to look around</div>}
    </section>
  )
}
