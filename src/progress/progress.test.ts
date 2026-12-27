import { describe, it, expect } from 'vitest';
import {
  lastPractisedOpening,
  nextDueOpening,
  reviewTarget,
  celebrateGoal,
  chosenChapter,
  setChapter,
  celebrateMastery,
  dueCount,
  dueTotal,
  emptyProgress,
  hasPractised,
  isDue,
  isStarted,
  knownPercent,
  mastery,
  moveState,
  parseProgress,
  recordGame,
  recordReview,
  repairTallies,
  serializeProgress,
  setGoal,
  setOpeningIndex,
  rebuildOpening,
  punishMastery,
  addGames,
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

describe('the opening index (one tree per opening)', () => {
  // Five of your moves in the opening's tree; X is a stale key (in the record, no longer in the tree).
  const [K1, K2, K3, K4, K5] = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3', 'p4|d2d3', 'p5|e2e3'];
  const X = 'px|h2h3';

  /** K1 Known (due day 11), K2 Learning (due day 1), K3 slipped on day 4 (due day 4), K4 and K5 New; X Known (due day 11). */
  function practised(): Progress {
    let p = setOpeningIndex(emptyProgress(), 'italian', [K1, K2, K3, K4, K5]);
    for (const d of [0, 1, 4]) p = recordReview(p, K1, true, day(d));
    p = recordReview(p, K2, true, day(0));
    p = recordReview(p, K3, false, day(4));
    for (const d of [0, 1, 4]) p = recordReview(p, X, true, day(d)); // X Known, due day 11 like K1
    return p;
  }

  it('an opening is started once Practice writes its index entry; other openings are not', () => {
    const p = setOpeningIndex(emptyProgress(), 'italian', [K1]);
    expect(isStarted(emptyProgress(), 'italian')).toBe(false);
    expect(isStarted(p, 'italian')).toBe(true);
    expect(isStarted(p, 'scotch')).toBe(false);
  });

  it("mastery is the Known moves out of the opening's moves; the stale key never counts", () => {
    expect(mastery(practised(), 'italian')).toEqual({ known: 1, total: 5 });
  });

  it("the due count is the opening's moves whose review has come; New moves and the stale key never count", () => {
    const p = practised();
    expect(dueCount(p, 'italian', day(0)), 'day 0: nothing yet (K3 is slipped on day 4)').toBe(0);
    expect(dueCount(p, 'italian', day(4)), 'day 4: K2 (since day 1) and K3').toBe(2);
    expect(dueCount(p, 'italian', day(11)), 'day 11: K1 as well, but not X').toBe(3);
  });

  it('never counts a punish in the due count: the due counts open Lines, and due punishes are Punish\'s (decisions #16)', () => {
    const p = setOpeningIndex(practised(), 'italian', [K1, K2, K3, K4, K5], [K2, X]);
    expect(dueCount(p, 'italian', day(4))).toBe(2);
    expect(dueCount(p, 'italian', day(11))).toBe(3); // K1, K2, K3; not the punish X
    expect(dueTotal(p, day(11))).toBe(3);
    expect(punishMastery(p, 'italian')).toEqual({ known: 1, total: 2 });
  });

  it("the opening's moves by state: 2 New, 2 Learning (K2, K3), 1 Known (K1); the stale key never counts", () => {
    expect(stateCounts(practised(), 'italian')).toEqual({ new: 2, learning: 2, known: 1 });
  });

  it('an opening never practised has no moves: mastery 0 of 0, nothing due', () => {
    const p = practised();
    expect(mastery(p, 'scotch')).toEqual({ known: 0, total: 0 });
    expect(stateCounts(p, 'scotch')).toEqual({ new: 0, learning: 0, known: 0 });
    expect(dueCount(p, 'scotch', day(11))).toBe(0);
  });

  it('practising again refreshes the entry (a rebuilt tree): the new keys count, dropped ones do not', () => {
    const p = setOpeningIndex(practised(), 'italian', [K2, K3, X]);
    expect(mastery(p, 'italian')).toEqual({ known: 1, total: 3 }); // X now counts, K1 no longer
    expect(dueCount(p, 'italian', day(4))).toBe(2); // K2, K3
    expect(dueCount(p, 'italian', day(11))).toBe(3); // and X
  });

  it('the same key counts in every opening it belongs to', () => {
    const p = setOpeningIndex(practised(), 'scotch', [K1]);
    expect(mastery(p, 'scotch')).toEqual({ known: 1, total: 1 });
    expect(mastery(p, 'italian')).toEqual({ known: 1, total: 5 });
  });
});

describe('a stored record', () => {
  const KEY = 'p1|a2a3';

  /** A record with something in it: KEY Known (due day 11), indexed in the Sicilian. */
  function filled(): Progress {
    let p = setOpeningIndex(emptyProgress(), 'sicilian', [KEY, 'p2|b2b3']);
    for (const d of [0, 1, 4]) p = recordReview(p, KEY, true, day(d));
    return p;
  }

  /** What a fresh start looks like through the queries. */
  function expectFresh(p: Progress): void {
    expect(moveState(p, KEY)).toBe('new');
    expect(isStarted(p, 'sicilian')).toBe(false);
  }

  it('reads back what was written', () => {
    const p = parseProgress(serializeProgress(filled()));
    expect(moveState(p, KEY)).toBe('known');
    expect(isDue(p, KEY, day(10))).toBe(false);
    expect(isDue(p, KEY, day(11))).toBe(true);
    expect(isStarted(p, 'sicilian')).toBe(true);
    expect(mastery(p, 'sicilian')).toEqual({ known: 1, total: 2 });
    expect(p).toEqual(filled());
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
  ];
  it.each(damaged)('a damaged move map (%s) is ignored: a fresh start', (_label, damage) => {
    const record = JSON.parse(serializeProgress(filled()));
    damage(record);
    expectFresh(parseProgress(JSON.stringify(record)));
  });

  // A damaged opening index entry is rebuilt from the tree instead (its id is still named).
  it.each([
    ['an entry that is not an object', ['p1|a2a3']],
    ['keys that are not strings', { moves: [KEY, 7], punishes: [] }],
    ['moves that are not a list', { moves: KEY, punishes: [] }],
  ])('a damaged opening index entry (%s) is dropped and its opening rebuilt; the moves load', (_label, entry) => {
    const record = JSON.parse(serializeProgress(filled()));
    record.openingIndex.sicilian = entry;
    const p = parseProgress(JSON.stringify(record));
    expect(moveState(p, KEY)).toBe('known');
    expect(isStarted(p, 'sicilian')).toBe(false);
    expect(p.rebuild).toEqual(['sicilian']);
  });

  it.each([
    ['the opening index not an object', (r: Record<string, any>) => (r.openingIndex = [])],
    ['the rebuild list not a list', (r: Record<string, any>) => (r.rebuild = 'italian')],
    ['celebrated openings not a list', (r: Record<string, any>) => (r.celebrated.openings = { italian: true })],
    ['an old index that is not an object', (r: Record<string, any>) => (r.index = ['italian'])],
    ['an old punish index that is not an object', (r: Record<string, any>) => (r.punishIndex = 7)],
    ['old mastery celebrations that are not an object', (r: Record<string, any>) => (r.celebrated.mastered = 'italian')],
  ])('a damaged one-tree or old level field (%s) is ignored, never fatal', (_label, damage) => {
    const record = JSON.parse(serializeProgress(filled()));
    damage(record);
    const p = parseProgress(JSON.stringify(record));
    expect(moveState(p, KEY)).toBe('known');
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
    expect(p.rebuild, 'its opening is rebuilt from the tree').toEqual(['italian']);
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

// The mastery toast's celebration flag ("{Opening}: every move Known", once per opening), mastery as a
// percentage, the total due and whether you've practised at all.

/** Three clean reviews on days 0, 1 and 4: Known. */
const known = (p: Progress, key: string): Progress => [0, 1, 4].reduce((acc, d) => recordReview(acc, key, true, day(d)), p);

describe('the mastery celebration (the toast shows once per opening)', () => {
  const [K1, K2] = ['p1|a2a3', 'p2|b2b3'];

  it('is due once every move of a started opening is Known, naming that opening', () => {
    let p = known(setOpeningIndex(emptyProgress(), 'italian', [K1, K2]), K1);
    expect(celebrateMastery(p), '1 of 2 Known').toBeNull();
    p = known(p, K2);
    expect(celebrateMastery(p)?.openings).toEqual(['italian']);
  });

  it('once celebrated, never again for that opening: not after a slip and Known again', () => {
    let p = known(known(setOpeningIndex(emptyProgress(), 'italian', [K1, K2]), K1), K2);
    p = celebrateMastery(p)!.progress;
    expect(celebrateMastery(p)).toBeNull();
    p = recordReview(p, K2, false, day(11)); // a slip: back to Learning
    for (const d of [11, 12, 15]) p = recordReview(p, K2, true, day(d)); // Known again
    expect(mastery(p, 'italian')).toEqual({ known: 2, total: 2 });
    expect(celebrateMastery(p)).toBeNull();
  });

  it('each opening once: another opening with the same moves celebrates on its own', () => {
    let p = known(known(setOpeningIndex(emptyProgress(), 'italian', [K1, K2]), K1), K2);
    p = celebrateMastery(p)!.progress;
    p = setOpeningIndex(p, 'scotch', [K1]);
    const next = celebrateMastery(p);
    expect(next?.openings).toEqual(['scotch']);
    expect(celebrateMastery(next!.progress)).toBeNull();
  });

  it('never for an opening with no moves of yours, nor one never practised', () => {
    const p = known(setOpeningIndex(emptyProgress(), 'italian', []), K1);
    expect(celebrateMastery(p)).toBeNull();
    expect(celebrateMastery(known(emptyProgress(), K1))).toBeNull();
  });

  it('changes nothing else in the record', () => {
    const p = known(known(setOpeningIndex(emptyProgress(), 'italian', [K1, K2]), K1), K2);
    const celebrated = celebrateMastery(p)!.progress;
    expect(mastery(celebrated, 'italian')).toEqual({ known: 2, total: 2 });
    expect(todayTally(celebrated, day(4))).toEqual(todayTally(p, day(4)));
    expect(moveState(celebrated, K1)).toBe('known');
    expect(isStarted(celebrated, 'italian')).toBe(true);
  });

  it('reads back after a reload: never again', () => {
    const p = parseProgress(serializeProgress(celebrateMastery(known(known(setOpeningIndex(emptyProgress(), 'italian', [K1, K2]), K1), K2))!.progress));
    expect(mastery(p, 'italian')).toEqual({ known: 2, total: 2 });
    expect(celebrateMastery(p)).toBeNull();
  });
});

describe('mastery as a percentage (the gallery\'s "Known N%")', () => {
  const keys = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3'];

  it('is null for an opening never practised (the gallery says "Not started")', () => {
    expect(knownPercent(emptyProgress(), 'italian')).toBeNull();
    expect(knownPercent(setOpeningIndex(emptyProgress(), 'scotch', keys), 'italian')).toBeNull();
  });

  it('is 0 for a started opening with nothing Known yet', () => {
    expect(knownPercent(setOpeningIndex(emptyProgress(), 'italian', keys), 'italian')).toBe(0);
    expect(knownPercent(setOpeningIndex(emptyProgress(), 'italian', []), 'italian'), 'no moves').toBe(0);
  });

  it('rounds down, so 100 means every move is Known: 1 of 3 is 33, 2 of 3 is 66, 3 of 3 is 100', () => {
    let p = setOpeningIndex(emptyProgress(), 'italian', keys);
    const want = [33, 66, 100];
    keys.forEach((k, i) => {
      p = known(p, k);
      expect(knownPercent(p, 'italian'), `${i + 1} of 3`).toBe(want[i]);
    });
  });
});

describe('the due total (the progress page\'s "N due", across openings)', () => {
  const [K1, K2, K3, X] = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3', 'px|h2h3'];

  /** K1 and K2 in the Italian (K2 a punish too), K1 and K3 in the Scotch; all slipped on day 0 (due), X too but in no index. */
  function shared(): Progress {
    let p = setOpeningIndex(emptyProgress(), 'italian', [K1, K2], [K2]);
    p = setOpeningIndex(p, 'scotch', [K1, K3]);
    for (const k of [K1, K2, K3, X]) p = recordReview(p, k, false, day(0));
    return p;
  }

  it('counts each due move once, however many openings it belongs to; moves in no index never count', () => {
    expect(dueTotal(shared(), day(0))).toBe(3);
  });

  it("for one opening, counts its due moves once each", () => {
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
  it('not on a fresh record, after only changing the daily goal, or after only indexing an opening without reviews', () => {
    expect(hasPractised(emptyProgress())).toBe(false);
    expect(hasPractised(setGoal(emptyProgress(), 10, day(0)))).toBe(false);
    const indexed = setOpeningIndex(emptyProgress(), 'italian', [E4]);
    expect(hasPractised(indexed)).toBe(false);
    // Re-writing the exact same index keys is a reference-preserving no-op.
    expect(setOpeningIndex(indexed, 'italian', [E4])).toBe(indexed);
  });

  it('once a move has been reviewed, a day has a tally or an opening awaits its rebuild', () => {
    expect(hasPractised(recordReview(emptyProgress(), E4, true, day(0)))).toBe(true);
    const tallyOnly = parseProgress(JSON.stringify({ version: 1, moves: {}, index: {}, days: { '2026-10-04': { reviews: 20, goal: 20 } } }));
    expect(hasPractised(tallyOnly)).toBe(true);
    expect(hasPractised(parseProgress(JSON.stringify({ version: 1, moves: {}, index: { italian: { u1400: [] } } })))).toBe(true);
  });
});

describe('the opening you practised last (the landing\'s Start learning)', () => {
  const A = 'pos-a w - -|a2a3';
  const B = 'pos-b w - -|b2b3';
  const indexed = (): Progress =>
    setOpeningIndex(setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [E4, A]), 'scotch', [E4, B]), 'london', []);
  const ALL = ['italian', 'scotch', 'london'];

  it('is null on a fresh record, and when openings were started but no move was reviewed', () => {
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

describe('the review target (ui-ux 4.1: "Review · N due" opens it)', () => {
  const [K1, K2, K3, K4] = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3', 'p4|d2d4'];
  const ALL = ['italian', 'scotch', 'london'];

  it('is null when nothing is due: a fresh record, openings started but never reviewed, reviews not due yet', () => {
    expect(reviewTarget(emptyProgress(), day(0), ALL)).toBeNull();
    const started = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1]), 'scotch', [K2]);
    expect(reviewTarget(started, day(0), ALL)).toBeNull();
    const clean = recordReview(started, K1, true, day(0)); // next due on day 1
    expect(reviewTarget(clean, day(0), ALL)).toBeNull();
  });

  it('with one opening due, is that opening and its count', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1, K2]), 'scotch', [K3]);
    p = recordReview(recordReview(p, K1, false, day(0)), K2, false, day(0));
    expect(reviewTarget(p, day(0), ALL)).toEqual({ openingId: 'italian', due: 2 });
  });

  it('with two openings due, is the one with the most due, wherever it is in the order', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1]), 'scotch', [K2, K3]);
    for (const k of [K1, K2, K3]) p = recordReview(p, k, false, day(0));
    expect(reviewTarget(p, day(0), ALL)).toEqual({ openingId: 'scotch', due: 2 });
  });

  it('with equal counts, is the one practised last, not the first in the order', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1]), 'scotch', [K2]);
    p = recordReview(p, K2, false, day(0, 9)); // the Scotch first
    p = recordReview(p, K1, false, day(0, 10)); // then the Italian
    expect(reviewTarget(p, day(0, 12), ['scotch', 'italian'])).toEqual({ openingId: 'italian', due: 1 });
    p = recordReview(p, K4, true, day(0, 11)); // a review in neither opening changes nothing
    expect(reviewTarget(p, day(0, 12), ['scotch', 'italian'])).toEqual({ openingId: 'italian', due: 1 });
    p = setOpeningIndex(p, 'scotch', [K2, K4]); // now the Scotch holds the latest review
    expect(reviewTarget(p, day(0, 12), ['italian', 'scotch'])).toEqual({ openingId: 'scotch', due: 1 });
  });

  it('counts only your moves: an opening with only punishes due is never the target (decisions #16: it opens Lines)', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1], [K2, K3]), 'scotch', [K4]);
    for (const k of [K2, K3]) p = recordReview(p, k, false, day(0)); // the Italian: two punishes due, no move
    expect(reviewTarget(p, day(0), ALL)).toBeNull();
    p = recordReview(p, K4, false, day(0)); // the Scotch: one move due
    expect(reviewTarget(p, day(0), ALL)).toEqual({ openingId: 'scotch', due: 1 });
  });

  it('a move two openings share counts in each one\'s own count', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1]), 'scotch', [K1, K3]);
    p = recordReview(recordReview(p, K3, false, day(0, 9)), K1, false, day(0, 10));
    expect(reviewTarget(p, day(0, 12), ALL)).toEqual({ openingId: 'scotch', due: 2 });
    expect(reviewTarget(p, day(0, 12), ['italian', 'london'])).toEqual({ openingId: 'italian', due: 1 });
  });
});

