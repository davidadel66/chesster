import type { Side } from '../../openings'

/**
 * Where things sit on the 3D stage, per side. Pure (no three): the stage turns its board and its branch group
 * by `sideYaw` about the vertical axis and places everything in their own (local) space with these helpers.
 * The camera and the light never move, so as Black you see the same scene from the other side of the board.
 */

export interface Point3 {
  x: number
  y: number
  z: number
}

/** The board's frame: a square this wide (world units; a square is 1). */
export const FRAME_SIZE = 8.7
/** A reply card's plane, in world units. */
export const CARD_SIZE = { width: 2.75, height: 3.58 } as const

/**
 * The camera's still pose (the settled view, and the whole view under reduced motion): it orbits the board at
 * `radius`, `azimuth` radians round from +z (White's side of the board), at `height`, looking at `target`.
 * Idle sway and the pointer only nudge the azimuth and height. The same for both sides.
 */
export const CAMERA = { fov: 34, azimuth: 0.42, radius: 21.5, height: 12.2, target: { x: 0.3, y: 2.3, z: -1.2 } } as const

/** Where the camera is for an azimuth and a height (see `CAMERA`). */
export const cameraPosition = (azimuth: number, height: number): Point3 => ({
  x: Math.sin(azimuth) * CAMERA.radius,
  y: height,
  z: Math.cos(azimuth) * CAMERA.radius,
})

/** A square on the board (local space): 1 unit = 1 square, a1 near-left and rank 8 far, as White sees it. */
export const sqPos = (s: string): { x: number; z: number } => ({ x: s.charCodeAt(0) - 97 - 3.5, z: 3.5 - (Number(s[1]) - 1) })

/** How far the board and the branch group turn about the vertical axis: none for White, half a turn for Black. */
export const sideYaw = (side: Side): number => (side === 'black' ? Math.PI : 0)

/** A local point where the world sees it once its group has turned by `sideYaw(side)` (half a turn negates x and z). */
export function turned(p: Point3, side: Side): Point3 {
  return side === 'black' ? { x: -p.x, y: p.y, z: -p.z } : p
}

/**
 * Card `i` of `n` in world space, the same for both sides: most played (i = 0) at the left as the camera sees
 * it, the middle one furthest back; all of them up above the board's far edge, so none covers it.
 */
export function cardWorldPos(i: number, n: number): Point3 {
  const uu = i - (n - 1) / 2
  return { x: uu * 3.05, y: 4.1 + (1 - Math.abs(uu) / 2) * 0.45, z: -5.4 + Math.abs(uu) * 0.8 }
}

/**
 * The same card in the branch group's local space. The group turns with the board, so the curves still rise
 * from the reply squares; half a turn is its own inverse, so for Black the card is placed at the turned spot
 * and lands back on `cardWorldPos`, behind the board rather than between the board and the camera.
 */
export function cardLocalPos(i: number, n: number, side: Side): Point3 {
  return turned(cardWorldPos(i, n), side)
}

/** Where `square` is drawn on a card's 8×8 board (column, row from the top-left), seen from `orientation`. */
export function cardCell(square: string, orientation: Side): { col: number; row: number } {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1])
  return orientation === 'black' ? { col: 7 - file, row: rank - 1 } : { col: file, row: 8 - rank }
}
