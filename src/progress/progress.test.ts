import { describe, it, expect } from 'vitest';
import {
  lastPractisedOpening,
  celebrateGoal,
  celebrateMastery,
  dueCount,
  dueTotal,
  emptyProgress,
  foldAccountGame,
  foldGame,
  foldLevel,
  hasPractised,
  isDue,
  isStarted,
  knownPercent,
  mastery,
  moveState,
  parseProgress,
  recordReview,
  serializeProgress,
  setGoal,
  setLevelIndex,
  stateCounts,
  streak,
  todayTally,
} from './progress';
import type { GameSummary, Progress } from './progress';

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
    ['index keys that are not strings', (r) => (r.index.sicilian.u1400 = [KEY, 7])],
    ['index keys that are not a list', (r) => (r.index.sicilian.u1400 = KEY)],
  ];
  it.each(damaged)('a damaged record (%s) is ignored: a fresh start', (_label, damage) => {
    const record = JSON.parse(serializeProgress(filled()));
    damage(record);
    expectFresh(parseProgress(JSON.stringify(record)));
  });
});

// Ticket 03: per-day tallies by local date, the daily goal, the streak and the goal toast's celebration flag.

/** `n` reviews of one move at `time` (the tally counts reviews, whichever moves they are). */
const reviews = (p: Progress, n: number, time: number, clean = true): Progress => {
  for (let i = 0; i < n; i++) p = recordReview(p, E4, clean, time);
  return p;
};

describe('today\'s tally (CONTEXT.md "Daily goal")', () => {
  it('every review, clean or a slip, counts toward it, against the default goal of 20', () => {
    let p = emptyProgress();
    expect(todayTally(p, day(0))).toEqual({ reviews: 0, goal: 20, met: false });
    p = recordReview(p, E4, true, day(0, 9));
    p = recordReview(p, E4, false, day(0, 10)); // a slip
    p = recordReview(p, E4, true, day(0, 11)); // an early review: no schedule change, still a review
    expect(todayTally(p, day(0, 12))).toEqual({ reviews: 3, goal: 20, met: false });
  });

  it('meets the goal when it reaches it: 19 of 20 is not met, 20 is', () => {
    let p = reviews(emptyProgress(), 19, day(0));
    expect(todayTally(p, day(0)).met).toBe(false);
    p = reviews(p, 1, day(0), false); // a slip counts too
    expect(todayTally(p, day(0))).toEqual({ reviews: 20, goal: 20, met: true });
    p = reviews(p, 1, day(0));
    expect(todayTally(p, day(0))).toEqual({ reviews: 21, goal: 20, met: true });
  });

  it('belongs to the local calendar date: a review at 23:59 counts on day 0, one at 00:00 on day 1', () => {
    let p = reviews(emptyProgress(), 5, day(0, 23, 59));
    p = reviews(p, 2, day(1, 0, 0));
    expect(todayTally(p, day(0, 23, 59)).reviews).toBe(5);
    expect(todayTally(p, day(1, 0, 0)).reviews).toBe(2);
    expect(todayTally(p, day(2, 0, 0)).reviews, 'a new day starts at 0').toBe(0);
  });
});

describe('the streak (CONTEXT.md "Streak")', () => {
  /** The goal (20) met on each of `days`, at noon. */
  const metOn = (days: number[], p = emptyProgress()): Progress =>
    days.reduce((acc, d) => reviews(acc, 20, day(d)), p);

  it('is 0 before you have ever met your goal', () => {
    expect(streak(emptyProgress(), day(0))).toBe(0);
    expect(streak(reviews(emptyProgress(), 19, day(0)), day(0))).toBe(0);
  });

  it('counts the days in a row you met your goal, ending today once today is met', () => {
    const p = metOn([0, 1, 2]);
    expect(streak(p, day(2))).toBe(3);
  });

  it('stays alive until midnight: the next day, before you practise, it still ends yesterday', () => {
    const p = metOn([0, 1, 2]);
    expect(streak(p, day(3, 0, 0)), 'day 3 at 00:00').toBe(3);
    expect(streak(p, day(3, 23, 59)), 'day 3 at 23:59').toBe(3);
    expect(streak(reviews(p, 19, day(3)), day(3)), 'day 3 practised, goal not met yet').toBe(3);
    expect(streak(metOn([3], p), day(3)), 'day 3 met').toBe(4);
  });

  it('resets when a whole day is skipped', () => {
    const p = metOn([0, 1, 2]);
    expect(streak(p, day(4, 0, 0))).toBe(0);
    expect(streak(metOn([4], p), day(4)), 'a new streak starts on day 4').toBe(1);
  });

  it('breaks on a day you practised without meeting the goal', () => {
    let p = metOn([0, 1]);
    p = reviews(p, 19, day(2));
    expect(streak(p, day(3)), 'day 3: day 2 was not met').toBe(0);
    p = metOn([3], p);
    expect(streak(p, day(3))).toBe(1);
  });

  it('follows the local calendar: met at 23:59 on day 0 and at 00:00 on day 1 is a 2-day streak', () => {
    const p = reviews(reviews(emptyProgress(), 20, day(0, 23, 59)), 20, day(1, 0, 0));
    expect(streak(p, day(1, 0, 0))).toBe(2);
  });
});

