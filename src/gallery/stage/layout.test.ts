import { describe, it, expect } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import type { Side } from '../../openings';
import {
  CAMERA,
  CARD_SIZE,
  FRAME_SIZE,
  FRAMED_ASPECT,
  cameraPosition,
  cardCell,
  cardLocalPos,
  cardWorldPos,
  sideYaw,
  sqPos,
  stageFov,
  turned,
} from './layout';
import type { Point3 } from './layout';

// black-side spec "3D stage" / ticket 08: as Black the board and the branch group turn half a turn about the
// vertical axis, with the camera and the light where they are; the cards still sit behind the board as seen,
// most played first, left to right; card boards are drawn from your side. "As seen" is checked by projecting
// through the stage's own still camera (CAMERA) with a plain pinhole model, the way three's lookAt aims it.

const SIDES: Side[] = ['white', 'black'];
const BOB = 0.07; // the cards' idle bob, ± (Stage.aim)
const PIECE_TOP = 1.45; // the tallest piece (the king's cross) stays under this
const FRAME_BOTTOM = -0.4; // the frame is 0.4 deep, its top at the board

type V = Point3;
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: V, b: V, k = 1): V => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V, b: V): V => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: V): V => {
  const l = Math.hypot(a.x, a.y, a.z);
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

/** The still camera: forward, right and up axes, and a projection to screen (x right, y up). */
function stillView() {
  const eye = cameraPosition(CAMERA.azimuth, CAMERA.height);
  const forward = unit(sub(CAMERA.target, eye));
  const right = unit(cross(forward, { x: 0, y: 1, z: 0 }));
  const up = cross(right, forward);
  const project = (p: V) => {
    const v = sub(p, eye);
    const depth = dot(v, forward);
    return { x: dot(v, right) / depth, y: dot(v, up) / depth };
  };
  return { right, up, project };
}

type P2 = { x: number; y: number };

/** Whether the convex hulls of two point sets overlap on screen (separating-axis test over every pair's normal). */
function hullsOverlap(a: P2[], b: P2[]): boolean {
  for (const pts of [a, b]) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const axis = { x: pts[i].y - pts[j].y, y: pts[j].x - pts[i].x };
        const pa = a.map((p) => p.x * axis.x + p.y * axis.y);
        const pb = b.map((p) => p.x * axis.x + p.y * axis.y);
        if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
      }
    }
  }
  return true;
}

/** The board on screen: its frame and everything standing on it (the same either way round). */
function boardOnScreen(): P2[] {
  const { project } = stillView();
  const h = FRAME_SIZE / 2;
  const out: P2[] = [];
  for (const x of [-h, h]) for (const z of [-h, h]) for (const y of [FRAME_BOTTOM, PIECE_TOP]) out.push(project({ x, y, z }));
  return out;
}

/** A card on screen at world centre `at`: it faces the camera, so its corners lie along the camera's right and up. */
function cardOnScreen(at: V): P2[] {
  const { right, up, project } = stillView();
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => project(add(add(at, right, (sx * CARD_SIZE.width) / 2), up, (sy * CARD_SIZE.height) / 2))),
  );
}

/** Where card i of n ends up in the world: placed in the branch group's space, then turned with the group. */
const cardSeenAt = (i: number, n: number, side: Side): V => turned(cardLocalPos(i, n, side), side);

describe('sideYaw and turned: Black turns half a turn about the vertical axis', () => {
  it('White does not turn; Black turns by π', () => {
    expect(sideYaw('white')).toBe(0);
    expect(sideYaw('black')).toBe(Math.PI);
  });

  it('turned matches a rotation by sideYaw about y (three: x′ = x cos θ + z sin θ, z′ = −x sin θ + z cos θ)', () => {
    const p = { x: 1.5, y: 2, z: -3.25 };
    for (const side of SIDES) {
      const t = sideYaw(side);
      const q = turned(p, side);
      expect(q.x).toBeCloseTo(p.x * Math.cos(t) + p.z * Math.sin(t), 12);
      expect(q.y).toBe(p.y);
      expect(q.z).toBeCloseTo(-p.x * Math.sin(t) + p.z * Math.cos(t), 12);
    }
  });

  it('White is left exactly as it is; Black turned twice is back where it started', () => {
    const p = { x: 1.5, y: 2, z: -3.25 };
    expect(turned(p, 'white')).toEqual(p);
    expect(turned(turned(p, 'black'), 'black')).toEqual(p);
  });
});

