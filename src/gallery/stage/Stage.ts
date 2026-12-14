import {
  BoxGeometry,
  CanvasTexture,
  CubicBezierCurve3,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShadowMaterial,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import type { BufferGeometry, Material, Object3D, Texture } from 'three'
import { Chess } from 'chess.js'
import type { PieceRenderObject } from 'react-chessboard'
import type { Side } from '../../openings'
import { formatPercent, moveLabel, playUci } from '../../tree/format'
import { cardTexture, CARD_FONT, loadPieceImages } from './cards'
import type { CardSpec } from './cards'
import * as C from './colors'
import { CAMERA, CARD_SIZE, FRAME_SIZE, cameraPosition, cardLocalPos, sideYaw, sqPos, stageFov } from './layout'
import { PieceKit } from './pieces3d'
import {
  CARD_DELAY_MS,
  CARD_MS,
  DROP_MS,
  DROP_STAGGER_MS,
  MOVE_MS,
  RING_MS,
  TUBE_DELAY_MS,
  TUBE_MS,
  stageTimeline,
} from './timeline'

/** One reply to the band line's last move, as `openings.stats.json` stores it. */
export interface StageBranch {
  san: string
  share: number
  reply: string | null
}

export interface StageInput {
  side: Side // yours: as Black the board and the branches turn half a turn, so you see them from Black's side
  trunk: string[] // the band line (the trunk, plus your first move as Black): standard UCI from the initial position
  branches: StageBranch[] // most played first (the "hot" one)
}

/** Thrown when the browser can't create a WebGL context; the caller shows its 2D fallback. */
export class WebGLUnavailableError extends Error {}

type Tween = { t0: number; dur: number; fn: (k: number) => void; done?: () => void }

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const easeBack = (k: number) => 1 + 2.5 * Math.pow(k - 1, 3) + 1.5 * Math.pow(k - 1, 2)
const TINY = 0.001 // a zero scale breaks three's matrix inversion

/** square → FEN letter, from chess.js. */
function boardOf(chess: Chess): Record<string, string> {
  const out: Record<string, string> = {}
  for (const row of chess.board()) {
    for (const cell of row) if (cell) out[cell.square] = cell.color === 'w' ? cell.type.toUpperCase() : cell.type
  }
  return out
}

/**
 * The gallery's three.js stage (design-v2 §4.4; a port of the design's `opening-stage.js`, inventory §4).
 * Every tween starts at `playStart + its stageTimeline offset` and tweens run in insertion order each frame,
 * so any frame shows the exact state for the elapsed time, however far the clock jumped (§8.18).
 */
export class Stage {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(CAMERA.fov, 1, 0.1, 200)
  private readonly sun: DirectionalLight
  private readonly board = new Group()
  private readonly highlights: Mesh[]
  private readonly colours = C.readBoardColours() // the board's colours from the tokens (a preset's), once per stage
  private readonly palette = C.stagePalette() // everything else, light or dark by the system's setting, once per stage
  private readonly pieces = new PieceKit(this.palette)
  private readonly owned: { geometries: BufferGeometry[]; materials: Material[]; textures: Texture[] } = {
    geometries: [],
    materials: [],
    textures: [],
  }
  private branchGroup: Group | null = null
  private readonly unturn = new Quaternion() // undoes the branch group's turn, so the cards still face the camera
  private tweens: Tween[] = []
  private playStart = 0
  private raf = 0
  private lastFrame = 0
  private disposed = false
  private reduced = false
  private onScreen = true
  private mouse = { x: 0, y: 0 }
  private smoothed = { x: 0, y: 0 }
  private readonly resizeObserver: ResizeObserver
  private readonly intersectionObserver: IntersectionObserver | null

  private readonly container: HTMLElement
  /** The chosen piece set's pieces (ui-ux 26), drawn on the reply cards' boards; the 3D pieces are the stage's own. */
  private readonly cardPieces: PieceRenderObject

  constructor(container: HTMLElement, cardPieces: PieceRenderObject) {
    this.container = container
    this.cardPieces = cardPieces
    try {
      this.renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false })
    } catch (e) {
      throw new WebGLUnavailableError(String(e))
    }
    const r = this.renderer
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
    container.appendChild(r.domElement)

    this.scene.add(new HemisphereLight(this.palette.hemiSky, this.palette.hemiGround, 1.5))
    const sun = (this.sun = new DirectionalLight(this.palette.sun, 2.2))
    sun.position.set(-5, 16, 9)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 })
    sun.shadow.radius = 3 // PCFShadowMap honours it: a soft edge without PCFSoft (gone in r186)
    sun.shadow.bias = -0.0005
    this.scene.add(sun)

    const ground = this.own(new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ opacity: this.palette.shadowOpacity })))
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.42
    ground.receiveShadow = true
    this.scene.add(ground)
    this.scene.add(this.board)

    const frame = this.own(
      new Mesh(new BoxGeometry(FRAME_SIZE, 0.4, FRAME_SIZE), new MeshStandardMaterial({ color: this.palette.frame, roughness: 0.6 })),
    )
    frame.position.y = -0.2
    frame.castShadow = true
    frame.receiveShadow = true
    this.board.add(frame)

    const squares = document.createElement('canvas')
    squares.width = squares.height = 512
    const sx = squares.getContext('2d')
    for (let i = 0; i < 64 && sx; i++) {
      sx.fillStyle = ((i % 8) + Math.floor(i / 8)) % 2 ? this.colours.dark : this.colours.light
      sx.fillRect((i % 8) * 64, Math.floor(i / 8) * 64, 64, 64)
    }
    const map = new CanvasTexture(squares)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 8
    this.owned.textures.push(map)
    const top = this.own(new Mesh(new PlaneGeometry(8, 8), new MeshStandardMaterial({ map, roughness: 0.7 })))
    top.rotation.x = -Math.PI / 2
    top.position.y = 0.002
    top.receiveShadow = true
    this.board.add(top)

    this.highlights = [0, 1].map(() => {
      const m = this.own(
        new Mesh(
          new PlaneGeometry(1, 1),
          new MeshBasicMaterial({ color: this.colours.lastMove3d.color, transparent: true, opacity: this.colours.lastMove3d.opacity, depthWrite: false }),
        ),
      )
      m.rotation.x = -Math.PI / 2
      m.position.y = 0.006
      m.visible = false
      this.board.add(m)
      return m
    })

    container.addEventListener('pointermove', this.onPointerMove)
    container.addEventListener('pointerleave', this.onPointerLeave)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.intersectionObserver =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            this.onScreen = entry?.isIntersecting ?? true
            this.wake()
          })
    this.intersectionObserver?.observe(container)
    this.resize()
  }

  /** Registers a mesh's geometry and material for `dispose`. */
  private own<T extends Mesh>(mesh: T): T {
    this.owned.geometries.push(mesh.geometry)
    for (const m of ([] as Material[]).concat(mesh.material)) this.owned.materials.push(m)
    return mesh
  }

  private readonly onPointerMove = (e: PointerEvent) => {
    const b = this.container.getBoundingClientRect()
    this.mouse = { x: (e.clientX - b.left) / b.width - 0.5, y: (e.clientY - b.top) / b.height - 0.5 }
  }
  private readonly onPointerLeave = () => {
    this.mouse = { x: 0, y: 0 }
  }
  private readonly onVisibility = () => this.wake()

  private resize(): void {
    if (this.disposed) return
    const w = this.container.clientWidth || 960
    const h = this.container.clientHeight || 800
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.fov = stageFov(w / h) // a narrow canvas widens the view, so the board and the cards still fit across
    this.camera.updateProjectionMatrix()
    if (this.reduced) this.renderOnce()
  }

  /** Reduced motion: the end state, drawn once (and again when cards or the size change); no sway or bob. */
  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced
    if (reduced) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
      this.finishTweens()
      this.renderOnce()
    } else {
      this.wake()
    }
  }

  private tween(offset: number, dur: number, fn: (k: number) => void, done?: () => void): void {
    this.tweens.push({ t0: this.playStart + offset, dur, fn, done })
  }

  /** Runs every tween due by `now`, in insertion order, so later moves of the same piece win. */
  private runTweens(now: number): void {
    const pending: Tween[] = []
    for (const tw of this.tweens) {
      const k = (now - tw.t0) / tw.dur
      if (k < 0) pending.push(tw)
      else if (k >= 1) {
        tw.fn(1)
        tw.done?.()
      } else {
        tw.fn(k)
        pending.push(tw)
      }
    }
    this.tweens = pending
  }

  private finishTweens(): void {
    this.runTweens(Number.POSITIVE_INFINITY)
  }

  private setHighlight(from: string, to: string): void {
    ;[from, to].forEach((s, i) => {
      const p = sqPos(s)
      this.highlights[i].position.set(p.x, 0.006, p.z)
      this.highlights[i].visible = true
    })
  }

  /**
   * Plays the band line from the initial position (the pieces drop in, then each ply slides), then each branch:
   * a ring on its square, a curve that grows up to its card, and the card. Starts at once; the cards join
   * when their fonts and piece images are ready. As Black, the board and the branch group are turned half a
   * turn (the camera and the light stay put); the cards are placed so they still sit behind the board.
   */
  play(input: StageInput): void {
    if (this.disposed) return
    const tl = stageTimeline(input.trunk.length, input.branches.length)
    this.playStart = performance.now()
    const yaw = sideYaw(input.side)
    this.board.rotation.y = yaw

    // Drop-in: all 32 pieces, a8…h1.
    const chess = new Chess()
    const onSquare = new Map<string, Group>()
    let n = 0
    for (const [square, letter] of Object.entries(boardOf(chess)).sort(([a], [b]) => squareOrder(a) - squareOrder(b))) {
      const g = this.pieces.make(letter)
      const p = sqPos(square)
      g.position.set(p.x, 1.4, p.z)
      g.scale.setScalar(TINY)
      this.board.add(g)
      onSquare.set(square, g)
      this.tween(n++ * DROP_STAGGER_MS, DROP_MS, (k) => {
        g.position.y = 1.4 * (1 - ease(k))
        g.scale.setScalar(Math.max(TINY, easeBack(k)))
      })
    }

    // The band line: each ply slides (knights hop higher); a capture shrinks away; castling moves the rook too.
    input.trunk.forEach((uci, i) => {
      const move = playUci(chess, uci)
      const start = tl.moveStarts[i]
      const slide = (from: string, to: string, hop: number) => {
        const g = onSquare.get(from)
        if (!g) return
        onSquare.delete(from)
        const a = sqPos(from)
        const b = sqPos(to)
        this.tween(start, MOVE_MS, (k) => {
          const e = ease(k)
          g.position.x = a.x + (b.x - a.x) * e
          g.position.z = a.z + (b.z - a.z) * e
          g.position.y = Math.sin(Math.PI * k) * hop
        })
        return g
      }
      const capturedOn = move.isEnPassant() ? move.to[0] + move.from[1] : move.captured ? move.to : null
      const captured = capturedOn ? onSquare.get(capturedOn) : undefined
      if (capturedOn) onSquare.delete(capturedOn)
      this.tween(start, 1, () => this.setHighlight(move.from, move.to))
      const mover = slide(move.from, move.to, move.piece === 'n' ? 0.9 : 0.4) // low arcs: a ply is 200ms
      if (mover) onSquare.set(move.to, mover)
      if (move.isKingsideCastle() || move.isQueensideCastle()) {
        const rank = move.from[1]
        const [rf, rt] = move.isKingsideCastle() ? [`h${rank}`, `f${rank}`] : [`a${rank}`, `d${rank}`]
        const rook = slide(rf, rt, 0.6)
        if (rook) onSquare.set(rt, rook)
      }
      if (captured) {
        this.tween(
          start + MOVE_MS * 0.55,
          MOVE_MS * 0.5,
          (k) => captured.scale.setScalar(Math.max(TINY, 1 - k)),
          () => this.board.remove(captured),
        )
      }
    })

    // The branches: ring, curve, then (once drawable) the card.
    const group = (this.branchGroup = new Group())
    group.rotation.y = yaw
    this.unturn.copy(group.quaternion).invert()
    this.scene.add(group)
    const nB = input.branches.length
    const trunkEnd = chess.fen()
    const cards: { spec: CardSpec; at: Vector3; offset: number; phase: number }[] = []
    input.branches.forEach((br, i) => {
      const after = new Chess(trunkEnd)
      const reply = after.move(br.san)
      const hot = i === 0
      const local = cardLocalPos(i, nB, input.side)
      const cardAt = new Vector3(local.x, local.y, local.z)
      const tp = sqPos(reply.to)
      const start = new Vector3(tp.x, 0.12, tp.z)
      const end = cardAt.clone().add(new Vector3(0, -1.82, 0))
      const colour = hot ? this.palette.curveHot : this.palette.curve
      const curve = new CubicBezierCurve3(start, start.clone().add(new Vector3(0, 2.4, 0)), end.clone().add(new Vector3(0, -1.6, 0)), end)
      const tube = this.own(new Mesh(new TubeGeometry(curve, 80, hot ? 0.045 : 0.022, 8, false), new MeshBasicMaterial({ color: colour })))
      const total = tube.geometry.index?.count ?? 0
      tube.geometry.setDrawRange(0, 0)
      group.add(tube)
      const ring = this.own(
        new Mesh(
          new RingGeometry(0.26, 0.36, 40),
          new MeshBasicMaterial({ color: colour, transparent: true, opacity: hot ? 0.9 : 0.6, depthWrite: false }),
        ),
      )
      ring.rotation.x = -Math.PI / 2
      ring.position.set(tp.x, 0.01, tp.z)
      ring.scale.setScalar(TINY)
      group.add(ring)
      const d = tl.branchStarts[i] - tl.branchesAt
      this.tween(tl.branchesAt + d, RING_MS, (k) => ring.scale.setScalar(Math.max(TINY, easeBack(k))))
      this.tween(tl.branchesAt + d + TUBE_DELAY_MS, TUBE_MS, (k) =>
        tube.geometry.setDrawRange(0, Math.floor((total * ease(k)) / 6) * 6),
      )
      const plyBefore = input.trunk.length
      cards.push({
        spec: {
          label: moveLabel(plyBefore, br.san),
          pct: formatPercent(br.share),
          share: br.share,
          reply: br.reply ? moveLabel(plyBefore + 1, br.reply) : null,
          board: boardOf(after),
          lastMove: [reply.from, reply.to],
          hot,
          orientation: input.side,
        },
        at: cardAt,
        offset: tl.branchesAt + d + CARD_DELAY_MS,
        phase: i * 1.3,
      })
    })

    // Async: fonts and piece images. Every continuation checks `disposed` (§8.8).
    const fonts =
      typeof document.fonts === 'undefined'
        ? Promise.resolve()
        : Promise.all([document.fonts.load(`600 36px ${CARD_FONT}`), document.fonts.load(`500 36px ${CARD_FONT}`)]).catch(() => undefined)
    void Promise.all([fonts, loadPieceImages(this.cardPieces)]).then(([, images]) => {
      if (this.disposed || this.branchGroup !== group) return
      for (const c of cards) {
        const map = cardTexture(c.spec, images, this.colours, this.palette.card)
        this.owned.textures.push(map)
        const card = this.own(
          new Mesh(
            new PlaneGeometry(CARD_SIZE.width, CARD_SIZE.height),
            new MeshBasicMaterial({ map, transparent: true, toneMapped: false }),
          ),
        )
        card.position.copy(c.at)
        card.scale.setScalar(TINY)
        card.userData = { card: true, base: c.at.y, phase: c.phase }
        group.add(card)
        this.tween(c.offset, CARD_MS, (k) => card.scale.setScalar(Math.max(TINY, easeBack(k))))
      }
      if (this.reduced) {
        this.finishTweens()
        this.renderOnce()
      }
    })

    if (this.reduced) {
      this.finishTweens()
      this.renderOnce()
    } else {
      this.wake()
    }
  }

  /** Points the camera: idle sway and pointer parallax, or the still pose under reduced motion. */
  private aim(t: number, dt: number): void {
    if (this.reduced) {
      this.smoothed = { x: 0, y: 0 }
    } else {
      const a = 1 - Math.exp(-dt * 3) // time-based smoothing, frame-rate independent
      this.smoothed.x += (this.mouse.x - this.smoothed.x) * a
      this.smoothed.y += (this.mouse.y - this.smoothed.y) * a
    }
    const sway = this.reduced ? 0 : Math.sin(t * 0.14) * 0.16
    const at = cameraPosition(CAMERA.azimuth + sway + this.smoothed.x * 0.35, CAMERA.height - this.smoothed.y * 2.2)
    this.camera.position.set(at.x, at.y, at.z)
    this.camera.lookAt(CAMERA.target.x, CAMERA.target.y, CAMERA.target.z)
    this.branchGroup?.children.forEach((o: Object3D) => {
      if (!o.userData.card) return
      o.quaternion.copy(this.camera.quaternion).premultiply(this.unturn) // face the camera from inside the turned group
      const bob = this.reduced ? 0 : Math.sin(t * 1.1 + (o.userData.phase as number)) * 0.07
      o.position.y = (o.userData.base as number) + bob
    })
  }

  private renderOnce(): void {
    if (this.disposed) return
    this.aim(0, 0)
    this.renderer.render(this.scene, this.camera)
  }

  /** (Re)starts the render loop if it should run: not reduced, on screen, and the tab visible. */
  private wake(): void {
    if (this.disposed || this.reduced || this.raf !== 0) return
    if (!this.onScreen || document.hidden) return
    this.lastFrame = performance.now()
    const tick = () => {
      this.raf = 0
      if (this.disposed || this.reduced || !this.onScreen || document.hidden) return
      this.raf = requestAnimationFrame(tick)
      const now = performance.now()
      const dt = Math.min(0.1, (now - this.lastFrame) / 1000)
      this.lastFrame = now
      this.runTweens(now)
      this.aim(now / 1000, dt)
      this.renderer.render(this.scene, this.camera)
    }
    tick()
  }

  /** Frees everything, in the §8.18 order; safe to call twice (StrictMode). */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.tweens = []
    this.resizeObserver.disconnect()
    this.intersectionObserver?.disconnect()
    this.container.removeEventListener('pointermove', this.onPointerMove)
    this.container.removeEventListener('pointerleave', this.onPointerLeave)
    document.removeEventListener('visibilitychange', this.onVisibility)
    for (const g of this.owned.geometries) g.dispose()
    for (const m of this.owned.materials) m.dispose()
    for (const t of this.owned.textures) t.dispose()
    this.pieces.dispose()
    this.sun.shadow.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}

/** FEN order: a8, b8 … h8, a7 … h1. */
const squareOrder = (s: string) => (8 - Number(s[1])) * 8 + (s.charCodeAt(0) - 97)
