import { describe, it, expect } from 'vitest';
import { OPENINGS } from '../../openings';
import { phaseAt, stageTimeline } from './timeline';

// design-v2 spec §4.4 + §8.8, from the inventory §4.7 constants of `opening-stage.js`:
//   drop-in: piece n (0..31) starts at n*14 and lasts 380   → dropEnd  = 31*14 + 380 = 814
//   first move after wait(700) from t = 0; each ply = move 600 + wait 160 = 760
//                                                            → moveStarts[i] = 700 + i*760
//   then wait(250)                                           → branchesAt = 700 + trunkLength*760 + 250
//   branch i at d = i*140: ring 260 at d, tube 720 at d+120, card 460 at d+700 (the last thing to finish)
//                                                            → branchStarts[i] = branchesAt + i*140
//                                                            → doneAt = branchesAt + (n-1)*140 + 700 + 460
// Inventory cross-checks: Italian (5 plies) branches start at 4750 and the last card lands 1720 later
// (≈ 6.5s); Scotch (7 plies) ≈ 8s; London / QG (3 plies) ≈ 5s.
// phaseAt: 'drop' while t < moveStarts[0] (700), 'trunk' until branchesAt, 'branches' until doneAt, then
// 'done'; a boundary belongs to the later phase. All numbers are hand-computed, never read from the module.

type TL = ReturnType<typeof stageTimeline>;

describe('stageTimeline: exact numbers', () => {
  it.each([
    // trunk, branches, moveStarts, branchesAt, branchStarts, doneAt
    [3, 3, [700, 1460, 2220], 3230, [3230, 3370, 3510], 4670],
    [3, 4, [700, 1460, 2220], 3230, [3230, 3370, 3510, 3650], 4810],
    [3, 5, [700, 1460, 2220], 3230, [3230, 3370, 3510, 3650, 3790], 4950],
    [5, 3, [700, 1460, 2220, 2980, 3740], 4750, [4750, 4890, 5030], 6190],
    [5, 4, [700, 1460, 2220, 2980, 3740], 4750, [4750, 4890, 5030, 5170], 6330],
    [5, 5, [700, 1460, 2220, 2980, 3740], 4750, [4750, 4890, 5030, 5170, 5310], 6470],
    [7, 3, [700, 1460, 2220, 2980, 3740, 4500, 5260], 6270, [6270, 6410, 6550], 7710],
    [7, 4, [700, 1460, 2220, 2980, 3740, 4500, 5260], 6270, [6270, 6410, 6550, 6690], 7850],
    [7, 5, [700, 1460, 2220, 2980, 3740, 4500, 5260], 6270, [6270, 6410, 6550, 6690, 6830], 7990],
  ] as const)('%i-ply trunk × %i branches', (trunk, n, moveStarts, branchesAt, branchStarts, doneAt) => {
    expect(stageTimeline(trunk, n)).toEqual({ dropEnd: 814, moveStarts, branchesAt, branchStarts, doneAt });
  });

  it('dropEnd is 814 regardless of trunk length or branch count (32 pieces always drop)', () => {
    for (const trunk of [0, 1, 3, 5, 7, 11]) {
      for (const n of [1, 3, 5]) expect(stageTimeline(trunk, n).dropEnd).toBe(814);
    }
  });

  it('a single branch: doneAt = branchesAt + 700 + 460', () => {
    expect(stageTimeline(5, 1)).toEqual({
      dropEnd: 814,
      moveStarts: [700, 1460, 2220, 2980, 3740],
      branchesAt: 4750,
      branchStarts: [4750],
      doneAt: 5910,
    });
  });

  it('a Black band line (5-ply trunk + your first move) plays 6 plies before the branches', () => {
    // black-side spec "3D stage": the stage plays the band line, then the replies; 700 + 6*760 + 250 = 5510.
    expect(stageTimeline(6, 5)).toEqual({
      dropEnd: 814,
      moveStarts: [700, 1460, 2220, 2980, 3740, 4500],
      branchesAt: 5510,
      branchStarts: [5510, 5650, 5790, 5930, 6070],
      doneAt: 7230,
    });
  });

  it('an empty trunk: no moves, branchesAt = 700 + 250 = 950', () => {
    expect(stageTimeline(0, 3)).toEqual({
      dropEnd: 814,
      moveStarts: [],
      branchesAt: 950,
      branchStarts: [950, 1090, 1230],
      doneAt: 2390,
    });
  });

  it('matches the inventory totals for the real trunks with 5 branches (≈ 5s / 6.5s / 8s)', () => {
    const byId = Object.fromEntries(OPENINGS.map((o) => [o.id, o.trunk.length]));
    expect(stageTimeline(byId.italian, 5).branchesAt).toBe(4750);
    expect(stageTimeline(byId.italian, 5).doneAt - stageTimeline(byId.italian, 5).branchesAt).toBe(1720);
    expect(stageTimeline(byId.italian, 5).doneAt).toBe(6470);
    expect(stageTimeline(byId['ruy-lopez'], 5).doneAt).toBe(6470);
    expect(stageTimeline(byId.scotch, 5).doneAt).toBe(7990);
    expect(stageTimeline(byId.london, 5).doneAt).toBe(4950);
    expect(stageTimeline(byId['queens-gambit'], 5).doneAt).toBe(4950);
  });

  it('shape: one move start per ply, one branch start per branch, all increasing', () => {
    for (const trunk of [1, 3, 5, 7, 9]) {
      for (const n of [1, 2, 3, 4, 5]) {
        const tl = stageTimeline(trunk, n);
        expect(tl.moveStarts).toHaveLength(trunk);
        expect(tl.branchStarts).toHaveLength(n);
        tl.moveStarts.forEach((m, i) => expect(m).toBe(700 + i * 760));
        tl.branchStarts.forEach((b, i) => expect(b).toBe(tl.branchesAt + i * 140));
        expect(tl.branchesAt).toBe(tl.moveStarts[trunk - 1] + 760 + 250);
        expect(tl.doneAt).toBe(tl.branchStarts[n - 1] + 1160);
      }
    }
  });

  it('is pure: same inputs → equal, independent results', () => {
    const a = stageTimeline(5, 5);
    const b = stageTimeline(5, 5);
    expect(a).toEqual(b);
    expect(a.moveStarts).not.toBe(b.moveStarts);
  });
});

