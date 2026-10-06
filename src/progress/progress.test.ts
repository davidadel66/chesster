import { describe, it, expect } from 'vitest';
import {
  dueCount,
  emptyProgress,
  isDue,
  isStarted,
  mastery,
  moveState,
  parseProgress,
  recordReview,
  serializeProgress,
  setLevelIndex,
  stateCounts,
} from './progress';
import type { Progress } from './progress';

// Progress spec "A pure progress module" + ticket 01. Every expected value is hand-derived from the spec's
// rules (gaps 1, 3, 7, 21 days, then ×3; Known at 3 clean reviews in a row; days are local calendar dates).

/** Local time on day `n` (day 0 = 5 Oct 2026), at `hour` local time: the tests don't depend on the time zone. */
const day = (n: number, hour = 12, minute = 0): number => new Date(2026, 9, 5 + n, hour, minute).getTime();

const E4 = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|e2e4';

describe('a move you have never reviewed', () => {
  it('is New and not due', () => {
    const p = emptyProgress();
    expect(moveState(p, E4)).toBe('new');
    expect(isDue(p, E4, day(0))).toBe(false);
  });
});

describe('a clean review', () => {
  it('of a New move makes it Learning, due the next day', () => {
    const p = recordReview(emptyProgress(), E4, true, day(0));
    expect(moveState(p, E4)).toBe('learning');
    expect(isDue(p, E4, day(0, 23, 59))).toBe(false);
    expect(isDue(p, E4, day(1, 0, 0))).toBe(true);
  });

  it('three clean reviews on days 0, 1 and 4 make it Known, due on day 11', () => {
    let p = emptyProgress();
    for (const d of [0, 1, 4]) p = recordReview(p, E4, true, day(d));
    expect(moveState(p, E4)).toBe('known');
    expect(isDue(p, E4, day(10, 23, 59))).toBe(false);
    expect(isDue(p, E4, day(11, 0, 0))).toBe(true);
  });

  it('after day 0, the gaps run 1, 3, 7, 21, then ×3 (63, 189) days, each counted from the review', () => {
    // Reviewed on each due day: 0 → 1 → 4 → 11 → 32 → 95 → 284.
    const reviews = [0, 1, 4, 11, 32, 95];
    let p = emptyProgress();
    for (const [i, d] of reviews.entries()) {
      p = recordReview(p, E4, true, day(d));
      const next = [1, 4, 11, 32, 95, 284][i];
      expect(isDue(p, E4, day(next - 1)), `not due the day before day ${next}`).toBe(false);
      expect(isDue(p, E4, day(next)), `due on day ${next}`).toBe(true);
    }
    expect(moveState(p, E4)).toBe('known');
  });

  it('counts from the day of the review, not the due date: reviewed late on day 3 (due day 1), it is next due on day 6', () => {
    let p = recordReview(emptyProgress(), E4, true, day(0));
    p = recordReview(p, E4, true, day(3));
    expect(isDue(p, E4, day(5))).toBe(false);
    expect(isDue(p, E4, day(6))).toBe(true);
  });

  it('is two clean reviews short of Known after two: still Learning', () => {
    let p = recordReview(emptyProgress(), E4, true, day(0));
    p = recordReview(p, E4, true, day(1));
    expect(moveState(p, E4)).toBe('learning');
  });

  it('of a move that is not due yet changes nothing in its schedule', () => {
    // Day 0 twice, then day 1: had the second day-0 review counted, day 1 would be the third clean review (Known).
    let p = recordReview(emptyProgress(), E4, true, day(0, 9));
    p = recordReview(p, E4, true, day(0, 18));
    expect(isDue(p, E4, day(1)), 'still due on day 1').toBe(true);
    p = recordReview(p, E4, true, day(1));
    expect(moveState(p, E4)).toBe('learning');
    expect(isDue(p, E4, day(3)), 'the second gap (3 days) counts from day 1').toBe(false);
    expect(isDue(p, E4, day(4))).toBe(true);
  });

  it('of a Known move before it is due leaves it Known with the same due date', () => {
    let p = emptyProgress();
    for (const d of [0, 1, 4]) p = recordReview(p, E4, true, day(d));
    p = recordReview(p, E4, true, day(5));
    expect(moveState(p, E4)).toBe('known');
    expect(isDue(p, E4, day(10))).toBe(false);
    expect(isDue(p, E4, day(11))).toBe(true);
  });

  it('uses the local calendar date: reviewed at 23:59 on day 0, it is due at 00:00 on day 1', () => {
    const p = recordReview(emptyProgress(), E4, true, day(0, 23, 59));
    expect(isDue(p, E4, day(1, 0, 0))).toBe(true);
  });
});