describe('sqPos and the board as seen', () => {
  it('a1 is near-left and h8 far-right in the board\'s own space (1 unit = 1 square)', () => {
    expect(sqPos('a1')).toEqual({ x: -3.5, z: 3.5 });
    expect(sqPos('h8')).toEqual({ x: 3.5, z: -3.5 });
    expect(sqPos('e4')).toEqual({ x: 0.5, z: 0.5 });
  });

  it.each([
    ['white', 'a8', 'h8'],
    ['black', 'h1', 'a1'],
  ] as const)('as %s, the camera sees %s at the top-left (with %s at the top-right)', (side, topLeft, topRight) => {
    const { project } = stillView();
    const seen = ['a1', 'h1', 'a8', 'h8'].map((sq) => {
      const p = sqPos(sq);
      return { sq, ...project(turned({ x: p.x, y: 0, z: p.z }, side)) };
    });
    const top = [...seen].sort((a, b) => b.y - a.y).slice(0, 2); // the far corners are higher on screen
    expect(top.map((c) => c.sq).sort()).toEqual([topLeft, topRight].sort());
    const [left, right] = [...top].sort((a, b) => a.x - b.x);
    expect(left.sq).toBe(topLeft);
    expect(right.sq).toBe(topRight);
  });
});

// ui-ux 07: the reply cards must never overlap on screen. Projected with three's own PerspectiveCamera (it
// runs in node without WebGL), posed as the stage poses it at rest, for the canvas sizes of the common windows:
// the stage is the body's 2fr column under the 64px header, and full width at 56svh on a phone.
const STAGES = [
  { name: '1440×900', width: 959, height: 836 },
  { name: '1366×650', width: 910, height: 586 },
  { name: '1100×800', width: 732, height: 736 },
  { name: '390×844', width: 390, height: 473 },
] as const;
const MIN_GAP_PX = 4;

/** The stage's still camera for a canvas of `width` × `height` (as `Stage.resize` and `Stage.aim` set it). */
function stillCamera(width: number, height: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(stageFov(width / height), width / height, 0.1, 200);
  const at = cameraPosition(CAMERA.azimuth, CAMERA.height);
  camera.position.set(at.x, at.y, at.z);
  camera.lookAt(CAMERA.target.x, CAMERA.target.y, CAMERA.target.z);
  camera.updateMatrixWorld();
  return camera;
}

type Rect = { left: number; right: number; top: number; bottom: number };

/** A card centred at `at` on screen, in px: it faces the camera; the rectangle spans its bob both ways. */
function cardRect(camera: PerspectiveCamera, width: number, height: number, at: Point3): Rect {
  const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const bob of [-BOB, BOB]) {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const p = new Vector3(at.x, at.y + bob, at.z)
          .addScaledVector(right, (sx * CARD_SIZE.width) / 2)
          .addScaledVector(up, (sy * CARD_SIZE.height) / 2)
          .project(camera);
        xs.push(((p.x + 1) / 2) * width);
        ys.push(((1 - p.y) / 2) * height);
      }
    }
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Whether two rectangles come closer than `gap` px (or overlap). */
const tooClose = (a: Rect, b: Rect, gap: number) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

describe('stageFov: the stage keeps its width of view on narrow canvases', () => {
  it('is the camera\'s 34° on the 1440 stage and on anything wider', () => {
    expect(stageFov(959 / 836)).toBeCloseTo(CAMERA.fov, 1);
    expect(stageFov(910 / 586)).toBe(CAMERA.fov);
    expect(stageFov(3)).toBe(CAMERA.fov);
  });

  it('widens on a narrower canvas so the horizontal field stays the one it was framed for', () => {
    const half = (fov: number, aspect: number) => Math.atan(Math.tan((fov * Math.PI) / 360) * aspect);
    const wide = half(CAMERA.fov, FRAMED_ASPECT);
    for (const aspect of [1, 0.83, 0.6]) {
      expect(stageFov(aspect)).toBeGreaterThan(CAMERA.fov);
      expect(half(stageFov(aspect), aspect)).toBeCloseTo(wide, 6);
    }
  });
});