describe('changing the daily goal', () => {
  it('to 10, 30 or 50 sets the target for today', () => {
    for (const goal of [10, 30, 50] as const) {
      const p = setGoal(reviews(emptyProgress(), 12, day(0)), goal, day(0));
      expect(todayTally(p, day(0)), `goal ${goal}`).toEqual({ reviews: 12, goal, met: 12 >= goal });
    }
  });

  it('also sets the goal for the days ahead, before any review', () => {
    const p = setGoal(emptyProgress(), 10, day(0));
    expect(todayTally(p, day(0))).toEqual({ reviews: 0, goal: 10, met: false });
    expect(todayTally(p, day(5)).goal).toBe(10);
    expect(todayTally(reviews(p, 10, day(5)), day(5)).met).toBe(true);
  });

  it('re-judges today only: lowering it can meet today, raising it can unmeet today', () => {
    let p = reviews(emptyProgress(), 15, day(0));
    expect(streak(p, day(0))).toBe(0);
    p = setGoal(p, 10, day(0));
    expect(todayTally(p, day(0)).met).toBe(true);
    expect(streak(p, day(0))).toBe(1);
    p = setGoal(p, 30, day(0));
    expect(todayTally(p, day(0)).met).toBe(false);
    expect(streak(p, day(0))).toBe(0);
  });

  it('mid-streak, each day is judged by its own goal', () => {
    let p = reviews(emptyProgress(), 20, day(0)); // 20 of 20: met
    p = setGoal(p, 10, day(1));
    p = reviews(p, 10, day(1)); // 10 of 10: met
    p = setGoal(p, 50, day(2));
    p = reviews(p, 30, day(2)); // 30 of 50: not met yet
    expect(todayTally(p, day(2))).toEqual({ reviews: 30, goal: 50, met: false });
    expect(streak(p, day(2)), 'days 0 and 1, each met by its own goal').toBe(2);
    p = reviews(p, 20, day(2));
    expect(streak(p, day(2))).toBe(3);
    // Raising the goal later never re-judges a past day: day 1's 10 reviews still met its goal of 10.
    expect(streak(setGoal(p, 50, day(3)), day(3))).toBe(3);
  });
});

describe('the goal celebration (the toast shows once a day)', () => {
  it('is due only once today\'s goal is met', () => {
    const p = reviews(emptyProgress(), 19, day(0));
    expect(celebrateGoal(p, day(0))).toBeNull();
    expect(celebrateGoal(reviews(p, 1, day(0)), day(0))).not.toBeNull();
  });

  it('once celebrated, not again that day, however many more reviews', () => {
    let p = celebrateGoal(reviews(emptyProgress(), 20, day(0, 9)), day(0, 9)) as Progress;
    p = reviews(p, 5, day(0, 18));
    expect(celebrateGoal(p, day(0, 18))).toBeNull();
    // Unmet by raising the goal, then met again the same day: still celebrated already.
    p = reviews(setGoal(p, 30, day(0, 19)), 5, day(0, 20));
    expect(todayTally(p, day(0, 20)).met).toBe(true);
    expect(celebrateGoal(p, day(0, 20))).toBeNull();
  });

  it('comes back the next day, once that day is met', () => {
    let p = celebrateGoal(reviews(emptyProgress(), 20, day(0)), day(0)) as Progress;
    expect(celebrateGoal(p, day(1)), 'day 1, nothing done yet').toBeNull();
    p = reviews(p, 20, day(1));
    p = celebrateGoal(p, day(1)) as Progress;
    expect(p).not.toBeNull();
    expect(celebrateGoal(p, day(1))).toBeNull();
  });

  it('changes nothing else in the record', () => {
    const p = reviews(emptyProgress(), 20, day(0));
    const celebrated = celebrateGoal(p, day(0)) as Progress;
    expect(todayTally(celebrated, day(0))).toEqual(todayTally(p, day(0)));
    expect(streak(celebrated, day(0))).toBe(1);
    expect(moveState(celebrated, E4)).toBe(moveState(p, E4));
  });
});