describe('a slip', () => {
  it('on a New move makes it Learning and due now', () => {
    const p = recordReview(emptyProgress(), E4, false, day(0, 9));
    expect(moveState(p, E4)).toBe('learning');
    expect(isDue(p, E4, day(0, 9))).toBe(true);
  });

  it('then a clean review the same day brings it back the next day', () => {
    let p = recordReview(emptyProgress(), E4, false, day(0, 9));
    p = recordReview(p, E4, true, day(0, 9, 5));
    expect(isDue(p, E4, day(0, 23, 59))).toBe(false);
    expect(isDue(p, E4, day(1))).toBe(true);
  });

  it('on a Known move sends it back to Learning, due now, with its clean count reset', () => {
    let p = emptyProgress();
    for (const d of [0, 1, 4]) p = recordReview(p, E4, true, day(d));
    p = recordReview(p, E4, false, day(11));
    expect(moveState(p, E4)).toBe('learning');
    expect(isDue(p, E4, day(11))).toBe(true);
    // Reset to 0: Known again only after three more clean, spaced reviews (gaps 1, 3, 7 from the start).
    p = recordReview(p, E4, true, day(11));
    expect(isDue(p, E4, day(12)), 'the first gap again').toBe(true);
    p = recordReview(p, E4, true, day(12));
    expect(moveState(p, E4)).toBe('learning');
    p = recordReview(p, E4, true, day(15));
    expect(moveState(p, E4)).toBe('known');
    expect(isDue(p, E4, day(21))).toBe(false);
    expect(isDue(p, E4, day(22))).toBe(true);
  });

  it('on a move that is not due yet still counts: Learning, due now', () => {
    let p = recordReview(emptyProgress(), E4, true, day(0));
    p = recordReview(p, E4, false, day(0, 18));
    expect(moveState(p, E4)).toBe('learning');
    expect(isDue(p, E4, day(0, 18))).toBe(true);
  });
});

describe('the record', () => {
  it('is never changed in place: recording a review returns a new record', () => {
    const before = emptyProgress();
    const after = recordReview(before, E4, true, day(0));
    expect(moveState(before, E4)).toBe('new');
    expect(moveState(after, E4)).toBe('learning');
  });

  it('keeps each move apart', () => {
    const NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -|g1f3';
    let p = recordReview(emptyProgress(), E4, true, day(0));
    p = recordReview(p, NF3, false, day(0));
    expect(isDue(p, E4, day(0))).toBe(false);
    expect(isDue(p, NF3, day(0))).toBe(true);
    expect(moveState(p, 'unknown|e2e4')).toBe('new');
  });
});

describe('the membership index (per opening and level)', () => {
  // Five of your moves at one level; X is a stale key (in the record, no longer in the tree).
  const [K1, K2, K3, K4, K5] = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3', 'p4|d2d3', 'p5|e2e3'];
  const X = 'px|h2h3';

  /** K1 Known (due day 11), K2 Learning (due day 1), K3 slipped on day 4 (due day 4), K4 and K5 New; X Known (due day 11). */
  function practised(): Progress {
    let p = setLevelIndex(emptyProgress(), 'italian', '1400-1800', [K1, K2, K3, K4, K5]);
    for (const d of [0, 1, 4]) p = recordReview(p, K1, true, day(d));
    p = recordReview(p, K2, true, day(0));
    p = recordReview(p, K3, false, day(4));
    for (const d of [0, 1, 4]) p = recordReview(p, X, true, day(d)); // X Known, due day 11 like K1
    return p;
  }

  it('a level is started once Practice writes its index entry; other levels and openings are not', () => {
    const p = setLevelIndex(emptyProgress(), 'italian', '1400-1800', [K1]);
    expect(isStarted(emptyProgress(), 'italian', '1400-1800')).toBe(false);
    expect(isStarted(p, 'italian', '1400-1800')).toBe(true);
    expect(isStarted(p, 'italian', 'u1400')).toBe(false);
    expect(isStarted(p, 'scotch', '1400-1800')).toBe(false);
  });

  it('mastery is the Known moves out of the level\'s moves; the stale key never counts', () => {
    expect(mastery(practised(), 'italian', '1400-1800')).toEqual({ known: 1, total: 5 });
  });

  it('the due count is the level\'s moves whose review has come; New moves and the stale key never count', () => {
    const p = practised();
    expect(dueCount(p, 'italian', '1400-1800', day(0)), 'day 0: nothing yet (K3 is slipped on day 4)').toBe(0);
    expect(dueCount(p, 'italian', '1400-1800', day(4)), 'day 4: K2 (since day 1) and K3').toBe(2);
    expect(dueCount(p, 'italian', '1400-1800', day(11)), 'day 11: K1 as well, but not X').toBe(3);
  });

  it("the level's moves by state: 2 New, 2 Learning (K2, K3), 1 Known (K1); the stale key never counts", () => {
    expect(stateCounts(practised(), 'italian', '1400-1800')).toEqual({ new: 2, learning: 2, known: 1 });
  });

  it('a level never practised has no moves: mastery 0 of 0, nothing due', () => {
    const p = practised();
    expect(mastery(p, 'italian', 'u1400')).toEqual({ known: 0, total: 0 });
    expect(stateCounts(p, 'italian', 'u1400')).toEqual({ new: 0, learning: 0, known: 0 });
    expect(dueCount(p, 'italian', 'u1400', day(11))).toBe(0);
  });

  it('practising again refreshes the entry (a rebuilt tree): the new keys count, dropped ones do not', () => {
    const p = setLevelIndex(practised(), 'italian', '1400-1800', [K2, K3, X]);
    expect(mastery(p, 'italian', '1400-1800')).toEqual({ known: 1, total: 3 }); // X now counts, K1 no longer
    expect(dueCount(p, 'italian', '1400-1800', day(4))).toBe(2); // K2, K3
    expect(dueCount(p, 'italian', '1400-1800', day(11))).toBe(3); // and X
  });

  it('the same key counts at every level and opening it belongs to', () => {
    let p = setLevelIndex(practised(), 'italian', 'u1400', [K1, K4]);
    p = setLevelIndex(p, 'scotch', '1800plus', [K1]);
    expect(mastery(p, 'italian', 'u1400')).toEqual({ known: 1, total: 2 });
    expect(mastery(p, 'scotch', '1800plus')).toEqual({ known: 1, total: 1 });
    expect(mastery(p, 'italian', '1400-1800')).toEqual({ known: 1, total: 5 });
  });
});

