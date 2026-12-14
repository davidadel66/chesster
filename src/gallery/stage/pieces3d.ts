import { BoxGeometry, ConeGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, Shape, Vector2 } from 'three'
import type { BufferGeometry } from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { StagePalette } from './colors'

/** Procedural pieces (inventory §4.4): lathe profiles, x = radius, y = height; 1 unit = 1 square. */
type Profile = [number, number][]
export type PieceType = 'P' | 'R' | 'N' | 'B' | 'Q' | 'K'

const base = (r: number): Profile => [
  [0, 0],
  [r, 0],
  [r, 0.07],
  [r * 0.86, 0.11],
  [r * 0.86, 0.16],
]

function arc(cy: number, rad: number, from = -75): Profile {
  const out: Profile = []
  for (let a = from; a <= 90; a += 15) {
    const t = (a * Math.PI) / 180
    out.push([Math.max(0, rad * Math.cos(t)), cy + rad * Math.sin(t)])
  }
  return out
}

const lathe = (p: Profile) => new LatheGeometry(p.map(([x, y]) => new Vector2(x, y)), 40)

const smoothstep = (a: number, b: number, v: number) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/**
 * Extrudes a side profile (x forward, y up) `depth` wide about z = 0 with a round bevel, then narrows it where
 * `width(x, y)` says (1 = as extruded) and smooths its normals below a crease, so it reads as carved, not cut.
 */
function carve(shape: Shape, depth: number, bevel: number, width: (x: number, y: number) => number): BufferGeometry {
  const g = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 5,
    curveSegments: 18,
  }).translate(0, 0, -depth / 2)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * width(pos.getX(i), pos.getY(i)))
  g.deleteAttribute('normal')
  return toCreasedNormals(g, Math.PI / 4)
}

/**
 * The knight (ui-ux 07, decisions #12: procedural, no model): a horse's head and neck in side profile (muzzle,
 * jaw, throat, the crest of the neck) carved from an extrusion that is broad at the neck and narrows to the
 * muzzle and the poll, a mane standing up along the crest, and two ears; on the same base as the other pieces.
 * It faces +x; `PieceKit.make` turns it towards the opponent.
 */
function knight(): BufferGeometry[] {
  const head = new Shape()
  head.moveTo(-0.2, 0.3)
  head.bezierCurveTo(-0.26, 0.5, -0.24, 0.72, -0.14, 0.9) // the crest of the neck
  head.bezierCurveTo(-0.1, 0.97, -0.04, 1.01, 0.02, 1.0) // the poll, between the ears
  head.bezierCurveTo(0.12, 0.96, 0.3, 0.83, 0.41, 0.72) // the forehead and the bridge of the nose
  head.bezierCurveTo(0.46, 0.67, 0.46, 0.61, 0.41, 0.59) // the nose and the muzzle
  head.lineTo(0.35, 0.59) // the mouth
  head.bezierCurveTo(0.33, 0.57, 0.3, 0.55, 0.25, 0.56) // the chin
  head.bezierCurveTo(0.17, 0.58, 0.08, 0.63, 0.02, 0.66) // the jaw, up to its round corner
  head.bezierCurveTo(-0.04, 0.6, 0.02, 0.5, 0.12, 0.44) // the throat
  head.bezierCurveTo(0.19, 0.4, 0.22, 0.34, 0.21, 0.3) // the chest
  head.lineTo(-0.2, 0.3)
  const headGeo = carve(head, 0.2, 0.07, (x, y) => {
    const muzzle = smoothstep(0.12, 0.42, x) * 0.5
    const cheeks = smoothstep(0.62, 0.72, y) * (1 - smoothstep(0.86, 0.96, y)) * (1 - smoothstep(0.1, 0.3, x)) * 0.12
    const poll = smoothstep(0.88, 1.02, y) * 0.3
    const neck = (1 - smoothstep(0.32, 0.6, y)) * 0.1
    return 1 - muzzle - poll + cheeks + neck
  })

  // The mane: a crest along the back of the neck, from the poll down to the base, in soft locks.
  const mane = new Shape()
  mane.moveTo(-0.07, 0.96)
  mane.quadraticCurveTo(-0.2, 0.95, -0.2, 0.86)
  mane.quadraticCurveTo(-0.27, 0.8, -0.25, 0.72)
  mane.quadraticCurveTo(-0.31, 0.64, -0.29, 0.55)
  mane.quadraticCurveTo(-0.33, 0.46, -0.3, 0.37)
  mane.quadraticCurveTo(-0.3, 0.32, -0.26, 0.31)
  mane.lineTo(-0.17, 0.31)
  mane.bezierCurveTo(-0.21, 0.55, -0.16, 0.78, -0.05, 0.92)
  mane.lineTo(-0.07, 0.96)
  const maneGeo = carve(mane, 0.05, 0.035, (_x, y) => 1 - smoothstep(0.86, 1, y) * 0.4)

  const ear = (z: number) =>
    new ConeGeometry(0.055, 0.17, 12).rotateZ(-0.35).rotateX(z > 0 ? 0.2 : -0.2).translate(0.0, 1.07, z)

  return [lathe([...base(0.36), [0.25, 0.2], [0.22, 0.25], [0.25, 0.29], [0.2, 0.33], [0, 0.34]]), headGeo, maneGeo, ear(0.075), ear(-0.075)]
}