describe('phaseAt', () => {
  const cases: [trunk: number, n: number, tl: TL, marks: [number, string][]][] = [
    [5, 5, stageTimeline(5, 5), [
      [0, 'drop'], [699, 'drop'], [700, 'trunk'], [814, 'trunk'], [4749, 'trunk'],
      [4750, 'branches'], [6469, 'branches'], [6470, 'done'], [60_000, 'done'],
    ]],
    [3, 3, stageTimeline(3, 3), [
      [0, 'drop'], [699, 'drop'], [700, 'trunk'], [3229, 'trunk'],
      [3230, 'branches'], [4669, 'branches'], [4670, 'done'],
    ]],
    [3, 5, stageTimeline(3, 5), [
      [699, 'drop'], [700, 'trunk'], [3229, 'trunk'], [3230, 'branches'], [4949, 'branches'], [4950, 'done'],
    ]],
    [7, 3, stageTimeline(7, 3), [
      [699, 'drop'], [700, 'trunk'], [6269, 'trunk'], [6270, 'branches'], [7709, 'branches'], [7710, 'done'],
    ]],
    [7, 5, stageTimeline(7, 5), [
      [699, 'drop'], [700, 'trunk'], [5260, 'trunk'], [6269, 'trunk'], [6270, 'branches'],
      [7989, 'branches'], [7990, 'done'],
    ]],
  ];

  it.each(cases)('%i-ply trunk × %i branches: boundaries go to the later phase', (_t, _n, tl, marks) => {
    for (const [t, phase] of marks) expect([t, phaseAt(t, tl)]).toEqual([t, phase]);
  });

  it("'drop' ends at the first move (700), not at dropEnd (814): the first move overlaps the drop-in tail", () => {
    const tl = stageTimeline(5, 3);
    expect(tl.dropEnd).toBeGreaterThan(tl.moveStarts[0]);
    expect(phaseAt(750, tl)).toBe('trunk');
    expect(phaseAt(813, tl)).toBe('trunk');
  });

  it("empty trunk: 'drop' until branchesAt (950), then 'branches', then 'done'", () => {
    const tl = stageTimeline(0, 3);
    expect(phaseAt(0, tl)).toBe('drop');
    expect(phaseAt(700, tl)).toBe('drop');
    expect(phaseAt(949, tl)).toBe('drop');
    expect(phaseAt(950, tl)).toBe('branches');
    expect(phaseAt(2389, tl)).toBe('branches');
    expect(phaseAt(2390, tl)).toBe('done');
  });

  it('uses the timeline it is given (same t, different timelines → different phases)', () => {
    expect(phaseAt(4000, stageTimeline(3, 3))).toBe('branches');
    expect(phaseAt(4000, stageTimeline(5, 3))).toBe('trunk');
    expect(phaseAt(4800, stageTimeline(3, 3))).toBe('done');
    expect(phaseAt(4800, stageTimeline(3, 5))).toBe('branches');
  });

  it('never goes backwards: drop → trunk → branches → done over time', () => {
    const order = ['drop', 'trunk', 'branches', 'done'];
    for (const [trunk, n] of [[3, 3], [5, 5], [7, 4], [0, 5]] as const) {
      const tl = stageTimeline(trunk, n);
      const seen: string[] = [];
      let last = -1;
      for (let t = 0; t <= tl.doneAt + 2000; t += 10) {
        const p = phaseAt(t, tl);
        const idx = order.indexOf(p);
        expect(idx).toBeGreaterThanOrEqual(last);
        last = idx;
        if (seen[seen.length - 1] !== p) seen.push(p);
      }
      expect(seen).toEqual(trunk === 0 ? ['drop', 'branches', 'done'] : order);
    }
  });
});

