/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import type { BandId } from '../openings';
import { punishKeys, yourMoveKeys } from '../tree/annotations';
import type { OpeningTree } from '../tree/types';
import { mergeProgress } from './merge';
import { heldOpenings, resolveLegacy } from './migrate';
import { celebrateMastery, emptyProgress, isStarted, mapLegacyGame, mastery, parseProgress, punishMastery, serializeProgress, setLevel } from './progress';
import type { GameSummary, Progress } from './progress';

// Auto-level ticket 06 (spec "Phase 2", carry-over; ADR 0007): a phase-1 record read by the six-level app.

const treeOf = (id: string) => JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;
const ITALIAN = treeOf('italian');
const SICILIAN = treeOf('sicilian');
const TREES = { italian: ITALIAN, sicilian: SICILIAN };
const bandOf = (tree: OpeningTree, id: BandId) => tree.bands.find((b) => b.bandId === id)!;
const keysAt = (tree: OpeningTree, id: BandId) => yourMoveKeys(tree, bandOf(tree, id));

const NOW = new Date(2026, 10, 12, 12).getTime();
const known = { state: 'known', clean: 3, due: '2026-12-01', last: NOW - 86_400_000 };
const learning = { state: 'learning', clean: 1, due: '2026-11-13', last: NOW - 86_400_000 };

/** A bot game as phase 1 stored it, at `bandId`. */
const botGame = (bandId: string, playedAt = NOW - 1000) => ({
  source: 'bot',
  playedAt,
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
});

/**
 * A phase-1 record: the Italian at Under 1400 (its moves at 1000–1200 and 1200–1400 Known, so wherever it
 * maps they count) and at 1400–1800, the Sicilian at Under 1400 with a punish, 1800+ (unchanged id), a set level
 * Under 1400, a cached Auto 1400–1800, bot games at both old levels and mastered flags at the old levels.
 */
function phase1(): Record<string, unknown> {
  const low = [...new Set([...keysAt(ITALIAN, '1000-1200'), ...keysAt(ITALIAN, '1200-1400')])];
  const mid = keysAt(ITALIAN, '1400-1600').filter((k) => !low.includes(k)).slice(0, 2);
  const moves: Record<string, unknown> = {};
  for (const k of low) moves[k] = known;
  for (const k of mid) moves[k] = learning;
  moves['old|e2e4'] = known; // a move no new tree teaches: kept, counted nowhere
  return {
    version: 1,
    moves,
    index: {
      italian: { u1400: [...low, 'old|e2e4'], '1400-1800': mid, '1800plus': ['top|a2a3'] },
      sicilian: { u1400: ['sic|e7e5'] },
    },
    punishIndex: { sicilian: { u1400: ['pun|x'] } },
    days: {},
    goal: 20,
    celebrated: { goalDay: null, mastered: { italian: ['u1400', '1800plus'] }, fullDay: null },
    lichess: null,
    chesscom: null,
    games: { 'bot-1': botGame('u1400', NOW - 2000), 'bot-2': botGame('1400-1800', NOW - 1000) },
    level: { set: 'u1400', setAt: NOW - 5000, auto: '1400-1800' },
  };
}

const read = (r = phase1()) => parseProgress(JSON.stringify(r));