function build(t: PieceType): BufferGeometry[] {
  switch (t) {
    case 'P':
      return [lathe([...base(0.33), [0.18, 0.22], [0.11, 0.44], [0.19, 0.47], [0.19, 0.51], [0.09, 0.53], ...arc(0.65, 0.14)])]
    case 'R':
      return [lathe([...base(0.36), [0.25, 0.22], [0.2, 0.62], [0.28, 0.66], [0.28, 0.88], [0.21, 0.88], [0.21, 0.82], [0, 0.82]])]
    case 'B':
      return [
        lathe([
          ...base(0.35),
          [0.2, 0.22],
          [0.11, 0.64],
          [0.2, 0.68],
          [0.2, 0.71],
          [0.1, 0.73],
          [0.16, 0.8],
          [0.17, 0.88],
          [0.12, 0.98],
          [0.04, 1.04],
          ...arc(1.09, 0.055, -60),
        ]),
      ]
    case 'Q':
      return [
        lathe([
          ...base(0.38),
          [0.23, 0.22],
          [0.12, 0.8],
          [0.24, 0.84],
          [0.24, 0.87],
          [0.14, 0.9],
          [0.23, 1.04],
          [0.2, 1.08],
          [0.08, 1.1],
          ...arc(1.16, 0.07, -60),
        ]),
      ]
    case 'K':
      return [
        lathe([...base(0.39), [0.24, 0.22], [0.13, 0.88], [0.25, 0.92], [0.25, 0.95], [0.15, 0.98], [0.22, 1.14], [0, 1.16]]),
        new BoxGeometry(0.07, 0.26, 0.07).translate(0, 1.28, 0),
        new BoxGeometry(0.2, 0.07, 0.07).translate(0, 1.3, 0),
      ]
    case 'N':
      return knight()
  }
}

/** One stage's pieces: geometries built once per type and two shared materials (the stage's palette's); `dispose` frees them all. */
export class PieceKit {
  private readonly geometries = new Map<PieceType, BufferGeometry[]>()
  private readonly materials: { w: MeshPhysicalMaterial; b: MeshPhysicalMaterial }

  constructor(palette: Pick<StagePalette, 'pieceWhite' | 'pieceBlack'>) {
    this.materials = {
      w: new MeshPhysicalMaterial({ color: palette.pieceWhite, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.4 }),
      b: new MeshPhysicalMaterial({ color: palette.pieceBlack, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    }
  }

  /** A piece from its FEN letter (uppercase = White), standing at the origin. */
  make(letter: string): Group {
    const c = letter === letter.toUpperCase() ? 'w' : 'b'
    const t = letter.toUpperCase() as PieceType
    let geos = this.geometries.get(t)
    if (!geos) {
      geos = build(t)
      this.geometries.set(t, geos)
    }
    const group = new Group()
    geos.forEach((g) => {
      const mesh = new Mesh(g, this.materials[c])
      mesh.castShadow = true
      mesh.receiveShadow = true
      if (t === 'N') mesh.rotation.y = c === 'w' ? Math.PI / 2 : -Math.PI / 2 // knights face the opponent
      group.add(mesh)
    })
    group.userData = { t, c }
    return group
  }

  dispose(): void {
    for (const geos of this.geometries.values()) geos.forEach((g) => g.dispose())
    this.geometries.clear()
    this.materials.w.dispose()
    this.materials.b.dispose()
  }
}
