import { BoxGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, Shape, Vector2 } from 'three'
import type { BufferGeometry } from 'three'
import { PIECE_BLACK, PIECE_WHITE } from './colors'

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

const KNIGHT_HEAD: Profile = [
  [-0.17, 0.28],
  [0.19, 0.28],
  [0.13, 0.5],
  [0.27, 0.64],
  [0.31, 0.76],
  [0.24, 0.86],
  [0.08, 0.93],
  [-0.02, 1.02],
  [-0.07, 0.9],
  [-0.18, 0.74],
  [-0.22, 0.52],
]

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
    case 'N': {
      const shape = new Shape()
      KNIGHT_HEAD.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)))
      const head = new ExtrudeGeometry(shape, {
        depth: 0.2,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.035,
        bevelSegments: 3,
      }).translate(0, 0, -0.1)
      return [lathe([...base(0.36), [0.24, 0.22], [0.21, 0.34], [0, 0.36]]), head]
    }
  }
}

/** One stage's pieces: geometries built once per type and two shared materials; `dispose` frees them all. */
export class PieceKit {
  private readonly geometries = new Map<PieceType, BufferGeometry[]>()
  private readonly materials = {
    w: new MeshPhysicalMaterial({ color: PIECE_WHITE, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.4 }),
    b: new MeshPhysicalMaterial({ color: PIECE_BLACK, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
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
    geos.forEach((g, i) => {
      const mesh = new Mesh(g, this.materials[c])
      mesh.castShadow = true
      mesh.receiveShadow = true
      if (t === 'N' && i === 1) mesh.rotation.y = c === 'w' ? Math.PI / 2 : -Math.PI / 2 // knights face the opponent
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