describe('reading a phase-1 record', () => {
  it('keeps every move, holds the old levels aside, and rejects nothing', () => {
    const r = phase1();
    const p = read(r);
    expect(p.moves).toEqual(r.moves);
    expect(p.index).toEqual({ italian: { '1800plus': ['top|a2a3'] }, sicilian: {} });
    expect(p.punishIndex).toEqual({ sicilian: {} });
    expect(p.legacy).toEqual({
      index: { italian: { u1400: (r.index as any).italian.u1400, '1400-1800': (r.index as any).italian['1400-1800'] }, sicilian: { u1400: ['sic|e7e5'] } },
      punishIndex: { sicilian: { u1400: ['pun|x'] } },
      set: 'u1400',
    });
    expect(heldOpenings(p)).toEqual(['italian', 'sicilian']);
  });

  it('reads the set level as Auto until the pass (keeping when), and drops the old Auto cache', () => {
    expect(read().level).toEqual({ set: null, setAt: NOW - 5000, auto: null });
  });

  it("maps bot games' level to the old level's fallback, and drops the old celebrations", () => {
    const p = read();
    expect(p.games['bot-1'].bandId).toBe('1000-1200');
    expect(p.games['bot-2'].bandId).toBe('1400-1600');
    expect(p.celebrated.mastered).toEqual({ italian: ['1800plus'] });
  });

  it('round-trips the holding field, and a record without old levels has none', () => {
    const p = read();
    expect(parseProgress(serializeProgress(p))).toEqual(p);
    expect(emptyProgress().legacy).toBeUndefined();
    const fresh = parseProgress(serializeProgress(emptyProgress()));
    expect(fresh.legacy).toBeUndefined();
    expect(fresh).toEqual(emptyProgress());
  });

  it('a damaged holding field reads as none; the rest survives', () => {
    const r = { ...phase1(), legacy: 'junk' };
    expect(read(r).legacy?.index.italian?.u1400).toBeDefined();
    const r2 = { ...phase1(), index: {}, punishIndex: {}, level: {}, legacy: { index: { italian: { u1400: [7] } } } };
    expect(read(r2).legacy).toBeUndefined();
  });
});

describe('mapLegacyGame (an account bot-game row as read)', () => {
  it("maps an old level to its fallback and leaves a current one alone", () => {
    const old = botGame('u1400') as GameSummary;
    expect(mapLegacyGame(old)).toEqual({ ...old, bandId: '1000-1200' });
    expect(mapLegacyGame(botGame('1400-1800') as GameSummary).bandId).toBe('1400-1600');
    const now = botGame('1600-1800') as GameSummary;
    expect(mapLegacyGame(now)).toBe(now);
  });
});