// ---------------------------------------------------------------------------
// Spec §8.17 edge cases
// ---------------------------------------------------------------------------

describe('§8.17: no branches, empty trunk', () => {
  it('stageTimeline(n, 0): no branch starts and doneAt = branchesAt', () => {
    expect(stageTimeline(5, 0)).toEqual({
      dropEnd: 814,
      moveStarts: [700, 1460, 2220, 2980, 3740],
      branchesAt: 4750,
      branchStarts: [],
      doneAt: 4750,
    });
    for (const trunk of [0, 3, 7]) {
      const tl = stageTimeline(trunk, 0);
      expect(tl.branchStarts).toEqual([]);
      expect(tl.doneAt).toBe(tl.branchesAt);
    }
  });

  it("with 0 branches the phase goes straight from 'trunk' to 'done' at branchesAt", () => {
    const tl = stageTimeline(3, 0);
    expect(phaseAt(699, tl)).toBe('drop');
    expect(phaseAt(700, tl)).toBe('trunk');
    expect(phaseAt(3229, tl)).toBe('trunk');
    expect(phaseAt(3230, tl)).toBe('done');
  });

  it("empty trunk and 0 branches: 'drop' until 950, then 'done'", () => {
    const tl = stageTimeline(0, 0);
    expect(tl).toEqual({ dropEnd: 814, moveStarts: [], branchesAt: 950, branchStarts: [], doneAt: 950 });
    expect(phaseAt(0, tl)).toBe('drop');
    expect(phaseAt(949, tl)).toBe('drop');
    expect(phaseAt(950, tl)).toBe('done');
  });
});