describe('a stored record with tallies, a goal and a celebration', () => {
  /** Days 0 and 1 met (goal 20, then 10), day 1 celebrated, the goal now 10; one move reviewed. */
  function habit(): Progress {
    let p = reviews(emptyProgress(), 20, day(0));
    p = setGoal(p, 10, day(1));
    p = reviews(p, 10, day(1));
    return celebrateGoal(p, day(1)) as Progress;
  }

  it('reads back its tallies, goal, streak and celebration flag', () => {
    const p = parseProgress(serializeProgress(habit()));
    expect(todayTally(p, day(1))).toEqual({ reviews: 10, goal: 10, met: true });
    expect(streak(p, day(1))).toBe(2);
    expect(celebrateGoal(p, day(1)), 'day 1 already celebrated').toBeNull();
    expect(todayTally(p, day(2)).goal, 'the goal itself').toBe(10);
  });

  it('saved before tallies existed (tickets 01–02: moves and index only), loads with defaults and keeps its moves', () => {
    const KEY = 'p1|a2a3';
    const old = JSON.stringify({
      version: 1,
      moves: { [KEY]: { state: 'known', clean: 3, due: '2026-10-16', last: day(4) } },
      index: { italian: { '1400-1800': [KEY] } },
    });
    const p = parseProgress(old);
    expect(moveState(p, KEY)).toBe('known');
    expect(mastery(p, 'italian', '1400-1800')).toEqual({ known: 1, total: 1 });
    expect(todayTally(p, day(0))).toEqual({ reviews: 0, goal: 20, met: false });
    expect(streak(p, day(0))).toBe(0);
    const next = reviews(p, 20, day(0));
    expect(celebrateGoal(next, day(0)), 'never celebrated').not.toBeNull();
  });

  const damaged: [string, (r: Record<string, any>) => void][] = [
    ['days not an object', (r) => (r.days = [])],
    ['a day that is not YYYY-MM-DD', (r) => (r.days.yesterday = { reviews: 3, goal: 20 })],
    ['a day whose tally is not an object', (r) => (r.days['2026-10-05'] = 20)],
    ['a negative review count', (r) => (r.days['2026-10-05'].reviews = -1)],
    ['a fractional review count', (r) => (r.days['2026-10-05'].reviews = 2.5)],
    ["a day's goal that is not 10, 20, 30 or 50", (r) => (r.days['2026-10-05'].goal = 15)],
    ['a goal that is not 10, 20, 30 or 50', (r) => (r.goal = 25)],
    ['a goal that is not a number', (r) => (r.goal = '20')],
    ['celebration flags that are not an object', (r) => (r.celebrated = '2026-10-06')],
    ['a goal celebration day that is not a date', (r) => (r.celebrated.goalDay = 'today')],
  ];
  it.each(damaged)('a damaged record (%s) is ignored: a fresh start', (_label, damage) => {
    const record = JSON.parse(serializeProgress(habit()));
    damage(record);
    const p = parseProgress(JSON.stringify(record));
    expect(todayTally(p, day(1))).toEqual({ reviews: 0, goal: 20, met: false });
    expect(moveState(p, E4)).toBe('new');
  });
});

// Ticket 04: the mastery toast's celebration flag ("{Opening} · {level}: every move Known", once per opening and
// level), mastery as a percentage, the total due and whether you've practised at all.

/** Three clean reviews on days 0, 1 and 4: Known. */
const known = (p: Progress, key: string): Progress => [0, 1, 4].reduce((acc, d) => recordReview(acc, key, true, day(d)), p);