describe('the one-time pass (resolveLegacy), once your Auto level is known', () => {
  it('with Auto 1200–1400: Under 1400 maps to 1200–1400, 1400–1800 to 1400–1600; the indexes come from the trees', () => {
    const p = resolveLegacy(read(), '1200-1400', TREES);
    expect(p.legacy).toBeUndefined();
    expect(p.index.italian['1200-1400']).toEqual(keysAt(ITALIAN, '1200-1400'));
    expect(p.index.italian['1400-1600']).toEqual(keysAt(ITALIAN, '1400-1600'));
    expect(p.index.italian['1800plus']).toEqual(['top|a2a3']);
    expect(p.index.sicilian['1200-1400']).toEqual(keysAt(SICILIAN, '1200-1400'));
    expect(p.punishIndex.italian['1200-1400']).toEqual(punishKeys(bandOf(ITALIAN, '1200-1400')));
    expect(p.punishIndex.sicilian['1200-1400']).toEqual(punishKeys(bandOf(SICILIAN, '1200-1400')));
    expect(isStarted(p, 'italian', '1000-1200')).toBe(false);
    expect(p.level.set).toBe('1200-1400');
    expect(p.level.setAt).toBe(NOW - 5000);
  });

  it('with Auto 1600–1800: Under 1400 maps to 1000–1200, 1400–1800 to 1600–1800', () => {
    const p = resolveLegacy(read(), '1600-1800', TREES);
    expect(Object.keys(p.index.italian).sort()).toEqual(['1000-1200', '1600-1800', '1800plus']);
    expect(p.index.italian['1000-1200']).toEqual(keysAt(ITALIAN, '1000-1200'));
    expect(p.level.set).toBe('1000-1200');
  });

  it('mastery at the mapped level counts the carried-over Known moves at once', () => {
    const p = resolveLegacy(read(), '1200-1400', TREES);
    const total = keysAt(ITALIAN, '1200-1400').length;
    expect(mastery(p, 'italian', '1200-1400')).toEqual({ known: total, total });
    // A move Known at Under 1400 is Known wherever the same move is taught: the shared ones count at 1400–1600 too.
    const mid = keysAt(ITALIAN, '1400-1600');
    expect(mastery(p, 'italian', '1400-1600')).toEqual({ known: mid.filter((k) => p.moves[k]?.state === 'known').length, total: mid.length });
    expect(mastery(p, 'italian', '1400-1600').known).toBeLessThan(mid.length);
    expect(punishMastery(p, 'italian', '1200-1400').known).toBe(
      punishKeys(bandOf(ITALIAN, '1200-1400')).filter((k) => p.moves[k]?.state === 'known').length,
    );
  });

  it('marks a mapped level celebrated when it is already all Known (no stale toast), and only then', () => {
    const p = resolveLegacy(read(), '1200-1400', TREES);
    expect(p.celebrated.mastered.italian).toContain('1200-1400');
    expect(p.celebrated.mastered.italian).not.toContain('1400-1600');
    const toast = celebrateMastery(p);
    expect(toast?.levels.some((l) => l.openingId === 'italian' && l.bandId === '1200-1400') ?? false).toBe(false);
  });

  it('drops a held opening that has no tree, and a set level resolves even with no indexes held', () => {
    const p = resolveLegacy(read(), '1200-1400', { italian: ITALIAN });
    expect(p.index.sicilian).toEqual({});
    expect(p.legacy).toBeUndefined();
    const only = parseProgress(JSON.stringify({ version: 1, moves: {}, index: {}, days: {}, goal: 20, level: { set: '1400-1800', setAt: 9, auto: null } }));
    expect(only.legacy).toEqual({ index: {}, punishIndex: {}, set: '1400-1800' });
    expect(heldOpenings(only)).toEqual([]);
    expect(resolveLegacy(only, '1000-1200', {}).level).toEqual({ set: '1400-1600', setAt: 9, auto: null });
  });

  it('a level you choose before the pass supersedes the held set level (Auto included), and survives a reload', () => {
    for (const choice of ['1600-1800', null] as const) {
      const chosen = setLevel(read(), choice, NOW);
      expect(chosen.legacy?.set ?? null).toBeNull();
      expect(chosen.legacy?.index.italian).toBeDefined();
      const again = parseProgress(serializeProgress(chosen));
      expect(resolveLegacy(again, '1200-1400', TREES).level).toEqual({ set: choice, setAt: NOW, auto: null });
    }
  });

  it('changes nothing on a record with nothing held', () => {
    const p = emptyProgress();
    expect(resolveLegacy(p, '1000-1200', TREES)).toBe(p);
  });
});

describe('merging a held record', () => {
  it('unions the holding field like the index', () => {
    const local = read();
    const remote = parseProgress(
      JSON.stringify({ version: 1, moves: {}, index: { italian: { u1400: ['r|1'] }, scotch: { '1400-1800': ['s|1'] } }, days: {}, goal: 20 }),
    );
    const merged = mergeProgress(local, remote);
    expect(merged.legacy?.index.italian?.u1400).toEqual(['r|1', ...(local.legacy!.index.italian!.u1400 as string[])]);
    expect(merged.legacy?.index.scotch).toEqual({ '1400-1800': ['s|1'] });
    expect(merged.legacy?.punishIndex).toEqual({ sicilian: { u1400: ['pun|x'] } });
  });

  it('takes the held set level from the record whose level wins (the later setAt)', () => {
    const local = read(); // set u1400 held, setAt NOW - 5000
    const later: Progress = { ...emptyProgress(), level: { set: '1800plus', setAt: NOW, auto: null } };
    expect(mergeProgress(local, later).legacy?.set ?? null).toBeNull();
    expect(mergeProgress(local, later).level.set).toBe('1800plus');
    const earlier: Progress = { ...emptyProgress(), level: { set: '1800plus', setAt: NOW - 9000, auto: null } };
    expect(mergeProgress(local, earlier).legacy?.set).toBe('u1400');
    expect(mergeProgress(local, earlier).level.set).toBeNull();
  });

  it('two records with nothing held merge to none', () => {
    expect(mergeProgress(emptyProgress(), emptyProgress()).legacy).toBeUndefined();
  });
});
