import { describe, it, expect } from 'vitest';
import { OPENINGS } from '../../openings';
import { phaseAt, stageTimeline } from './timeline';

// ui-ux 07 (plan 7.3): the stage plays about 250ms a ply and the cards fan in within about 1s of the last ply
// (design-v2 §4.4 played 760ms a ply, about 6–8s a screen).
//   drop-in: piece n (0..31) starts at n*8 and lasts 320      → dropEnd  = 31*8 + 320 = 568
//   first move after wait(500) from t = 0; each ply = move 200 + wait 50 = 250
//                                                            → moveStarts[i] = 500 + i*250
//   then wait(80)                                            → branchesAt = 500 + trunkLength*250 + 80
//   branch i at d = i*70: ring 200 at d, tube 320 at d+60, card 300 at d+280 (the last thing to finish)
//                                                            → branchStarts[i] = branchesAt + i*70
//                                                            → doneAt = branchesAt + (n-1)*70 + 280 + 300
// The last ply lands at moveStarts[last] + 200, so the last of five cards lands 50 + 80 + 4*70 + 580 = 990ms
// later. Italian (5 plies) with 5 branches is done at 2690 (was 6470); Scotch (7 plies) 3190; London / QG
// (3 plies) 2190. phaseAt: 'drop' while t < moveStarts[0] (500), 'trunk' until branchesAt, 'branches' until
// doneAt, then 'done'; a boundary belongs to the later phase. All numbers are hand-computed, never read from
// the module.

type TL = ReturnType<typeof stageTimeline>;

