import { describe, it, expect } from 'vitest';
import { gamesHash, learnHash, openingsHash, parseRoute, startHash } from './route';
import type { Route } from './route';

// multi-opening spec §4.3: strip one leading '#', then one leading '/', then lowercase. Rules in order,
// exact segments only (so a trailing slash → landing):
//   ''                → landing
//   'openings'        → openings, side White
//   'openings/black'  → openings, side Black (black-side spec "Gallery": the side lives in the URL)
//   'italian'         → learn italian (alias)
//   'learn/<[a-z-]+>' → learn <id>
//   'progress'        → progress (progress spec: `#/progress`)
//   anything else     → landing

const LANDING: Route = { name: 'landing' };
const OPENINGS: Route = { name: 'openings', side: 'white' };
const OPENINGS_BLACK: Route = { name: 'openings', side: 'black' };
const PROGRESS: Route = { name: 'progress' };
const learn = (openingId: string): Route => ({ name: 'learn', openingId });

describe('parseRoute', () => {
  describe('landing (empty remainder)', () => {
    it.each(['', '#', '#/', '/'])('parseRoute(%j) → landing', (hash) => {
      expect(parseRoute(hash)).toStrictEqual(LANDING);
    });
  });

  describe("'openings'", () => {
    it.each(['#/openings', '#openings', '#/Openings', '#/OPENINGS', '/openings', 'openings'])(
      'parseRoute(%j) → openings',
      (hash) => {
        expect(parseRoute(hash)).toStrictEqual(OPENINGS);
      },
    );
  });

  describe("'openings/black'", () => {
    it.each([
      '#/openings/black',
      '#openings/black',
      '#/Openings/Black',
      '#/OPENINGS/BLACK',
      '/openings/black',
      'openings/black',
    ])('parseRoute(%j) → openings as Black', (hash) => {
      expect(parseRoute(hash)).toStrictEqual(OPENINGS_BLACK);
    });
  });

  describe('openingsHash', () => {
    it('White is #/openings and Black is #/openings/black', () => {
      expect(openingsHash('white')).toBe('#/openings');
      expect(openingsHash('black')).toBe('#/openings/black');
    });

    it.each(['white', 'black'] as const)('parseRoute(openingsHash(%j)) is the gallery on that side', (side) => {
      expect(parseRoute(openingsHash(side))).toStrictEqual({ name: 'openings', side });
    });
  });

  describe("'italian' alias → learn italian", () => {
    it.each(['#/italian', '#italian', '#/Italian', '#/ITALIAN', '/italian', 'italian'])(
      'parseRoute(%j) → learn italian',
      (hash) => {
        expect(parseRoute(hash)).toStrictEqual(learn('italian'));
      },
    );

    it('the alias and #/learn/italian parse to equal routes', () => {
      expect(parseRoute('#/italian')).toStrictEqual(parseRoute('#/learn/italian'));
    });
  });

  describe("'games' → the games page", () => {
    it.each(['#/games', '#games', '/games'])('parseRoute(%j)', (hash) => {
      expect(parseRoute(hash)).toStrictEqual({ name: 'games', query: '' });
    });

    it('keeps the filters\' query, and gamesHash writes it', () => {
      expect(parseRoute('#/games?range=1y&side=black')).toStrictEqual({ name: 'games', query: 'range=1y&side=black' });
      expect(gamesHash('range=1y')).toBe('#/games?range=1y');
      expect(gamesHash('')).toBe('#/games');
    });
  });

  // ui-ux ticket 18: the first run, one step at a time, keyed by the query so Back goes between the steps.
  describe("'start' → the first run", () => {
    it.each(['#/start', '#start', '/start', '#/Start', '#/start?', '#/start?side=', '#/start?side=red'])('parseRoute(%j) is its side step', (hash) => {
      expect(parseRoute(hash)).toStrictEqual({ name: 'start' });
    });

    it.each(['white', 'black'] as const)("'start?side=%s' is that side's openings, and startHash writes it", (side) => {
      expect(parseRoute(`#/start?side=${side}`)).toStrictEqual({ name: 'start', side });
      expect(parseRoute(`#/Start?Side=${side.toUpperCase()}`)).toStrictEqual({ name: 'start', side });
      expect(parseRoute(startHash(side))).toStrictEqual({ name: 'start', side });
    });

    it('startHash without a side is the side step', () => {
      expect(startHash()).toBe('#/start');
      expect(startHash('black')).toBe('#/start?side=black');
      expect(parseRoute(startHash())).toStrictEqual({ name: 'start' });
    });

    it.each(['#/start/', '#/start/black', '#/starts'])('parseRoute(%j) → landing (exact segments only)', (hash) => {
      expect(parseRoute(hash)).toStrictEqual(LANDING);
    });
  });

  describe("'profile' → the profile page", () => {
    it.each(['#/profile', '#profile', '/profile', '#/Profile'])('parseRoute(%j)', (hash) => {
      expect(parseRoute(hash)).toStrictEqual({ name: 'profile' });
    });
  });

  describe("'credits' → the credits page (ui-ux 3.7)", () => {
    it.each(['#/credits', '#credits', '/credits', '#/Credits'])('parseRoute(%j)', (hash) => {
      expect(parseRoute(hash)).toStrictEqual({ name: 'credits' });
    });

    it.each(['#/credits/', '#/credit', '#/credits/pieces'])('parseRoute(%j) → landing (exact segment only)', (hash) => {
      expect(parseRoute(hash)).toStrictEqual(LANDING);
    });
  });

  describe("'learn/<id>?node=<id>' opens on a line (a hotspot's link)", () => {
    it('parses the node, and learnHash writes it', () => {
      expect(parseRoute('#/learn/italian?node=g8f6.f3g5')).toStrictEqual({ name: 'learn', openingId: 'italian', node: 'g8f6.f3g5' });
      expect(parseRoute(learnHash('italian', { node: 'g8f6' }))).toStrictEqual({ name: 'learn', openingId: 'italian', node: 'g8f6' });
      expect(learnHash('italian', { node: 'g8f6' })).toBe('#/learn/italian?node=g8f6');
      expect(learnHash('sicilian')).toBe('#/learn/sicilian');
    });

    it.each(['u1400', '1800plus', '1000-1200', 'elite', ''])("an old link's band=%j is parsed and ignored", (band) => {
      expect(parseRoute(`#/learn/italian?node=g8f6.f3g5&band=${band}`)).toStrictEqual({ name: 'learn', openingId: 'italian', node: 'g8f6.f3g5' });
      expect(parseRoute(`#/learn/italian?band=${band}`)).toStrictEqual(learn('italian'));
      expect(parseRoute(`#/learn/italian?band=${band}&mode=practice`)).toStrictEqual({ name: 'learn', openingId: 'italian', mode: 'practice' });
    });

    it('an empty query keeps the plain route equal to the alias', () => {
      expect(parseRoute('#/learn/italian?')).toStrictEqual(learn('italian'));
    });
  });

  describe("'learn/<id>?mode=practice' opens the study app in Practice (a Practise link)", () => {
    it('parses the mode alone and beside a node, and learnHash writes it', () => {
      expect(parseRoute('#/learn/sicilian?mode=practice')).toStrictEqual({ name: 'learn', openingId: 'sicilian', mode: 'practice' });
      expect(learnHash('sicilian', undefined, 'practice')).toBe('#/learn/sicilian?mode=practice');
      expect(parseRoute(learnHash('italian', { node: 'g8f6' }, 'practice'))).toStrictEqual({
        name: 'learn',
        openingId: 'italian',
        node: 'g8f6',
        mode: 'practice',
      });
    });

    it('ignores any other mode, so URLs without it parse exactly as before', () => {
      expect(parseRoute('#/learn/italian?mode=explore')).toStrictEqual(learn('italian'));
      expect(parseRoute('#/learn/italian?mode=')).toStrictEqual(learn('italian'));
    });
  });

  describe("'learn/<id>' with <id> matching [a-z-]+", () => {
    it.each([
      ['#/learn/italian', 'italian'],
      ['#/learn/ruy-lopez', 'ruy-lopez'],
      ['#/learn/scotch', 'scotch'],
      ['#/learn/london', 'london'],
      ['#/learn/queens-gambit', 'queens-gambit'],
      ['#learn/london', 'london'],
      ['/learn/scotch', 'scotch'],
      ['learn/scotch', 'scotch'],
      // Lowercased before matching, and the id comes out lowercased.
      ['#/LEARN/Ruy-Lopez', 'ruy-lopez'],
      ['#/Learn/QUEENS-GAMBIT', 'queens-gambit'],
      // parseRoute does not validate against OPENINGS/AVAILABLE — Root renders <NotFound/> for these.
      ['#/learn/nope', 'nope'],
      ['#/learn/x', 'x'],
    ] as const)('parseRoute(%j) → learn %j', (hash, id) => {
      expect(parseRoute(hash)).toStrictEqual(learn(id));
    });
  });

  describe("'progress'", () => {
    it.each(['#/progress', '#progress', '#/Progress', '#/PROGRESS', '/progress', 'progress'])(
      'parseRoute(%j) → progress',
      (hash) => {
        expect(parseRoute(hash)).toStrictEqual(PROGRESS);
      },
    );
  });

  describe('anything else → landing', () => {
    it.each([
      // trailing slash: exact segments only
      '#/italian/',
      '#/openings/',
      '#/learn/italian/',
      '#/learn/ruy-lopez/',
      // missing or empty id
      '#/learn',
      '#/learn/',
      // id outside [a-z-]+
      '#/learn/ruy_lopez',
      '#/learn/ruy lopez',
      '#/learn/london2',
      '#/learn/italian.json',
      "#/learn/queen's-gambit",
      // extra segments
      '#/learn/italian/extra',
      '#/learn/a/b',
      '#/openings/italian',
      // the gallery's side: only '/black' (White is plain '#/openings'), exact segments only
      '#/openings/white',
      '#/openings/black/',
      '#/openings/black/italian',
      '#/openings/blacks',
      '#//openings/black',
      // only ONE leading '#' and ONE leading '/' are stripped
      '##/italian',
      '#//italian',
      '#//openings',
      '#//learn/italian',
      // unknown or partial words
      '#/nope',
      '#/italia',
      '#/italians',
      '#/opening',
      '#/learning/italian',
      '#/ruy-lopez',
      // progress: exact segment only
      '#/progress/',
      '#/progresss',
      '#/progress/italian',
      '#//progress',
      // surrounding whitespace is not trimmed
      '#/italian ',
      '#/ italian',
    ])('parseRoute(%j) → landing', (hash) => {
      expect(parseRoute(hash)).toStrictEqual(LANDING);
    });
  });

  it('returns only the route fields (no extra keys)', () => {
    expect(Object.keys(parseRoute('#/learn/london')).sort()).toEqual(['name', 'openingId']);
    expect(Object.keys(parseRoute('#/openings')).sort()).toEqual(['name', 'side']);
    expect(Object.keys(parseRoute('#/openings/black')).sort()).toEqual(['name', 'side']);
    expect(Object.keys(parseRoute(''))).toEqual(['name']);
    expect(Object.keys(parseRoute('#/progress'))).toEqual(['name']);
  });
});