describe('the next opening due (ui-ux 8.1, decisions #10: "Next: {opening} · N due" at a session\'s end)', () => {
  const [K1, K2, K3, K4] = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3', 'p4|d2d4'];
  const ALL = ['italian', 'scotch', 'london'];

  it('is null when no opening but the current one has a move due', () => {
    expect(nextDueOpening(emptyProgress(), day(0), 'italian', ALL)).toBeNull();
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1, K2]), 'scotch', [K3]);
    p = recordReview(recordReview(p, K1, false, day(0)), K2, false, day(0)); // the Italian: 2 due
    p = recordReview(p, K3, true, day(0)); // the Scotch: reviewed clean, next due on day 1
    expect(nextDueOpening(p, day(0), 'italian', ALL)).toBeNull();
  });

  it('never is the current opening, even with the most due: the other one and its own count', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1, K2, K3]), 'scotch', [K4]);
    for (const k of [K1, K2, K3, K4]) p = recordReview(p, k, false, day(0)); // the Italian 3 due, the Scotch 1
    expect(nextDueOpening(p, day(0), 'italian', ALL)).toEqual({ openingId: 'scotch', due: 1 });
    expect(nextDueOpening(p, day(0), 'scotch', ALL)).toEqual({ openingId: 'italian', due: 3 });
  });

  it('with two others due, is the one with the most due, wherever it is in the order', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'scotch', [K1]), 'london', [K2, K3]);
    for (const k of [K1, K2, K3]) p = recordReview(p, k, false, day(0));
    expect(nextDueOpening(p, day(0), 'italian', ALL)).toEqual({ openingId: 'london', due: 2 });
  });

  it('never is an opening with only punishes due: Lines there would have nothing due (decisions #16)', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'italian', [K1]), 'scotch', [K2], [K3]);
    p = recordReview(p, K3, false, day(0)); // the Scotch: a punish due, no move
    expect(nextDueOpening(p, day(0), 'italian', ALL)).toBeNull();
    p = setOpeningIndex(p, 'london', [K4]);
    p = recordReview(p, K4, false, day(0)); // the London: one move due
    expect(nextDueOpening(p, day(0), 'italian', ALL)).toEqual({ openingId: 'london', due: 1 });
  });

  it('with two others equally due, is the one practised last', () => {
    let p = setOpeningIndex(setOpeningIndex(emptyProgress(), 'scotch', [K1]), 'london', [K2]);
    p = recordReview(p, K1, false, day(0, 9)); // the Scotch first
    p = recordReview(p, K2, false, day(0, 10)); // then the London
    expect(nextDueOpening(p, day(0, 12), 'italian', ALL)).toEqual({ openingId: 'london', due: 1 });
    p = recordReview(p, K1, false, day(0, 11)); // the Scotch again, now the latest
    expect(nextDueOpening(p, day(0, 12), 'italian', ALL)).toEqual({ openingId: 'scotch', due: 1 });
  });
});

