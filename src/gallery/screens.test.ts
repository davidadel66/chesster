import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { DUTCH, ITALIAN, LONDON, OPENINGS, SCOTCH, SICILIAN } from '../openings';
import type { BandId, OpeningId } from '../openings';
import type { OpeningBandStats, OpeningsStatsFile } from '../tree/stats';
import { ctaText, firstMoveLabel, galleryList, statsBandLine } from './screens';

// black-side spec "Gallery": each side lists its own available openings (with stats); the band line is the
// trunk plus the level's first-move UCI from the stats; a screen whose level has a first move says "At this level you
// play 3…Bc5", and a Black CTA names the side. No shipped opening has a first move any more (ADR 0002), so the
// first-move cases use the White trunks as stand-ins for a trunk you're to move after.

/** The White trunks, read as if you were Black and to move after them (like the Italian as Black was). */
const ITALIAN_TRUNK = ITALIAN.trunk;
const SCOTCH_TRUNK = SCOTCH.trunk;
const LONDON_TRUNK = LONDON.trunk;

/** Only the fields these helpers read; the rest of a band's stats is irrelevant here. */
const levels = (): Record<BandId, OpeningBandStats> =>
  ({ '1000-1200': {}, '1400-1600': {}, '1800plus': {} }) as unknown as Record<BandId, OpeningBandStats>;

/** A stats file listing these openings (in the given order, which the gallery must ignore). */
const statsFor = (...ids: OpeningId[]): OpeningsStatsFile['openings'] =>
  Object.fromEntries(ids.map((id) => [id, levels()]));

const ALL_IDS = OPENINGS.map((o) => o.id);

describe('galleryList', () => {
  it('White lists the White openings only, in OPENINGS order (not stats-file order)', () => {
    const stats = statsFor('london', 'sicilian', 'italian', 'scotch');
    expect(galleryList('white', stats, OPENINGS, ALL_IDS).map((o) => o.id)).toEqual(['italian', 'scotch', 'london']);
  });

  it('Black lists the Black openings only, in OPENINGS order', () => {
    const stats = statsFor('dutch', 'italian', 'french', 'sicilian');
    expect(galleryList('black', stats, OPENINGS, ALL_IDS).map((o) => o.id)).toEqual(['sicilian', 'french', 'dutch']);
  });

  it('skips openings that are not available, even with stats', () => {
    const stats = statsFor(...ALL_IDS);
    expect(galleryList('black', stats, OPENINGS, ['italian', 'french']).map((o) => o.id)).toEqual(['french']);
    expect(galleryList('white', stats, OPENINGS, ['italian', 'french']).map((o) => o.id)).toEqual(['italian']);
  });

  it('skips available openings without stats', () => {
    const stats = statsFor('italian', 'sicilian');
    expect(galleryList('white', stats, OPENINGS, ALL_IDS).map((o) => o.id)).toEqual(['italian']);
    expect(galleryList('black', stats, OPENINGS, ALL_IDS).map((o) => o.id)).toEqual(['sicilian']);
  });

  it('a side with nothing to show is empty, whatever the other side has (the empty state is per side)', () => {
    const stats = statsFor('italian', 'ruy-lopez');
    expect(galleryList('white', stats, OPENINGS, ALL_IDS)).toHaveLength(2);
    expect(galleryList('black', stats, OPENINGS, ALL_IDS)).toEqual([]);
    expect(galleryList('white', {}, OPENINGS, ALL_IDS)).toEqual([]);
  });

  it('returns the configs themselves', () => {
    expect(galleryList('black', statsFor('sicilian'), OPENINGS, ALL_IDS)).toEqual([SICILIAN]);
  });
});

describe('statsBandLine', () => {
  it('White (no rootLearnerUci): the trunk, as a copy', () => {
    const line = statsBandLine(ITALIAN.trunk, {});
    expect(line).toEqual(ITALIAN.trunk);
    expect(line).not.toBe(ITALIAN.trunk);
  });

  it("Black's own opening (no rootLearnerUci): the trunk, as a copy", () => {
    const line = statsBandLine(SICILIAN.trunk, {});
    expect(line).toEqual(['e2e4', 'c7c5']);
    expect(line).not.toBe(SICILIAN.trunk);
  });

  it('a level with a first move: the trunk plus that move', () => {
    expect(statsBandLine(ITALIAN_TRUNK, { rootLearnerUci: 'f8c5' })).toEqual([
      'e2e4',
      'e7e5',
      'g1f3',
      'b8c6',
      'f1c4',
      'f8c5',
    ]);
    expect(statsBandLine(LONDON_TRUNK, { rootLearnerUci: 'g8f6' })).toEqual(['d2d4', 'd7d5', 'c1f4', 'g8f6']);
  });

  it('is a legal line from the start position, one ply longer than the trunk', () => {
    const line = statsBandLine(SCOTCH_TRUNK, { rootLearnerUci: 'f8c5' });
    expect(line).toHaveLength(SCOTCH_TRUNK.length + 1);
    const chess = new Chess();
    for (const uci of line) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    expect(chess.turn(), 'White to move after your first move').toBe('w');
  });

  it('never mutates the trunk', () => {
    const trunk = [...ITALIAN_TRUNK];
    statsBandLine(trunk, { rootLearnerUci: 'g8f6' }).push('d2d4');
    expect(trunk).toEqual(ITALIAN_TRUNK);
  });
});

describe('firstMoveLabel', () => {
  it('numbers your first move after the trunk', () => {
    expect(firstMoveLabel(ITALIAN_TRUNK, { rootLearnerSan: 'Bc5' })).toBe('3…Bc5');
    expect(firstMoveLabel(ITALIAN_TRUNK, { rootLearnerSan: 'Nf6' })).toBe('3…Nf6');
    expect(firstMoveLabel(SCOTCH_TRUNK, { rootLearnerSan: 'Bc5' })).toBe('4…Bc5');
    expect(firstMoveLabel(LONDON_TRUNK, { rootLearnerSan: 'Nf6' })).toBe('2…Nf6');
  });

  it("null when the level has no first move (every White level and every one of Black's own openings)", () => {
    expect(firstMoveLabel(ITALIAN.trunk, {})).toBeNull();
    expect(firstMoveLabel(SCOTCH.trunk, {})).toBeNull();
    expect(firstMoveLabel(SICILIAN.trunk, {})).toBeNull();
    expect(firstMoveLabel(DUTCH.trunk, {})).toBeNull();
  });
});

describe('ctaText', () => {
  it('White is unchanged: "Study the {name} →"', () => {
    expect(ctaText(ITALIAN)).toBe('Study the Italian Game →');
    expect(ctaText(LONDON)).toBe('Study the London System →');
  });

  it('Black names the side: "Study the {name} as Black →"', () => {
    expect(ctaText(SICILIAN)).toBe('Study the Sicilian Defense as Black →');
    expect(ctaText(DUTCH)).toBe('Study the Dutch Defense as Black →');
  });
});