describe('the mastery celebration (the toast shows once per opening and level)', () => {
  const [K1, K2] = ['p1|a2a3', 'p2|b2b3'];

  it('is due once every move of a started level is Known, naming that opening and level', () => {
    let p = known(setLevelIndex(emptyProgress(), 'italian', 'u1400', [K1, K2]), K1);
    expect(celebrateMastery(p), '1 of 2 Known').toBeNull();
    p = known(p, K2);
    expect(celebrateMastery(p)?.levels).toEqual([{ openingId: 'italian', bandId: 'u1400' }]);
  });

  it('once celebrated, never again for that opening and level: not after a slip and Known again', () => {
    let p = known(known(setLevelIndex(emptyProgress(), 'italian', 'u1400', [K1, K2]), K1), K2);
    p = celebrateMastery(p)!.progress;
    expect(celebrateMastery(p)).toBeNull();
    p = recordReview(p, K2, false, day(11)); // a slip: back to Learning
    for (const d of [11, 12, 15]) p = recordReview(p, K2, true, day(d)); // Known again
    expect(mastery(p, 'italian', 'u1400')).toEqual({ known: 2, total: 2 });
    expect(celebrateMastery(p)).toBeNull();
  });

  it('each opening and level once: another level and another opening with the same moves celebrate on their own', () => {
    let p = known(known(setLevelIndex(emptyProgress(), 'italian', 'u1400', [K1, K2]), K1), K2);
    p = celebrateMastery(p)!.progress;
    p = setLevelIndex(p, 'italian', '1800plus', [K2]);
    p = setLevelIndex(p, 'scotch', 'u1400', [K1]);
    const next = celebrateMastery(p);
    expect(next?.levels).toEqual([
      { openingId: 'italian', bandId: '1800plus' },
      { openingId: 'scotch', bandId: 'u1400' },
    ]);
    expect(celebrateMastery(next!.progress)).toBeNull();
  });

  it('never for a level with no moves of yours, nor one never practised', () => {
    const p = known(setLevelIndex(emptyProgress(), 'italian', 'u1400', []), K1);
    expect(celebrateMastery(p)).toBeNull();
    expect(celebrateMastery(known(emptyProgress(), K1))).toBeNull();
  });

  it('changes nothing else in the record', () => {
    const p = known(known(setLevelIndex(emptyProgress(), 'italian', 'u1400', [K1, K2]), K1), K2);
    const celebrated = celebrateMastery(p)!.progress;
    expect(mastery(celebrated, 'italian', 'u1400')).toEqual({ known: 2, total: 2 });
    expect(todayTally(celebrated, day(4))).toEqual(todayTally(p, day(4)));
    expect(moveState(celebrated, K1)).toBe('known');
    expect(isStarted(celebrated, 'italian', 'u1400')).toBe(true);
  });
});

describe('a stored record with mastery celebrations', () => {
  const [K1, K2] = ['p1|a2a3', 'p2|b2b3'];
  /** Italian at under 1400 fully Known and celebrated. */
  const celebrated = (): Progress =>
    celebrateMastery(known(known(setLevelIndex(emptyProgress(), 'italian', 'u1400', [K1, K2]), K1), K2))!.progress;

  it('reads back its celebrations: never again after a reload', () => {
    const p = parseProgress(serializeProgress(celebrated()));
    expect(mastery(p, 'italian', 'u1400')).toEqual({ known: 2, total: 2 });
    expect(celebrateMastery(p)).toBeNull();
  });

  it('saved before mastery celebrations existed (ticket 03), loads with none and keeps everything else', () => {
    const record = JSON.parse(serializeProgress(celebrated()));
    record.celebrated = { goalDay: '2026-10-09' };
    const p = parseProgress(JSON.stringify(record));
    expect(mastery(p, 'italian', 'u1400')).toEqual({ known: 2, total: 2 });
    expect(celebrateMastery(p)?.levels, 'never celebrated').toEqual([{ openingId: 'italian', bandId: 'u1400' }]);
  });

  const damaged: [string, (r: Record<string, any>) => void][] = [
    ['mastery celebrations that are not an object', (r) => (r.celebrated.mastered = ['italian'])],
    ['levels that are not a list', (r) => (r.celebrated.mastered.italian = 'u1400')],
  ];
  it.each(damaged)('a damaged record (%s) is ignored: a fresh start', (_label, damage) => {
    const record = JSON.parse(serializeProgress(celebrated()));
    damage(record);
    const p = parseProgress(JSON.stringify(record));
    expect(isStarted(p, 'italian', 'u1400')).toBe(false);
    expect(moveState(p, K1)).toBe('new');
  });
});