// One-tree ticket 03 (spec "Progress carried over"; ADR 0008): records of every era load. The old level-keyed
// fields (any ids) only name openings, which the rebuild pass re-indexes from the one tree; the writer keeps them
// present and empty, and each game's level as 'all', so an older app in another tab never rejects the record.

describe('a record from an earlier app', () => {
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
  const F = `${FEN.bc5}|c2c3`;
  const P1 = `${FEN.nf6}|f3g5`; // a punish
  const P2 = `${FEN.d5}|e4d5`; // a punish
  const T = Date.UTC(2026, 10, 10, 12);
  const KNOWN = { state: 'known', clean: 3, due: '2026-12-01', last: T };
  const LEARNING = { state: 'learning', clean: 1, due: '2026-11-11', last: T };
  const MOVES = { [A]: KNOWN, [B]: KNOWN, [C]: KNOWN, [D]: LEARNING, [E]: KNOWN, [F]: KNOWN, [P1]: KNOWN, [P2]: LEARNING };

  /** A game summary as an earlier app stored it, at `bandId`. */
  const game = (bandId: string | undefined, over: Record<string, unknown> = {}) => ({
    source: 'bot',
    playedAt: T,
    openingId: 'italian',
    side: 'white',
    ...(bandId === undefined ? {} : { bandId }),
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

  /** The three-level app (and ticket 01's): the old ids. */
  const threeLevel = () => ({
    version: 1,
    moves: MOVES,
    index: { italian: { u1400: [A, B, F], '1400-1800': [A, B, C] } },
    punishIndex: { italian: { u1400: [P1] } },
    days: { '2026-11-10': { reviews: 12, goal: 20, punishes: 1, games: 1 } },
    goal: 20,
    celebrated: { goalDay: '2026-11-09', mastered: { italian: ['u1400'] }, fullDay: null },
    lichess: { username: 'DavidB', importedAt: T },
    chesscom: null,
    games: { 'bot-1': game('u1400'), lc1: siteGame('1400-1800') },
  });

  /** Phase 1 of auto-level: the three old ids, plus `level`. */
  const phase1 = () => ({ ...threeLevel(), level: { set: 'u1400', setAt: T - 86_400_000, auto: '1400-1800' } });

  /** Phase 2 (the six-level app): six-level ids everywhere, a hold at the old ids, a level you set. */
  const phase2 = () => ({
    ...threeLevel(),
    index: { italian: { '1000-1200': [A, B], '1800plus': [C] }, scotch: { '1200-1400': [A, D], u1000: [A, E] } },
    punishIndex: { italian: { '1600-1800': [P1] } },
    celebrated: { goalDay: '2026-11-09', mastered: { italian: ['1600-1800', '1800plus'], london: ['u1000'] }, fullDay: null },
    games: { 'bot-1': game('u1000'), 'bot-2': game('1200-1400'), lc1: siteGame('1400-1600'), lc2: siteGame('1800plus') },
    level: { set: '1200-1400', setAt: T - 86_400_000, auto: '1000-1200' },
    legacy: { index: { 'queens-gambit': { u1400: [B, F] } }, punishIndex: { sicilian: { '1400-1800': [P2] } }, set: 'u1400' },
  });

  it('three-level: every move and game kept, its openings to rebuild, the old fields not kept', () => {
    const p = parseProgress(JSON.stringify(threeLevel()));
    expect(p.moves).toEqual(MOVES);
    expect(p.rebuild).toEqual(['italian']);
    expect(p.openingIndex).toEqual({});
    expect(Object.keys(p.games).sort()).toEqual(['bot-1', 'lc1']);
    expect(p.games.lc1.ratings).toEqual({ white: 1650, black: 1600 });
    expect(p.days).toEqual(threeLevel().days);
    expect(p.celebrated).toEqual({ goalDay: '2026-11-09', openings: [], fullDay: null });
    for (const field of ['index', 'punishIndex', 'level', 'legacy']) expect(p).not.toHaveProperty(field);
    for (const g of Object.values(p.games)) expect(g).not.toHaveProperty('bandId');
  });

  it('phase 1 reads exactly as the three-level record', () => {
    expect(parseProgress(JSON.stringify(phase1()))).toEqual(parseProgress(JSON.stringify(threeLevel())));
  });

  it('six-level: every move and game kept (any level id), every opening any old field names to rebuild', () => {
    const p = parseProgress(JSON.stringify(phase2()));
    expect(p.moves).toEqual(MOVES);
    expect([...(p.rebuild ?? [])].sort()).toEqual(['italian', 'london', 'queens-gambit', 'scotch', 'sicilian']);
    expect(Object.keys(p.games).sort()).toEqual(['bot-1', 'bot-2', 'lc1', 'lc2']);
    expect(p.goal).toBe(20);
    expect(p.lichess).toEqual({ username: 'DavidB', importedAt: T });
    for (const field of ['index', 'punishIndex', 'level', 'legacy']) expect(p).not.toHaveProperty(field);
  });

  it('an id no era knew never rejects the record or skips a game; a game without a level loads too', () => {
    const record = {
      ...threeLevel(),
      index: { italian: { u2000: [C] }, dutch: { all: [D] } },
      celebrated: { goalDay: null, mastered: { italian: ['u2000'] }, fullDay: null },
      games: { 'bot-1': game('u2000'), 'bot-2': game(undefined), 'bot-3': game('all') },
    };
    const p = parseProgress(JSON.stringify(record));
    expect(p.moves).toEqual(MOVES);
    expect([...(p.rebuild ?? [])].sort()).toEqual(['dutch', 'italian']);
    expect(Object.keys(p.games).sort()).toEqual(['bot-1', 'bot-2', 'bot-3']);
  });

  it('a one-tree record with an opening still to rebuild keeps it; its openings stay started', () => {
    let p = setOpeningIndex(emptyProgress(), 'italian', [A, B], [P1]);
    p = { ...p, rebuild: ['scotch'], celebrated: { ...p.celebrated, openings: ['italian'] } };
    const back = parseProgress(serializeProgress(p));
    expect(back).toEqual(p);
    expect(back.rebuild).toEqual(['scotch']);
    expect(isStarted(back, 'italian')).toBe(true);
  });

  it('an old tab writing its levels into a one-tree record: those openings are rebuilt too', () => {
    const p = setOpeningIndex(emptyProgress(), 'italian', [A]);
    const stored = { ...JSON.parse(serializeProgress(p)), index: { scotch: { '1400-1600': [D] } } };
    expect(parseProgress(JSON.stringify(stored)).rebuild).toEqual(['scotch']);
    expect(isStarted(parseProgress(JSON.stringify(stored)), 'italian')).toBe(true);
  });
});

describe('rebuilding an opening from its one tree', () => {
  const [K1, K2, K3, P] = ['p1|a2a3', 'p2|b2b3', 'p3|c2c3', 'pp|g1g5'];
  /** A six-level record naming the Italian and the Scotch; K1 and K2 Known, K3 Learning. */
  const old = (): Progress => {
    let p = parseProgress(JSON.stringify({ version: 1, moves: {}, index: { italian: { '1000-1200': [K1] }, scotch: { u1000: [K3] } } }));
    p = known(known(p, K1), K2);
    return recordReview(p, K3, true, day(5));
  };

  it("writes the opening's keys from its tree and clears its id; the opening is started with mastery at once", () => {
    const p = rebuildOpening(old(), 'italian', { moves: [K1, K2, K3], punishes: [P] });
    expect(p.rebuild).toEqual(['scotch']);
    expect(isStarted(p, 'italian')).toBe(true);
    expect(mastery(p, 'italian')).toEqual({ known: 2, total: 3 });
    expect(punishMastery(p, 'italian')).toEqual({ known: 0, total: 1 });
    expect(p.celebrated.openings, 'not all Known').toEqual([]);
  });

  it('marks the opening celebrated, silently, when it is already all Known', () => {
    const p = rebuildOpening(old(), 'italian', { moves: [K1, K2], punishes: [] });
    expect(p.celebrated.openings).toEqual(['italian']);
    expect(celebrateMastery(p), 'no stale toast').toBeNull();
  });

  it('never celebrates an opening with no moves of yours', () => {
    expect(rebuildOpening(old(), 'italian', { moves: [], punishes: [] }).celebrated.openings).toEqual([]);
  });

  it('an opening the app no longer has (null) is just removed', () => {
    const p = rebuildOpening(rebuildOpening(old(), 'italian', null), 'scotch', null);
    expect(p).not.toHaveProperty('rebuild');
    expect(p.openingIndex).toEqual({});
    expect(p.moves).toEqual(old().moves);
  });

  it('an opening practised before its rebuild ran never toasts; the rebuild then marks it celebrated quietly', () => {
    const p = setOpeningIndex(old(), 'italian', [K1, K2]);
    expect(p.rebuild).toContain('italian');
    expect(celebrateMastery(p), 'left to the pass').toBeNull();
    const rebuilt = rebuildOpening(p, 'italian', { moves: [K1, K2], punishes: [] });
    expect(rebuilt.celebrated.openings).toEqual(['italian']);
    expect(celebrateMastery(rebuilt)).toBeNull();
  });

  it('the last id leaves no rebuild field; the record round-trips', () => {
    const p = rebuildOpening(rebuildOpening(old(), 'italian', { moves: [K1], punishes: [] }), 'scotch', { moves: [K3], punishes: [] });
    expect(p).not.toHaveProperty('rebuild');
    expect(parseProgress(serializeProgress(p))).toEqual(p);
  });
});

describe('the record as written, for an older app still open in another tab', () => {
  const KEY = 'p1|a2a3';
  const game = { source: 'bot', playedAt: 5, openingId: 'italian', side: 'white', result: 'win', inBookPlies: 6, leftFirst: 'opponent', atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [], oobLoss: 30, oobBlunders: 0 } as GameSummary;
  const record = (): Progress => {
    let p = known(setOpeningIndex(emptyProgress(), 'italian', [KEY]), KEY);
    p = addGames(p, { 'bot-5': game });
    return celebrateMastery(p)!.progress;
  };

  it('keeps the old level fields present and empty, and each game at level "all"', () => {
    const out = JSON.parse(serializeProgress(record()));
    expect(out.index).toEqual({});
    expect(out.punishIndex).toEqual({});
    expect(out.celebrated.mastered).toEqual({});
    expect(out.games['bot-5'].bandId).toBe('all');
    expect(out.openingIndex).toEqual({ italian: { moves: [KEY], punishes: [] } });
    expect(out.celebrated.openings).toEqual(['italian']);
  });

  // 4c53035's six-level reader, as its validation rules stood (copied, not imported): a record it rejects starts it
  // fresh, and it would then save that fresh record over the account's.
  const SIX = ['u1000', '1000-1200', '1200-1400', '1400-1600', '1600-1800', '1800plus'];
  const isObj = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x);
  const isLevels = (x: unknown) => isObj(x) && Object.values(x).every((k) => Array.isArray(k) && k.every((s) => typeof s === 'string'));
  function sixLevelReads(text: string): { fresh: boolean; moves: number; games: number } {
    const x = JSON.parse(text);
    const fresh = { fresh: true, moves: 0, games: 0 };
    if (!isObj(x) || x.version !== 1) return fresh;
    const { moves, index, punishIndex = {}, celebrated = {}, games = {} } = x;
    if (!isObj(moves)) return fresh;
    if (!isObj(index) || !Object.values(index).every(isLevels)) return fresh;
    if (!isObj(punishIndex) || !Object.values(punishIndex).every(isLevels)) return fresh;
    if (!isObj(celebrated) || (celebrated.mastered !== undefined && !(isObj(celebrated.mastered) && Object.values(celebrated.mastered).every((l) => Array.isArray(l) && l.every((s) => typeof s === 'string'))))) return fresh;
    if (!isObj(games) || !Object.values(games).every((g) => isObj(g) && typeof g.bandId === 'string')) return fresh;
    return { fresh: false, moves: Object.keys(moves).length, games: Object.values(games).filter((g) => SIX.includes(g.bandId)).length };
  }

  it("is read, not rejected, by the six-level app's reader (it drops the games at 'all')", () => {
    expect(sixLevelReads(serializeProgress(record()))).toEqual({ fresh: false, moves: 1, games: 0 });
    expect(sixLevelReads(serializeProgress(emptyProgress()))).toEqual({ fresh: false, moves: 0, games: 0 });
  });

  it('without the compatibility fields, that reader would reject it (why they are kept)', () => {
    const { index: _i, ...noIndex } = JSON.parse(serializeProgress(record()));
    expect(sixLevelReads(JSON.stringify(noIndex)).fresh).toBe(true);
    const r = JSON.parse(serializeProgress(record()));
    delete r.games['bot-5'].bandId;
    expect(sixLevelReads(JSON.stringify(r)).fresh).toBe(true);
  });
});

describe('repairing inflated day tallies (a merge once doubled every day on each page load)', () => {
  const D0 = '2026-10-05';
  const D1 = '2026-10-06';
  /** 20 moves in Learning: 7 last reviewed on day 1 (two of them punishes), the rest on day 0. */
  const practised = (): Progress => {
    let p = emptyProgress();
    for (let i = 0; i < 13; i++) p = recordReview(p, `m${i}`, true, day(0));
    for (let i = 13; i < 18; i++) p = recordReview(p, `m${i}`, true, day(1));
    for (let i = 18; i < 20; i++) p = recordReview(p, `m${i}`, true, day(1), 'punish');
    return setOpeningIndex(p, 'italian', Array.from({ length: 18 }, (_, i) => `m${i}`), ['m18', 'm19']);
  };
  const withDay = (p: Progress, date: string, tally: Progress['days'][string]): Progress => ({ ...p, days: { ...p.days, [date]: tally } });

  it('leaves a healthy record alone (the very same object)', () => {
    const p = recordGame(practised(), day(1));
    expect(repairTallies(p)).toBe(p);
    expect(repairTallies(emptyProgress())).toEqual(emptyProgress());
  });

  it('leaves a long but possible day alone: 500 reviews, or ten for each of your moves', () => {
    const p = withDay(practised(), D1, { reviews: 500, goal: 20 });
    expect(repairTallies(p)).toBe(p);
    let many = practised();
    for (let i = 20; i < 80; i++) many = recordReview(many, `m${i}`, true, day(0));
    const busy = withDay(many, D1, { reviews: 800, goal: 20 }); // 80 moves: up to 800 is believed
    expect(repairTallies(busy)).toBe(busy);
    expect(repairTallies(withDay(many, D1, { reviews: 801, goal: 20 })).days[D1].reviews).toBe(20);
  });

  it('an impossible day is recounted from the moves last reviewed that day, and never below its goal: 45056 of 20 reads 20, still met', () => {
    const p = repairTallies(withDay(practised(), D1, { reviews: 45056, goal: 20 }));
    expect(p.days[D1]).toEqual({ reviews: 20, goal: 20 }); // 7 moves were last reviewed that day; the goal is the floor, since the day read as met and the true count is lost
    expect(todayTally(p, day(1))).toEqual({ reviews: 20, goal: 20, met: true });
    expect(dueTotal(p, day(1))).toBe(13); // moves are untouched
  });

  it('the recount stands when it is above the goal', () => {
    const p = repairTallies(withDay(practised(), D0, { reviews: 9000, goal: 10 }));
    expect(p.days[D0].reviews).toBe(13);
  });

  it('the streak survives: every repaired day still meets its goal', () => {
    let p = practised();
    p = withDay(p, '2026-10-04', { reviews: 2 ** 40, goal: 50 });
    p = withDay(p, D0, { reviews: 3 * 2 ** 30, goal: 30 });
    p = withDay(p, D1, { reviews: 45056, goal: 20 });
    expect(streak(p, day(1))).toBe(3);
    const repaired = repairTallies(p);
    expect(streak(repaired, day(1))).toBe(3);
    expect(repaired.days['2026-10-04'].reviews).toBe(50);
    expect(repaired.days[D0].reviews).toBe(30);
  });

  it('punishes and bot games are recounted too, and a day that had one keeps at least one (a full day stays full)', () => {
    const game = (playedAt: number): GameSummary => ({
      source: 'bot', playedAt, openingId: 'italian', side: 'white', result: 'win', inBookPlies: 6, leftFirst: 'opponent',
      atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [],
    });
    let p = addGames(practised(), { 'bot-1': game(day(1, 9)), 'bot-2': game(day(1, 10)), 'bot-3': game(day(0, 10)) });
    p = withDay(p, D1, { reviews: 45056, goal: 20, punishes: 8192, games: 8192 });
    p = withDay(p, D0, { reviews: 13, goal: 20, games: 4096 }); // only the games are impossible here
    p = withDay(p, '2026-10-03', { reviews: 2 ** 20, goal: 10, punishes: 2 ** 18, games: 2 ** 12 }); // nothing left to recount from
    const r = repairTallies(p);
    expect(r.days[D1]).toEqual({ reviews: 20, goal: 20, punishes: 2, games: 2 });
    expect(r.days[D0]).toEqual({ reviews: 13, goal: 20, games: 1 });
    expect(r.days['2026-10-03']).toEqual({ reviews: 10, goal: 10, punishes: 1, games: 1 });
  });

  it('a day that really holds more than 50 bot games is left alone', () => {
    const game = (playedAt: number): GameSummary => ({
      source: 'bot', playedAt, openingId: 'italian', side: 'white', result: 'win', inBookPlies: 6, leftFirst: 'opponent',
      atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [],
    });
    const games = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`bot-${i}`, game(day(1, 9, i))]));
    const p = withDay(addGames(practised(), games), D1, { reviews: 7, goal: 20, punishes: 2, games: 60 });
    expect(repairTallies(p)).toBe(p);
  });

  it('is idempotent, and a stored record is repaired as it is read', () => {
    const p = withDay(practised(), D1, { reviews: 45056, goal: 20, punishes: 4096 });
    const once = repairTallies(p);
    expect(repairTallies(once)).toBe(once);
    expect(parseProgress(serializeProgress(p)).days[D1]).toEqual(once.days[D1]);
  });
});