describe('a stored record', () => {
  const KEY = 'p1|a2a3';

  /** A record with something in it: KEY Known (due day 11), indexed at one level. */
  function filled(): Progress {
    let p = setLevelIndex(emptyProgress(), 'sicilian', 'u1400', [KEY, 'p2|b2b3']);
    for (const d of [0, 1, 4]) p = recordReview(p, KEY, true, day(d));
    return p;
  }

  /** What a fresh start looks like through the queries. */
  function expectFresh(p: Progress): void {
    expect(moveState(p, KEY)).toBe('new');
    expect(isStarted(p, 'sicilian', 'u1400')).toBe(false);
  }

  it('reads back what was written', () => {
    const p = parseProgress(serializeProgress(filled()));
    expect(moveState(p, KEY)).toBe('known');
    expect(isDue(p, KEY, day(10))).toBe(false);
    expect(isDue(p, KEY, day(11))).toBe(true);
    expect(isStarted(p, 'sicilian', 'u1400')).toBe(true);
    expect(mastery(p, 'sicilian', 'u1400')).toEqual({ known: 1, total: 2 });
  });

  it('is versioned: it is stored as JSON with version 1', () => {
    expect(JSON.parse(serializeProgress(emptyProgress()))).toMatchObject({ version: 1 });
  });

  it('nothing stored yet is a fresh start', () => {
    expectFresh(parseProgress(null));
  });

  it.each([
    ['not JSON', '{"version":1,'],
    ['JSON null', 'null'],
    ['a JSON array', '[]'],
    ['a JSON string', '"progress"'],
  ])('a corrupt record (%s) is ignored: a fresh start', (_label, text) => {
    expectFresh(parseProgress(text));
  });

  it.each([2, 0, '1', undefined])('an unknown version (%j) is ignored: a fresh start', (version) => {
    const record = { ...JSON.parse(serializeProgress(filled())), version };
    expectFresh(parseProgress(JSON.stringify(record)));
  });

  // Each damages one part of an otherwise good record.
  const damaged: [string, (r: Record<string, any>) => void][] = [
    ['moves missing', (r) => delete r.moves],
    ['moves not an object', (r) => (r.moves = [])],
    ['an unknown state', (r) => (r.moves[KEY].state = 'mastered')],
    ['a negative clean count', (r) => (r.moves[KEY].clean = -1)],
    ['a fractional clean count', (r) => (r.moves[KEY].clean = 1.5)],
    ['a due date that is not YYYY-MM-DD', (r) => (r.moves[KEY].due = 'tomorrow')],
    ['a last review that is not a number', (r) => (r.moves[KEY].last = '2026-10-05')],
    ['a move that is not an object', (r) => (r.moves[KEY] = 3)],
    ['index missing', (r) => delete r.index],
    ['an index entry that is not an object', (r) => (r.index.sicilian = ['p1|a2a3'])],
    ['an unknown level', (r) => (r.index.sicilian = { u2000: [KEY] })],
    ['index keys that are not strings', (r) => (r.index.sicilian.u1400 = [KEY, 7])],
    ['index keys that are not a list', (r) => (r.index.sicilian.u1400 = KEY)],
  ];
  it.each(damaged)('a damaged record (%s) is ignored: a fresh start', (_label, damage) => {
    const record = JSON.parse(serializeProgress(filled()));
    damage(record);
    expectFresh(parseProgress(JSON.stringify(record)));
  });
});