describe('mastery as a percentage (the gallery\'s "Known N%")', () => {
  const keys = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3'];

  it('is null for a level never practised (the gallery says "Not started")', () => {
    expect(knownPercent(emptyProgress(), 'italian', 'u1400')).toBeNull();
    expect(knownPercent(setLevelIndex(emptyProgress(), 'italian', '1800plus', keys), 'italian', 'u1400')).toBeNull();
  });

  it('is 0 for a started level with nothing Known yet', () => {
    expect(knownPercent(setLevelIndex(emptyProgress(), 'italian', 'u1400', keys), 'italian', 'u1400')).toBe(0);
    expect(knownPercent(setLevelIndex(emptyProgress(), 'italian', 'u1400', []), 'italian', 'u1400'), 'no moves').toBe(0);
  });

  it('rounds down, so 100 means every move is Known: 1 of 3 is 33, 2 of 3 is 66, 3 of 3 is 100', () => {
    let p = setLevelIndex(emptyProgress(), 'italian', 'u1400', keys);
    const want = [33, 66, 100];
    keys.forEach((k, i) => {
      p = known(p, k);
      expect(knownPercent(p, 'italian', 'u1400'), `${i + 1} of 3`).toBe(want[i]);
    });
  });
});

describe('the due total (the progress page\'s "N due", across levels and openings)', () => {
  const [K1, K2, K3, X] = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3', 'px|h2h3'];

  /** K1 and K2 at two Italian levels, K3 in the Scotch; all three slipped on day 0 (due), X too but in no index. */
  function shared(): Progress {
    let p = setLevelIndex(emptyProgress(), 'italian', 'u1400', [K1, K2]);
    p = setLevelIndex(p, 'italian', '1800plus', [K1, K2]);
    p = setLevelIndex(p, 'scotch', 'u1400', [K1, K3]);
    for (const k of [K1, K2, K3, X]) p = recordReview(p, k, false, day(0));
    return p;
  }

  it('counts each due move once, however many openings and levels it belongs to; moves in no index never count', () => {
    expect(dueTotal(shared(), day(0))).toBe(3);
  });

  it("for one opening, counts its levels' due moves once each", () => {
    expect(dueTotal(shared(), day(0), 'italian')).toBe(2);
    expect(dueTotal(shared(), day(0), 'scotch')).toBe(2);
    expect(dueTotal(shared(), day(0), 'london'), 'never practised').toBe(0);
  });

  it('counts only what is due at `now`', () => {
    const p = recordReview(shared(), K1, true, day(0, 18)); // K1 next due on day 1
    expect(dueTotal(p, day(0, 18))).toBe(2);
    expect(dueTotal(p, day(1))).toBe(3);
    expect(dueTotal(emptyProgress(), day(0))).toBe(0);
  });
});

describe('whether you have practised at all (the progress page\'s empty state)', () => {
  it('not on a fresh record, nor after only changing the daily goal', () => {
    expect(hasPractised(emptyProgress())).toBe(false);
    expect(hasPractised(setGoal(emptyProgress(), 10, day(0)))).toBe(false);
  });

  it('once Practice has started on a level, a move has been reviewed or a day has a tally', () => {
    expect(hasPractised(setLevelIndex(emptyProgress(), 'italian', 'u1400', []))).toBe(true);
    expect(hasPractised(recordReview(emptyProgress(), E4, true, day(0)))).toBe(true);
    const tallyOnly = parseProgress(JSON.stringify({ version: 1, moves: {}, index: {}, days: { '2026-10-04': { reviews: 20, goal: 20 } } }));
    expect(hasPractised(tallyOnly)).toBe(true);
  });
});