describe('stageTimeline: exact numbers', () => {
  it.each([
    // trunk, branches, moveStarts, branchesAt, branchStarts, doneAt
    [3, 3, [500, 750, 1000], 1330, [1330, 1400, 1470], 2050],
    [3, 4, [500, 750, 1000], 1330, [1330, 1400, 1470, 1540], 2120],
    [3, 5, [500, 750, 1000], 1330, [1330, 1400, 1470, 1540, 1610], 2190],
    [5, 3, [500, 750, 1000, 1250, 1500], 1830, [1830, 1900, 1970], 2550],
    [5, 4, [500, 750, 1000, 1250, 1500], 1830, [1830, 1900, 1970, 2040], 2620],
    [5, 5, [500, 750, 1000, 1250, 1500], 1830, [1830, 1900, 1970, 2040, 2110], 2690],
    [7, 3, [500, 750, 1000, 1250, 1500, 1750, 2000], 2330, [2330, 2400, 2470], 3050],
    [7, 4, [500, 750, 1000, 1250, 1500, 1750, 2000], 2330, [2330, 2400, 2470, 2540], 3120],
    [7, 5, [500, 750, 1000, 1250, 1500, 1750, 2000], 2330, [2330, 2400, 2470, 2540, 2610], 3190],
  ] as const)('%i-ply trunk × %i branches', (trunk, n, moveStarts, branchesAt, branchStarts, doneAt) => {
    expect(stageTimeline(trunk, n)).toEqual({ dropEnd: 568, moveStarts, branchesAt, branchStarts, doneAt });
  });

  it('dropEnd is 568 regardless of trunk length or branch count (32 pieces always drop)', () => {
    for (const trunk of [0, 1, 3, 5, 7, 11]) {
      for (const n of [1, 3, 5]) expect(stageTimeline(trunk, n).dropEnd).toBe(568);
    }
  });

  it('a single branch: doneAt = branchesAt + 280 + 300', () => {
    expect(stageTimeline(5, 1)).toEqual({
      dropEnd: 568,
      moveStarts: [500, 750, 1000, 1250, 1500],
      branchesAt: 1830,
      branchStarts: [1830],
      doneAt: 2410,
    });
  });

  it('a Black band line (5-ply trunk + your first move) plays 6 plies before the branches', () => {
    // black-side spec "3D stage": the stage plays the band line, then the replies; 500 + 6*250 + 80 = 2080.
    expect(stageTimeline(6, 5)).toEqual({
      dropEnd: 568,
      moveStarts: [500, 750, 1000, 1250, 1500, 1750],
      branchesAt: 2080,
      branchStarts: [2080, 2150, 2220, 2290, 2360],
      doneAt: 2940,
    });
  });

  it('an empty trunk: no moves, branchesAt = 500 + 80 = 580', () => {
    expect(stageTimeline(0, 3)).toEqual({
      dropEnd: 568,
      moveStarts: [],
      branchesAt: 580,
      branchStarts: [580, 650, 720],
      doneAt: 1300,
    });
  });

  it('the real trunks with 5 branches are done in about 2–3s (Italian 2.69s, Scotch 3.19s, London / QG 2.19s)', () => {
    const byId = Object.fromEntries(OPENINGS.map((o) => [o.id, o.trunk.length]));
    expect(stageTimeline(byId.italian, 5).branchesAt).toBe(1830);
    expect(stageTimeline(byId.italian, 5).doneAt - stageTimeline(byId.italian, 5).branchesAt).toBe(860);
    expect(stageTimeline(byId.italian, 5).doneAt).toBe(2690);
    expect(stageTimeline(byId['ruy-lopez'], 5).doneAt).toBe(2690);
    expect(stageTimeline(byId.scotch, 5).doneAt).toBe(3190);
    expect(stageTimeline(byId.london, 5).doneAt).toBe(2190);
    expect(stageTimeline(byId['queens-gambit'], 5).doneAt).toBe(2190);
  });

  it('a ply is 250ms: each move starts 250ms after the one before', () => {
    for (const trunk of [2, 5, 7]) {
      const { moveStarts } = stageTimeline(trunk, 3);
      for (let i = 1; i < trunk; i++) expect(moveStarts[i] - moveStarts[i - 1]).toBe(250);
    }
  });

  it('the last card lands within 1s of the last ply landing (a ply moves for 200ms), for 1–5 branches', () => {
    for (const trunk of [1, 3, 5, 7]) {
      for (const n of [1, 2, 3, 4, 5]) {
        const tl = stageTimeline(trunk, n);
        const lastPlyLands = tl.moveStarts[trunk - 1] + 200;
        expect(tl.doneAt - lastPlyLands, `${trunk} plies, ${n} branches`).toBeLessThanOrEqual(1000);
      }
    }
    expect(stageTimeline(5, 5).doneAt - (1500 + 200)).toBe(990);
  });

  it('shape: one move start per ply, one branch start per branch, all increasing', () => {
    for (const trunk of [1, 3, 5, 7, 9]) {
      for (const n of [1, 2, 3, 4, 5]) {
        const tl = stageTimeline(trunk, n);
        expect(tl.moveStarts).toHaveLength(trunk);
        expect(tl.branchStarts).toHaveLength(n);
        tl.moveStarts.forEach((m, i) => expect(m).toBe(500 + i * 250));
        tl.branchStarts.forEach((b, i) => expect(b).toBe(tl.branchesAt + i * 70));
        expect(tl.branchesAt).toBe(tl.moveStarts[trunk - 1] + 250 + 80);
        expect(tl.doneAt).toBe(tl.branchStarts[n - 1] + 580);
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
      [0, 'drop'], [499, 'drop'], [500, 'trunk'], [568, 'trunk'], [1829, 'trunk'],
      [1830, 'branches'], [2689, 'branches'], [2690, 'done'], [60_000, 'done'],
    ]],
    [3, 3, stageTimeline(3, 3), [
      [0, 'drop'], [499, 'drop'], [500, 'trunk'], [1329, 'trunk'],
      [1330, 'branches'], [2049, 'branches'], [2050, 'done'],
    ]],
    [3, 5, stageTimeline(3, 5), [
      [499, 'drop'], [500, 'trunk'], [1329, 'trunk'], [1330, 'branches'], [2189, 'branches'], [2190, 'done'],
    ]],
    [7, 3, stageTimeline(7, 3), [
      [499, 'drop'], [500, 'trunk'], [2329, 'trunk'], [2330, 'branches'], [3049, 'branches'], [3050, 'done'],
    ]],
    [7, 5, stageTimeline(7, 5), [
      [499, 'drop'], [500, 'trunk'], [2000, 'trunk'], [2329, 'trunk'], [2330, 'branches'],
      [3189, 'branches'], [3190, 'done'],
    ]],
  ];

  it.each(cases)('%i-ply trunk × %i branches: boundaries go to the later phase', (_t, _n, tl, marks) => {
    for (const [t, phase] of marks) expect([t, phaseAt(t, tl)]).toEqual([t, phase]);
  });

  it("'drop' ends at the first move (500), not at dropEnd (568): the first move overlaps the drop-in tail", () => {
    const tl = stageTimeline(5, 3);
    expect(tl.dropEnd).toBeGreaterThan(tl.moveStarts[0]);
    expect(phaseAt(520, tl)).toBe('trunk');
    expect(phaseAt(567, tl)).toBe('trunk');
  });

  it("empty trunk: 'drop' until branchesAt (580), then 'branches', then 'done'", () => {
    const tl = stageTimeline(0, 3);
    expect(phaseAt(0, tl)).toBe('drop');
    expect(phaseAt(500, tl)).toBe('drop');
    expect(phaseAt(579, tl)).toBe('drop');
    expect(phaseAt(580, tl)).toBe('branches');
    expect(phaseAt(1299, tl)).toBe('branches');
    expect(phaseAt(1300, tl)).toBe('done');
  });

  it('uses the timeline it is given (same t, different timelines → different phases)', () => {
    expect(phaseAt(1500, stageTimeline(3, 3))).toBe('branches');
    expect(phaseAt(1500, stageTimeline(5, 3))).toBe('trunk');
    expect(phaseAt(2100, stageTimeline(3, 3))).toBe('done');
    expect(phaseAt(2100, stageTimeline(3, 5))).toBe('branches');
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
      dropEnd: 568,
      moveStarts: [500, 750, 1000, 1250, 1500],
      branchesAt: 1830,
      branchStarts: [],
      doneAt: 1830,
    });
    for (const trunk of [0, 3, 7]) {
      const tl = stageTimeline(trunk, 0);
      expect(tl.branchStarts).toEqual([]);
      expect(tl.doneAt).toBe(tl.branchesAt);
    }
  });

  it("with 0 branches the phase goes straight from 'trunk' to 'done' at branchesAt", () => {
    const tl = stageTimeline(3, 0);
    expect(phaseAt(499, tl)).toBe('drop');
    expect(phaseAt(500, tl)).toBe('trunk');
    expect(phaseAt(1329, tl)).toBe('trunk');
    expect(phaseAt(1330, tl)).toBe('done');
  });

  it("empty trunk and 0 branches: 'drop' until 580, then 'done'", () => {
    const tl = stageTimeline(0, 0);
    expect(tl).toEqual({ dropEnd: 568, moveStarts: [], branchesAt: 580, branchStarts: [], doneAt: 580 });
    expect(phaseAt(0, tl)).toBe('drop');
    expect(phaseAt(579, tl)).toBe('drop');
    expect(phaseAt(580, tl)).toBe('done');
  });
});
