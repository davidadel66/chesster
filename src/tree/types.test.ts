import { describe, expect, it } from 'vitest';
import { oneTree } from './types';
import type { BandTree } from './types';
import { openingStats } from './stats';
import type { OpeningBandStats, OpeningsStatsFile } from './stats';

// One-tree spec "The tree format": the file keeps `bands` with one entry ('all'), read through one accessor.

const band = (bandId: string): BandTree => ({ bandId, label: bandId, ratings: [], rootId: 'root', nodes: {} });

describe('the opening\'s one tree', () => {
  it("is the file's 'all' entry", () => {
    const all = band('all');
    expect(oneTree({ openingId: 'italian', bands: [all] })).toBe(all);
    expect(oneTree({ openingId: 'italian', bands: [band('1400-1800'), all] })).toBe(all);
  });

  it("throws for a file without it, such as the three-level data (no fallback since ticket 05)", () => {
    expect(() => oneTree({ openingId: 'italian', bands: [band('u1400'), band('1400-1800'), band('1800plus')] })).toThrow(
      /italian/,
    );
  });
});

describe("the opening's stats", () => {
  const s = (reach: number) => ({ reach }) as OpeningBandStats;
  const file = (openings: OpeningsStatsFile['openings']): OpeningsStatsFile => ({ generatedAt: '', openings });

  it("are the opening's 'all' entry, else none (no fallback to the three-level data)", () => {
    expect(openingStats(file({ italian: { all: s(1) } }), 'italian')?.reach).toBe(1);
    expect(openingStats(file({ italian: { u1400: s(2), '1400-1800': s(3) } }), 'italian')).toBeUndefined();
    expect(openingStats(file({ italian: { u1400: s(2) } }), 'italian')).toBeUndefined();
    expect(openingStats(file({}), 'italian')).toBeUndefined();
  });
});