describe('the opening you practised last (the landing\'s Start learning)', () => {
  const A = 'pos-a w - -|a2a3';
  const B = 'pos-b w - -|b2b3';
  const indexed = (): Progress =>
    setLevelIndex(setLevelIndex(setLevelIndex(emptyProgress(), 'italian', 'u1400', [E4, A]), 'scotch', 'u1400', [E4, B]), 'london', 'u1400', []);
  const ALL = ['italian', 'scotch', 'london'];

  it('is null on a fresh record, and when levels were started but no move was reviewed', () => {
    expect(lastPractisedOpening(emptyProgress(), ALL)).toBeNull();
    expect(lastPractisedOpening(indexed(), ALL)).toBeNull();
  });

  it('is the opening whose indexed moves hold the latest review, clean or a slip', () => {
    let p = recordReview(indexed(), A, true, day(0));
    expect(lastPractisedOpening(p, ALL)).toBe('italian');
    p = recordReview(p, B, false, day(1));
    expect(lastPractisedOpening(p, ALL)).toBe('scotch');
    p = recordReview(p, A, true, day(2));
    expect(lastPractisedOpening(p, ALL)).toBe('italian');
  });

  it('a move two openings share goes to the first of them in the order given', () => {
    const p = recordReview(indexed(), E4, true, day(0));
    expect(lastPractisedOpening(p, ALL)).toBe('italian');
    expect(lastPractisedOpening(p, ['scotch', 'italian'])).toBe('scotch');
  });

  it('only answers with an opening it was offered', () => {
    const p = recordReview(recordReview(indexed(), A, true, day(0)), B, true, day(1));
    expect(lastPractisedOpening(p, ['italian', 'london'])).toBe('italian');
    expect(lastPractisedOpening(p, ['london'])).toBeNull();
  });
});

// One-tree ticket 01 (spec "Ticket 01: the revert, keeping three pieces"; ADR 0008): the auto-level app stored
// records this app must keep reading. Phase 1 added a `level` field at the three old ids; phase 2 (six levels,
// ADR 0007) stored the six ids, held the old ids' index in `legacy`, and filed games at the six ids. None of them
// is rejected over a level id: six-level ids fold onto the old level containing them, the hold folds back, the
// `level` field is ignored, and any other unknown id loses only its own entry.