describe('the chapter you picked (practice-chapters: a stored-format addition, still version 1)', () => {
  const at = new Date(2026, 9, 5, 10).getTime();

  it('none picked on a fresh record; a pick is per opening and the latest stands', () => {
    expect(chosenChapter(emptyProgress(), 'italian')).toBe(null);
    let p = setChapter(emptyProgress(), 'italian', 'f8c5', at);
    p = setChapter(p, 'sicilian', 'g1f3', at);
    p = setChapter(p, 'italian', 'h7h6', at + 1);
    expect(chosenChapter(p, 'italian')).toBe('h7h6');
    expect(chosenChapter(p, 'sicilian')).toBe('g1f3');
    expect(chosenChapter(p, 'scotch')).toBe(null);
  });

  it('reads back what was written', () => {
    const p = setChapter(emptyProgress(), 'italian', 'f8c5', at);
    expect(parseProgress(serializeProgress(p))).toEqual(p);
  });

  it('an older record without the field loads with none picked, and no field is added', () => {
    const p = parseProgress(JSON.stringify({ version: 1, moves: {} }));
    expect(chosenChapter(p, 'italian')).toBe(null);
    expect(Object.hasOwn(p, 'chapters')).toBe(false);
  });

  it('a damaged field is dropped, picks and all, and the rest of the record stands', () => {
    const good = setOpeningIndex(emptyProgress(), 'italian', ['k']);
    for (const chapters of ['x', { italian: 'f8c5' }, { italian: { id: 3, at } }, { italian: { id: 'f8c5' } }]) {
      const p = parseProgress(JSON.stringify({ ...good, chapters }));
      expect(chosenChapter(p, 'italian')).toBe(null);
      expect(p.openingIndex).toEqual(good.openingIndex);
    }
  });
});