describe('the reply cards on screen: apart and in view', () => {
  for (const stage of STAGES) {
    it.each(SIDES)(`${stage.name}: as %s, no two cards come within ${MIN_GAP_PX}px of each other, for 1–5 cards`, (side) => {
      const camera = stillCamera(stage.width, stage.height);
      for (let n = 2; n <= 5; n++) {
        const rects = Array.from({ length: n }, (_, i) => cardRect(camera, stage.width, stage.height, cardSeenAt(i, n, side)));
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            expect(tooClose(rects[i], rects[j], MIN_GAP_PX), `${n} cards: card ${i} and card ${j}`).toBe(false);
          }
        }
      }
    });

    it(`${stage.name}: every card is inside the canvas, for 1–5 cards`, () => {
      const camera = stillCamera(stage.width, stage.height);
      for (let n = 1; n <= 5; n++) {
        for (let i = 0; i < n; i++) {
          const r = cardRect(camera, stage.width, stage.height, cardWorldPos(i, n));
          const tag = `${n} cards: card ${i} at ${JSON.stringify(r)}`;
          expect(r.left, tag).toBeGreaterThanOrEqual(0);
          expect(r.right, tag).toBeLessThanOrEqual(stage.width);
          expect(r.top, tag).toBeGreaterThanOrEqual(0);
          expect(r.bottom, tag).toBeLessThanOrEqual(stage.height);
        }
      }
    });
  }

  it('one card sits in the middle of the row, highest and furthest back', () => {
    const one = cardWorldPos(0, 1);
    const five = [0, 1, 2, 3, 4].map((i) => cardWorldPos(i, 5));
    expect(one).toEqual(five[2]);
    for (const c of [five[0], five[4]]) {
      expect(c.y).toBeLessThan(one.y);
    }
  });
});

describe('cardLocalPos: per side, the cards land in the same place as seen', () => {
  it('White places each card at its world position', () => {
    for (let n = 1; n <= 5; n++) for (let i = 0; i < n; i++) expect(cardLocalPos(i, n, 'white')).toEqual(cardWorldPos(i, n));
  });

  it('Black places each card half a turn round, so the turned group puts it back at the White position', () => {
    for (let n = 1; n <= 5; n++) {
      for (let i = 0; i < n; i++) {
        const local = cardLocalPos(i, n, 'black');
        const world = cardWorldPos(i, n);
        expect(local.z, `card ${i}/${n}: in the group's space it is on the board's near side`).toBeCloseTo(-world.z, 12);
        expect(cardSeenAt(i, n, 'black')).toEqual(world);
      }
    }
  });

  it.each(SIDES)('as %s, most played first, left to right as the camera sees them', (side) => {
    const { project } = stillView();
    for (let n = 2; n <= 5; n++) {
      const xs = Array.from({ length: n }, (_, i) => project(cardSeenAt(i, n, side)).x);
      for (let i = 1; i < n; i++) expect(xs[i], `${n} cards: card ${i} is right of card ${i - 1}`).toBeGreaterThan(xs[i - 1]);
    }
  });

  it.each(SIDES)('as %s, in the settled view no card covers the board (with its bob either way)', (side) => {
    const board = boardOnScreen();
    for (let n = 1; n <= 5; n++) {
      for (let i = 0; i < n; i++) {
        for (const bob of [-BOB, 0, BOB]) {
          const at = add(cardSeenAt(i, n, side), { x: 0, y: 1, z: 0 }, bob);
          expect(hullsOverlap(cardOnScreen(at), board), `${side}: card ${i} of ${n}, bob ${bob}`).toBe(false);
        }
      }
    }
  });

  it('control: turning White\'s card spots with the board would bring the cards in front of it, over the board', () => {
    const board = boardOnScreen();
    const naive = turned(cardWorldPos(2, 5), 'black'); // the middle card, if the group's space were not turned back
    expect(naive.z).toBeGreaterThan(FRAME_SIZE / 2);
    expect(hullsOverlap(cardOnScreen(naive), board)).toBe(true);
  });
});

describe('cardCell: the card board is drawn from your side', () => {
  it('as White, a8 is the top-left cell and h1 the bottom-right', () => {
    expect(cardCell('a8', 'white')).toEqual({ col: 0, row: 0 });
    expect(cardCell('h1', 'white')).toEqual({ col: 7, row: 7 });
    expect(cardCell('e4', 'white')).toEqual({ col: 4, row: 4 });
  });

  it('as Black, h1 is the top-left cell and a8 the bottom-right', () => {
    expect(cardCell('h1', 'black')).toEqual({ col: 0, row: 0 });
    expect(cardCell('a8', 'black')).toEqual({ col: 7, row: 7 });
    expect(cardCell('e4', 'black')).toEqual({ col: 3, row: 3 });
    expect(cardCell('c5', 'black')).toEqual({ col: 5, row: 4 });
  });

  it('Black is White turned half a turn, square for square, and each side uses all 64 cells once', () => {
    const squares = [...'abcdefgh'].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}`));
    const cellIndex = (sq: string, side: Side) => cardCell(sq, side).row * 8 + cardCell(sq, side).col;
    for (const side of SIDES) expect(new Set(squares.map((sq) => cellIndex(sq, side))).size).toBe(64);
    for (const sq of squares) {
      const w = cardCell(sq, 'white');
      expect(cardCell(sq, 'black')).toEqual({ col: 7 - w.col, row: 7 - w.row });
    }
  });
});