describe('a record from the auto-level app', () => {
  const FEN = {
    start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -',
    e5: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -',
    nc6: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -',
    bc5: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -',
    nf6: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -',
    d5: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -',
    scotch: 'r1bqkbnr/pppp1ppp/2n5/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq -',
  };
  const A = `${FEN.start}|e2e4`;
  const B = `${FEN.e5}|g1f3`;
  const C = `${FEN.nc6}|f1c4`;
  const D = `${FEN.nc6}|d2d4`;
  const E = `${FEN.scotch}|f8c5`;
  const F = `${FEN.bc5}|c2c3`; // only in the hold: indexed at Under 1400 by the three-level app
  const P1 = `${FEN.nf6}|f3g5`; // a punish
  const P2 = `${FEN.d5}|e4d5`; // a punish, only in the hold
  const T = Date.UTC(2026, 10, 10, 12);
  const KNOWN = { state: 'known', clean: 3, due: '2026-12-01', last: T };
  const LEARNING = { state: 'learning', clean: 1, due: '2026-11-11', last: T };
  const MOVES = { [A]: KNOWN, [B]: KNOWN, [C]: KNOWN, [D]: LEARNING, [E]: KNOWN, [F]: KNOWN, [P1]: KNOWN, [P2]: LEARNING };

  /** A game summary as the auto-level app stored it, at `bandId`. */
  const game = (bandId: string, over: Record<string, unknown> = {}) => ({
    source: 'bot',
    playedAt: T,
    openingId: 'italian',
    side: 'white',
    bandId,
    result: 'win',
    inBookPlies: 6,
    leftFirst: 'opponent',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: null,
    needed: [],
    oobLoss: 30,
    oobBlunders: 0,
    ...over,
  });
  const siteGame = (bandId: string) =>
    game(bandId, { source: 'lichess', oobLoss: undefined, oobBlunders: undefined, speed: 'rapid', clock: '600+0', ratings: { white: 1650, black: 1600 } });

  /** Phase 2 (the six-level app, auto-level 06): six-level ids everywhere, a hold at the old ids, a level you set. */
  const phase2 = () => ({
    version: 1,
    moves: MOVES,
    index: { italian: { '1000-1200': [A, B], '1800plus': [C] }, scotch: { '1200-1400': [A, D], u1000: [A, E] } },
    punishIndex: { italian: { '1600-1800': [P1] } },
    days: { '2026-11-10': { reviews: 12, goal: 20, punishes: 1, games: 1 } },
    goal: 20,
    celebrated: { goalDay: '2026-11-09', mastered: { italian: ['1600-1800', '1800plus'], scotch: ['u1400'] }, fullDay: null },
    lichess: { username: 'DavidB', importedAt: T },
    chesscom: null,
    games: { 'bot-1': game('u1000'), 'bot-2': game('1200-1400'), lc1: siteGame('1400-1600'), lc2: siteGame('1800plus') },
    level: { set: '1200-1400', setAt: T - 86_400_000, auto: '1000-1200' },
    legacy: { index: { italian: { u1400: [B, F] } }, punishIndex: { italian: { '1400-1800': [P2] } }, set: 'u1400' },
  });

  /** Phase 1 (the three-level app with your level, auto-level 01–03): the old ids, plus `level`. */
  const phase1 = () => ({
    version: 1,
    moves: MOVES,
    index: { italian: { u1400: [A, B, F], '1400-1800': [A, B, C] } },
    punishIndex: { italian: { u1400: [P1] } },
    days: {},
    goal: 20,
    celebrated: { goalDay: null, mastered: { italian: ['u1400'] }, fullDay: null },
    lichess: null,
    chesscom: null,
    games: { 'bot-1': game('u1400') },
    level: { set: 'u1400', setAt: T - 86_400_000, auto: '1400-1800' },
  });

  const sorted = (x: Record<string, Record<string, string[]>>) =>
    Object.fromEntries(Object.entries(x).map(([id, levels]) => [id, Object.fromEntries(Object.entries(levels).map(([l, keys]) => [l, [...keys].sort()]))]));

  it('phase 2: every move kept, the six ids folded onto the old ones (keys unioned), the hold folded back, nothing rejected', () => {
    const p = parseProgress(JSON.stringify(phase2()));
    expect(p.moves).toEqual(MOVES);
    expect(sorted(p.index)).toEqual(sorted({ italian: { u1400: [A, B, F], '1800plus': [C] }, scotch: { u1400: [A, D, E] } }));
    expect(sorted(p.punishIndex)).toEqual(sorted({ italian: { '1400-1800': [P1, P2] } }));
    expect(mastery(p, 'italian', 'u1400')).toEqual({ known: 3, total: 3 });
    expect(mastery(p, 'italian', '1800plus')).toEqual({ known: 1, total: 1 });
    expect(stateCounts(p, 'scotch', 'u1400')).toEqual({ new: 0, learning: 1, known: 2 });
    expect(p.goal).toBe(20);
    expect(p.days).toEqual(phase2().days);
    expect(p.lichess).toEqual({ username: 'DavidB', importedAt: T });
  });

  it('phase 2: games at the old level containing theirs; the level field and the hold are not kept', () => {
    const p = parseProgress(JSON.stringify(phase2()));
    expect(Object.fromEntries(Object.entries(p.games).map(([id, g]) => [id, g.bandId]))).toEqual({
      'bot-1': 'u1400',
      'bot-2': 'u1400',
      lc1: '1400-1800',
      lc2: '1800plus',
    });
    expect(p.games.lc1.ratings).toEqual({ white: 1650, black: 1600 });
    expect(p).not.toHaveProperty('level');
    expect(p).not.toHaveProperty('legacy');
  });

  it('phase 2: celebrations fold like the index (no stale toast for a level already celebrated), one at an old id kept', () => {
    const p = parseProgress(JSON.stringify(phase2()));
    expect(p.celebrated).toEqual({ goalDay: '2026-11-09', mastered: { italian: ['1400-1800', '1800plus'], scotch: ['u1400'] }, fullDay: null });
    // Under 1400's Italian is all Known and was never celebrated at a level inside it: it celebrates once.
    expect(celebrateMastery(p)?.levels).toEqual([{ openingId: 'italian', bandId: 'u1400' }]);
    const both = parseProgress(JSON.stringify({ ...phase2(), celebrated: { mastered: { italian: ['u1000', '1000-1200'] } } }));
    expect(both.celebrated.mastered).toEqual({ italian: ['u1400'] });
    expect(celebrateMastery(both)?.levels, 'Under 1400 already celebrated inside it; 1800+ never').toEqual([{ openingId: 'italian', bandId: '1800plus' }]);
  });

  it('phase 2 survives a save and a reload unchanged', () => {
    const p = parseProgress(JSON.stringify(phase2()));
    expect(parseProgress(serializeProgress(p))).toEqual(p);
  });

  it('phase 1: reads exactly as the three-level record without its level field', () => {
    const { level: _level, ...three } = phase1();
    const p = parseProgress(JSON.stringify(phase1()));
    expect(p).toEqual(parseProgress(JSON.stringify(three)));
    expect(sorted(p.index)).toEqual(sorted(phase1().index));
    expect(p.games['bot-1'].bandId).toBe('u1400');
    expect(p.celebrated.mastered).toEqual({ italian: ['u1400'] });
    expect(mastery(p, 'italian', '1400-1800')).toEqual({ known: 3, total: 3 });
  });

  it('a hold alone (the index already moved to six ids) folds back, at its old ids', () => {
    const record = { ...phase2(), index: {}, punishIndex: {} };
    const p = parseProgress(JSON.stringify(record));
    expect(sorted(p.index)).toEqual(sorted({ italian: { u1400: [B, F] } }));
    expect(p.punishIndex).toEqual({ italian: { '1400-1800': [P2] } });
  });

  it.each([
    ['not an object', 'held'],
    ['an index that is not an object', { index: [B], punishIndex: {}, set: null }],
    ['keys that are not strings', { index: { italian: { u1400: [B, 7] } }, punishIndex: {}, set: null }],
  ])('a damaged hold (%s) reads as none; the rest of the record loads', (_label, legacy) => {
    const p = parseProgress(JSON.stringify({ ...phase2(), legacy }));
    expect(p.moves).toEqual(MOVES);
    expect(sorted(p.index)).toEqual(sorted({ italian: { u1400: [A, B], '1800plus': [C] }, scotch: { u1400: [A, D, E] } }));
  });

  it('a damaged level field is ignored', () => {
    for (const level of ['u1400', null, { set: 7 }, []]) {
      const p = parseProgress(JSON.stringify({ ...phase1(), level }));
      expect(mastery(p, 'italian', 'u1400')).toEqual({ known: 3, total: 3 });
    }
  });

  it('an id no era knew loses only its own entry: an index level, a punish level, a celebration, a game', () => {
    const record = {
      ...phase1(),
      index: { italian: { u1400: [A, B, F], u2000: [C] }, scotch: { u2000: [D] } },
      punishIndex: { italian: { u2000: [P1] } },
      celebrated: { goalDay: null, mastered: { italian: ['u2000', 'u1400'] }, fullDay: null },
      games: { 'bot-1': game('u1400'), 'bot-9': game('u2000') },
    };
    const p = parseProgress(JSON.stringify(record));
    expect(p.moves).toEqual(MOVES);
    expect(sorted(p.index)).toEqual(sorted({ italian: { u1400: [A, B, F] }, scotch: {} }));
    expect(p.punishIndex).toEqual({ italian: {} });
    expect(p.celebrated.mastered).toEqual({ italian: ['u1400'] });
    expect(Object.keys(p.games)).toEqual(['bot-1']);
  });

  it('the fold, one id at a time (the account games reader uses it too)', () => {
    expect(['u1000', '1000-1200', '1200-1400', '1400-1600', '1600-1800', '1800plus', 'u1400', '1400-1800', 'u2000', 'all'].map(foldLevel)).toEqual([
      'u1400',
      'u1400',
      'u1400',
      '1400-1800',
      '1400-1800',
      '1800plus',
      'u1400',
      '1400-1800',
      null,
      null,
    ]);
    const g = game('1600-1800') as unknown as GameSummary;
    expect(foldGame(g)?.bandId).toBe('1400-1800');
    expect(foldGame({ ...g, bandId: 'u2000' as GameSummary['bandId'] })).toBeNull();
    // An account row: folded the same, but kept as it is otherwise (it never fails the account's games).
    expect(foldAccountGame(g).bandId).toBe('1400-1800');
    const odd = { ...g, bandId: 'u2000' as GameSummary['bandId'] };
    expect(foldAccountGame(odd)).toBe(odd);
    expect(foldAccountGame({} as GameSummary)).toEqual({});
    expect(foldAccountGame(null as unknown as GameSummary)).toBeNull();
  });
});
