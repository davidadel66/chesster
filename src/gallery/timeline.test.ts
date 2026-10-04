import { describe, it, expect } from 'vitest';
import { OPENINGS } from '../openings';
import {
  BRANCH_MS,
  DRAW_MS,
  FLATTEN_MS,
  INTRO_MS,
  MOVE_GAP_MS,
  MOVE_MS,
  STAGGER_MS,
  galleryTimeline,
  movesPlayedAt,
  phaseAt,
} from './timeline';
import type { GalleryPhase, GalleryTimeline } from './timeline';

// openings-gallery spec §4.3 + §5. All numbers below are hand-computed from the spec, not from the module:
//   moveStarts[i] = 600 + i*950; flattenAt = last + 950; branch1At = +900; branch2At = +1300; doneAt = +1300.

describe('timeline constants', () => {
  it('have the spec values', () => {
    expect({ INTRO_MS, MOVE_MS, MOVE_GAP_MS, FLATTEN_MS, BRANCH_MS, STAGGER_MS, DRAW_MS }).toEqual({
      INTRO_MS: 600,
      MOVE_MS: 700,
      MOVE_GAP_MS: 250,
      FLATTEN_MS: 900,
      BRANCH_MS: 1300,
      STAGGER_MS: 120,
      DRAW_MS: 600,
    });
  });

  it('the stagger bound holds: the last of 5 staggered draws ends within BRANCH_MS (4*120 + 600 = 1080 ≤ 1300)', () => {
    expect(4 * STAGGER_MS + DRAW_MS).toBe(1080);
    expect(4 * STAGGER_MS + DRAW_MS).toBeLessThanOrEqual(BRANCH_MS);
  });
});

describe('galleryTimeline — exact numbers', () => {
  it('5 plies (Italian): moveStarts, marks, doneAt = 8850', () => {
    expect(galleryTimeline(5)).toEqual({
      moveStarts: [600, 1550, 2500, 3450, 4400],
      flattenAt: 5350,
      branch1At: 6250,
      branch2At: 7550,
      doneAt: 8850,
    });
  });

  it('3 plies (London / QGD): moveStarts, marks, doneAt = 6950', () => {
    expect(galleryTimeline(3)).toEqual({
      moveStarts: [600, 1550, 2500],
      flattenAt: 3450,
      branch1At: 4350,
      branch2At: 5650,
      doneAt: 6950,
    });
  });

  it('7 plies (Scotch): doneAt = 10750', () => {
    expect(galleryTimeline(7)).toEqual({
      moveStarts: [600, 1550, 2500, 3450, 4400, 5350, 6300],
      flattenAt: 7250,
      branch1At: 8150,
      branch2At: 9450,
      doneAt: 10750,
    });
  });

  it('1 ply: a single move start, then the marks', () => {
    expect(galleryTimeline(1)).toEqual({
      moveStarts: [600],
      flattenAt: 1550,
      branch1At: 2450,
      branch2At: 3750,
      doneAt: 5050,
    });
  });

  it.each(OPENINGS.map((o) => [o.id, o.trunk.length] as const))(
    '%s (%i plies): one move start per ply, doneAt = 4100 + 950 * plies',
    (_id, n) => {
      const tl = galleryTimeline(n);
      expect(tl.moveStarts).toHaveLength(n);
      tl.moveStarts.forEach((s, i) => expect(s).toBe(INTRO_MS + i * (MOVE_MS + MOVE_GAP_MS)));
      expect(tl.flattenAt).toBe(tl.moveStarts[n - 1] + MOVE_MS + MOVE_GAP_MS);
      expect(tl.branch1At).toBe(tl.flattenAt + FLATTEN_MS);
      expect(tl.branch2At).toBe(tl.branch1At + BRANCH_MS);
      expect(tl.doneAt).toBe(tl.branch2At + BRANCH_MS);
      expect(tl.doneAt).toBe(4100 + 950 * n);
    },
  );
});

describe('phaseAt — boundaries (an exact boundary goes to the later phase)', () => {
  const cases5: [number, GalleryPhase][] = [
    [-100, 'board3d'],
    [0, 'board3d'],
    [600, 'board3d'],
    [5349, 'board3d'],
    [5349.5, 'board3d'],
    [5350, 'flatten'],
    [6249, 'flatten'],
    [6250, 'branch1'],
    [7549, 'branch1'],
    [7550, 'branch2'],
    [8849, 'branch2'],
    [8849.9, 'branch2'],
    [8850, 'done'],
    [8851, 'done'],
    [1e9, 'done'],
  ];
  it.each(cases5)('5 plies: t = %s → %s', (t, phase) => {
    expect(phaseAt(t, galleryTimeline(5))).toBe(phase);
  });

  const cases3: [number, GalleryPhase][] = [
    [3449, 'board3d'],
    [3450, 'flatten'],
    [4349, 'flatten'],
    [4350, 'branch1'],
    [5649, 'branch1'],
    [5650, 'branch2'],
    [6949, 'branch2'],
    [6950, 'done'],
  ];
  it.each(cases3)('3 plies: t = %s → %s', (t, phase) => {
    expect(phaseAt(t, galleryTimeline(3))).toBe(phase);
  });

  it('reads the marks from the timeline it is given (hand-built timeline)', () => {
    const tl: GalleryTimeline = { moveStarts: [10, 20], flattenAt: 100, branch1At: 200, branch2At: 300, doneAt: 400 };
    expect(phaseAt(99, tl)).toBe('board3d');
    expect(phaseAt(100, tl)).toBe('flatten');
    expect(phaseAt(199, tl)).toBe('flatten');
    expect(phaseAt(200, tl)).toBe('branch1');
    expect(phaseAt(299, tl)).toBe('branch1');
    expect(phaseAt(300, tl)).toBe('branch2');
    expect(phaseAt(399, tl)).toBe('branch2');
    expect(phaseAt(400, tl)).toBe('done');
  });
});

describe('movesPlayedAt — count of moveStarts[i] ≤ t', () => {
  const cases5: [number, number][] = [
    [-1, 0],
    [0, 0],
    [599, 0],
    [599.9, 0],
    [600, 1],
    [1549, 1],
    [1550, 2],
    [2499, 2],
    [2500, 3],
    [3449, 3],
    [3450, 4],
    [4399, 4],
    [4400, 5],
    [5350, 5],
    [8850, 5],
    [1e9, 5],
  ];
  it.each(cases5)('5 plies: t = %s → %i', (t, n) => {
    expect(movesPlayedAt(t, galleryTimeline(5))).toBe(n);
  });

  it('3 plies: 0 before 600, 3 from 2500 on', () => {
    const tl = galleryTimeline(3);
    expect(movesPlayedAt(599, tl)).toBe(0);
    expect(movesPlayedAt(600, tl)).toBe(1);
    expect(movesPlayedAt(2499, tl)).toBe(2);
    expect(movesPlayedAt(2500, tl)).toBe(3);
    expect(movesPlayedAt(tl.doneAt, tl)).toBe(3);
  });

  it.each(OPENINGS.map((o) => [o.id, o.trunk.length] as const))(
    '%s: the whole trunk (%i) has been played by flattenAt',
    (_id, n) => {
      const tl = galleryTimeline(n);
      expect(movesPlayedAt(tl.flattenAt, tl)).toBe(n);
      expect(movesPlayedAt(tl.flattenAt - 1, tl)).toBe(n);
      expect(movesPlayedAt(tl.moveStarts[n - 1] - 1, tl)).toBe(n - 1);
    },
  );

  it('reads moveStarts from the timeline it is given (hand-built timeline)', () => {
    const tl: GalleryTimeline = { moveStarts: [10, 20, 35], flattenAt: 100, branch1At: 200, branch2At: 300, doneAt: 400 };
    expect(movesPlayedAt(9, tl)).toBe(0);
    expect(movesPlayedAt(10, tl)).toBe(1);
    expect(movesPlayedAt(34, tl)).toBe(2);
    expect(movesPlayedAt(35, tl)).toBe(3);
    expect(movesPlayedAt(1000, tl)).toBe(3);
  });
});
