import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { createCachedGet, createHttpExplorer, explorerUrl } from './explorer-http';
import type { BodyReader, CachedGetOptions, HttpExplorerOptions } from './explorer-http';

// ---------------------------------------------------------------------------
// Fake contract (spec §4.4)
// ---------------------------------------------------------------------------

const TOKEN = 'lip_TESTsecretTOKEN_9f8e7d';
const SPEEDS = ['blitz', 'rapid', 'classical'];
const PLAY = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
const RATINGS = [1400, 1600];

const BODY = {
  white: 400,
  draws: 250,
  black: 350,
  moves: [
    {
      uci: 'f8c5',
      san: 'Bc5',
      averageRating: 1512,
      white: 130,
      draws: 70,
      black: 130,
      game: null,
      opening: { eco: 'C50', name: 'Italian Game: Giuoco Piano' },
    },
  ],
  recentGames: [],
  topGames: [],
  opening: { eco: 'C50', name: 'Italian Game' },
};

const NGINX_401 =
  '<html>\r\n<head><title>401 Authorization Required</title></head>\r\n<body>\r\n' +
  '<center><h1>401 Authorization Required</h1></center>\r\n<hr><center>nginx</center>\r\n</body>\r\n</html>\r\n';

type FakeReply = { status: number; body?: string } | { reject: Error };
type FetchInit = { headers: Record<string, string> };

/**
 * Clock: t starts at 0; now = () => t; sleep pushes to `sleeps` and advances t.
 * fetch records (url, init) and returns new Response(body, { status }) from the queue.
 * `latencyMs` advances the clock inside fetch (simulates the request taking time).
 */
function harness(replies: FakeReply[], opts: Partial<HttpExplorerOptions> = {}, latencyMs = 0) {
  let t = 0;
  const sleeps: number[] = [];
  const fetches: { url: string; init: FetchInit }[] = [];
  const requests: { play: string[]; cached: boolean }[] = [];
  const queue = [...replies];
  const client = createHttpExplorer({
    token: TOKEN,
    speeds: SPEEDS,
    now: () => t,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      t += ms;
    },
    fetch: async (url: string, init: FetchInit) => {
      fetches.push({ url, init });
      t += latencyMs;
      const r = queue.shift();
      if (!r) throw new Error('test fake: unexpected extra fetch');
      if ('reject' in r) throw r.reject;
      return new Response(r.body ?? JSON.stringify(BODY), { status: r.status });
    },
    onRequest: (info) => {
      requests.push({ play: [...info.play], cached: info.cached });
    },
    ...opts,
  });
  return {
    client,
    sleeps,
    fetches,
    requests,
    tick: (ms: number) => {
      t += ms;
    },
  };
}

const ok = (body: unknown = BODY): FakeReply => ({ status: 200, body: JSON.stringify(body) });

async function rejection(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error('expected the promise to reject');
}

const tmpDirs: string[] = [];
function tempCacheDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'explorer-'));
  tmpDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const sha1 = (s: string) => createHash('sha1').update(s).digest('hex');
const cacheFile = (dir: string, play: string[], ratings: number[], speeds = SPEEDS) =>
  path.join(dir, `${sha1(explorerUrl(play, ratings, speeds))}.json`);

// ---------------------------------------------------------------------------
// explorerUrl
// ---------------------------------------------------------------------------

describe('explorerUrl', () => {
  it('targets https://explorer.lichess.org/lichess with exactly the spec query params', () => {
    const u = new URL(explorerUrl(['e2e4', 'e7e5'], [1400, 1600], ['blitz', 'rapid', 'classical']));

    expect(`${u.origin}${u.pathname}`).toBe('https://explorer.lichess.org/lichess');
    const p = u.searchParams;
    expect(p.get('variant')).toBe('standard');
    expect(p.get('speeds')).toBe('blitz,rapid,classical');
    expect(p.get('ratings')).toBe('1400,1600');
    expect(p.get('moves')).toBe('12');
    expect(p.get('topGames')).toBe('0');
    expect(p.get('recentGames')).toBe('0');
    expect(p.get('play')).toBe('e2e4,e7e5');
    expect([...p.keys()].sort()).toEqual(
      ['moves', 'play', 'ratings', 'recentGames', 'speeds', 'topGames', 'variant'].sort(),
    );
  });

  it('joins every list it is given (single-element lists, 4 rating buckets, rating 0)', () => {
    const p = new URL(explorerUrl([...PLAY, 'e8g8'], [0, 1000, 1200], ['rapid'])).searchParams;
    expect(p.get('play')).toBe('e2e4,e7e5,g1f3,b8c6,f1c4,e8g8');
    expect(p.get('ratings')).toBe('0,1000,1200');
    expect(p.get('speeds')).toBe('rapid');

    const q = new URL(explorerUrl(PLAY, [1800, 2000, 2200, 2500], SPEEDS)).searchParams;
    expect(q.get('ratings')).toBe('1800,2000,2200,2500');
  });
});

// ---------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------

describe('createHttpExplorer: request', () => {
  it('fetches the explorer URL for (play, ratings, speeds) with bearer auth + JSON accept, and returns the parsed body', async () => {
    const h = harness([ok()]);

    const pos = await h.client.position(PLAY, RATINGS);

    expect(pos).toEqual(BODY);
    expect(h.fetches).toHaveLength(1);
    const p = new URL(h.fetches[0].url).searchParams;
    expect(p.get('variant')).toBe('standard');
    expect(p.get('speeds')).toBe('blitz,rapid,classical');
    expect(p.get('ratings')).toBe('1400,1600');
    expect(p.get('moves')).toBe('12');
    expect(p.get('topGames')).toBe('0');
    expect(p.get('recentGames')).toBe('0');
    expect(p.get('play')).toBe('e2e4,e7e5,g1f3,b8c6,f1c4');
    expect(h.fetches[0].init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h.fetches[0].init.headers.Accept).toBe('application/json');
    expect(h.sleeps).toEqual([]); // the first request is never throttled
    expect(h.requests).toEqual([{ play: PLAY, cached: false }]);
    expect(JSON.stringify(h.requests)).not.toContain(TOKEN);
  });

  it('uses the speeds from the options', async () => {
    const h = harness([ok()], { speeds: ['rapid', 'classical'] });

    await h.client.position(PLAY, RATINGS);

    expect(new URL(h.fetches[0].url).searchParams.get('speeds')).toBe('rapid,classical');
  });
});

// ---------------------------------------------------------------------------
// 401
// ---------------------------------------------------------------------------

describe('createHttpExplorer: 401', () => {
  it('an nginx HTML 401 rejects with an Error naming LICHESS_API_KEY that does not contain the token; no retry', async () => {
    const h = harness([{ status: 401, body: NGINX_401 }]);

    const err = await rejection(h.client.position(PLAY, RATINGS));

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain('LICHESS_API_KEY');
    expect(err.message).not.toContain(TOKEN);
    expect(h.fetches).toHaveLength(1);
    expect(h.sleeps).toEqual([]);
    expect(h.requests).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 429
// ---------------------------------------------------------------------------

describe('createHttpExplorer: 429', () => {
  it('one 429 then 200: sleeps [61000] (no extra throttle sleep) and resolves', async () => {
    const h = harness([{ status: 429, body: '' }, ok()]);

    const pos = await h.client.position(PLAY, RATINGS);

    expect(pos).toEqual(BODY);
    expect(h.sleeps).toEqual([61000]);
    expect(h.fetches).toHaveLength(2);
    expect(h.fetches[1].url).toBe(h.fetches[0].url);
    expect(h.fetches[1].init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h.requests).toEqual([{ play: PLAY, cached: false }]);
  });

  it('five 429s: 5 fetches, 4 retry sleeps of 61000, then a "rate limited" error (no final sleep)', async () => {
    const h = harness(Array.from({ length: 5 }, () => ({ status: 429, body: '' })));

    const err = await rejection(h.client.position(PLAY, RATINGS));

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain('rate limited');
    expect(err.message).not.toContain(TOKEN);
    expect(h.fetches).toHaveLength(5);
    expect(h.sleeps).toEqual([61000, 61000, 61000, 61000]);
    expect(h.requests).toEqual([]);
  });

  it('honours maxAttempts and retryWaitMs, and retries also go through the throttle', async () => {
    // retryWaitMs 1000 < minIntervalMs 3100, so each retry also waits 3100 - 1000 = 2100.
    const h = harness([{ status: 429, body: '' }, { status: 429, body: '' }, ok()], {
      maxAttempts: 3,
      retryWaitMs: 1000,
    });

    const pos = await h.client.position(PLAY, RATINGS);

    expect(pos).toEqual(BODY);
    expect(h.fetches).toHaveLength(3);
    expect(h.sleeps).toEqual([1000, 2100, 1000, 2100]);
  });

  it('maxAttempts 1: a single 429 throws "rate limited" without sleeping', async () => {
    const h = harness([{ status: 429, body: '' }], { maxAttempts: 1 });

    const err = await rejection(h.client.position(PLAY, RATINGS));

    expect(err.message).toContain('rate limited');
    expect(h.fetches).toHaveLength(1);
    expect(h.sleeps).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Throttle
// ---------------------------------------------------------------------------

describe('createHttpExplorer: throttle', () => {
  it('two back-to-back calls with no clock advance: sleeps [3100]', async () => {
    const h = harness([ok(), ok()]);

    await h.client.position(PLAY, RATINGS);
    await h.client.position([...PLAY, 'f8c5'], RATINGS);

    expect(h.sleeps).toEqual([3100]);
    expect(h.fetches).toHaveLength(2);
  });

  it('with t += 1000 between the calls: sleeps [2100]', async () => {
    const h = harness([ok(), ok()]);

    await h.client.position(PLAY, RATINGS);
    h.tick(1000);
    await h.client.position([...PLAY, 'f8c5'], RATINGS);

    expect(h.sleeps).toEqual([2100]);
  });

  it('no sleep at all once minIntervalMs has elapsed (exactly 3100, or more)', async () => {
    const h = harness([ok(), ok(), ok()]);

    await h.client.position(PLAY, RATINGS);
    h.tick(3100); // wait = 0, which is not > 0
    await h.client.position([...PLAY, 'f8c5'], RATINGS);
    h.tick(10_000);
    await h.client.position([...PLAY, 'g8f6'], RATINGS);

    expect(h.sleeps).toEqual([]);
    expect(h.fetches).toHaveLength(3);
  });

  it('measures from the start of the previous request, not its end', async () => {
    // Each fetch takes 1000ms of fake time: the first starts at t=0 and ends at t=1000.
    const h = harness([ok(), ok()], {}, 1000);

    await h.client.position(PLAY, RATINGS);
    await h.client.position([...PLAY, 'f8c5'], RATINGS);

    expect(h.sleeps).toEqual([2100]);
  });

  it('honours a custom minIntervalMs', async () => {
    const h = harness([ok(), ok()], { minIntervalMs: 500 });

    await h.client.position(PLAY, RATINGS);
    await h.client.position([...PLAY, 'f8c5'], RATINGS);

    expect(h.sleeps).toEqual([500]);
  });

  it('without a cacheDir nothing is cached: the same position is fetched (and throttled) twice', async () => {
    const h = harness([ok(), ok()]);

    await h.client.position(PLAY, RATINGS);
    await h.client.position(PLAY, RATINGS);

    expect(h.fetches).toHaveLength(2);
    expect(h.sleeps).toEqual([3100]);
    expect(h.requests).toEqual([
      { play: PLAY, cached: false },
      { play: PLAY, cached: false },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

describe('createHttpExplorer: cache', () => {
  it('a valid cache file is returned with no fetch, no sleep, and onRequest({ cached: true })', async () => {
    const dir = tempCacheDir();
    const cached = { ...BODY, white: 1, draws: 2, black: 3 };
    fs.writeFileSync(cacheFile(dir, PLAY, RATINGS), JSON.stringify(cached));
    const h = harness([], { cacheDir: dir });

    const pos = await h.client.position(PLAY, RATINGS);

    expect(pos).toEqual(cached);
    expect(h.fetches).toEqual([]);
    expect(h.sleeps).toEqual([]);
    expect(h.requests).toEqual([{ play: PLAY, cached: true }]);
  });

  it('a 200 is written to <cacheDir>/<sha1(url)>.json (creating missing dirs, no .tmp left) and a fresh client serves it from cache', async () => {
    const dir = path.join(tempCacheDir(), 'nested', 'cache'); // does not exist yet
    const first = harness([ok()], { cacheDir: dir });

    await first.client.position(PLAY, RATINGS);

    const file = cacheFile(dir, PLAY, RATINGS);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(BODY);
    expect(fs.readdirSync(dir)).toEqual([path.basename(file)]);
    expect(first.requests).toEqual([{ play: PLAY, cached: false }]);

    const second = harness([], { cacheDir: dir });
    const pos = await second.client.position(PLAY, RATINGS);

    expect(pos).toEqual(BODY);
    expect(second.fetches).toEqual([]);
    expect(second.sleeps).toEqual([]);
    expect(second.requests).toEqual([{ play: PLAY, cached: true }]);
  });

  it('a corrupt cache file counts as a miss and is overwritten with the fresh response', async () => {
    const dir = tempCacheDir();
    const file = cacheFile(dir, PLAY, RATINGS);
    fs.writeFileSync(file, '{"white": 400, "draws": 25');
    const h = harness([ok()], { cacheDir: dir });

    const pos = await h.client.position(PLAY, RATINGS);

    expect(pos).toEqual(BODY);
    expect(h.fetches).toHaveLength(1);
    expect(h.requests).toEqual([{ play: PLAY, cached: false }]);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(BODY);
  });

  it('the cache key is the full URL: the same play with other ratings is a miss', async () => {
    const dir = tempCacheDir();
    fs.writeFileSync(cacheFile(dir, PLAY, RATINGS), JSON.stringify({ ...BODY, white: 1 }));
    const h = harness([ok()], { cacheDir: dir });

    const pos = await h.client.position(PLAY, [1800, 2000, 2200, 2500]);

    expect(pos).toEqual(BODY);
    expect(h.fetches).toHaveLength(1);
    expect(new URL(h.fetches[0].url).searchParams.get('ratings')).toBe('1800,2000,2200,2500');
  });

  it('cache hits are not network requests: they never sleep and never trigger a throttle sleep later', async () => {
    const dir = tempCacheDir();
    fs.writeFileSync(cacheFile(dir, PLAY, RATINGS), JSON.stringify(BODY));
    const h = harness([ok()], { cacheDir: dir });

    await h.client.position(PLAY, RATINGS); // hit
    await h.client.position([...PLAY, 'f8c5'], RATINGS); // miss: first network request, no throttle
    await h.client.position(PLAY, RATINGS); // hit again right after a network request

    expect(h.sleeps).toEqual([]);
    expect(h.fetches).toHaveLength(1);
    expect(h.requests).toEqual([
      { play: PLAY, cached: true },
      { play: [...PLAY, 'f8c5'], cached: false },
      { play: PLAY, cached: true },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Other failures
// ---------------------------------------------------------------------------

describe('createHttpExplorer: other failures', () => {
  it.each([500, 502, 404])('%i rejects with an error containing the status, without retrying', async (status) => {
    const h = harness([{ status, body: 'oops' }]);

    const err = await rejection(h.client.position(PLAY, RATINGS));

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain(String(status));
    expect(err.message).not.toContain(TOKEN);
    expect(h.fetches).toHaveLength(1);
    expect(h.sleeps).toEqual([]);
    expect(h.requests).toEqual([]);
  });

  it('a rejecting fetch propagates as-is, with no retry and no cache write', async () => {
    const dir = tempCacheDir();
    const networkError = new TypeError('fetch failed');
    const h = harness([{ reject: networkError }], { cacheDir: dir });

    await expect(h.client.position(PLAY, RATINGS)).rejects.toBe(networkError);

    expect(h.fetches).toHaveLength(1);
    expect(h.sleeps).toEqual([]);
    expect(h.requests).toEqual([]);
    expect(fs.existsSync(cacheFile(dir, PLAY, RATINGS))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Malformed 200 bodies (code review S7)
// ---------------------------------------------------------------------------

describe('createHttpExplorer: malformed 200', () => {
  it.each([
    ['no moves array', { white: 1, draws: 2, black: 3 }],
    ['moves not an array', { ...BODY, moves: {} }],
    ['non-numeric counts', { ...BODY, white: '400' }],
    ['null body', null],
  ])('%s: rejects with "malformed", is not cached and is not reported to onRequest', async (_name, body) => {
    const dir = tempCacheDir();
    const h = harness([{ status: 200, body: JSON.stringify(body) }], { cacheDir: dir });

    const err = await rejection(h.client.position(PLAY, RATINGS));

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain('malformed');
    expect(err.message).not.toContain(TOKEN);
    expect(h.fetches).toHaveLength(1);
    expect(h.requests).toEqual([]);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('a cached file with a malformed body counts as a miss and is overwritten', async () => {
    const dir = tempCacheDir();
    const file = cacheFile(dir, PLAY, RATINGS);
    fs.writeFileSync(file, JSON.stringify({ white: 1, draws: 2, black: 3 }));
    const h = harness([ok()], { cacheDir: dir });

    const pos = await h.client.position(PLAY, RATINGS);

    expect(pos).toEqual(BODY);
    expect(h.fetches).toHaveLength(1);
    expect(h.requests).toEqual([{ play: PLAY, cached: false }]);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(BODY);
  });
});

// ---------------------------------------------------------------------------
// createCachedGet: the client under createHttpExplorer, shared with build-masters (ui-ux review, decisions #17)
// ---------------------------------------------------------------------------

describe('createCachedGet: a cached, throttled GET of any body', () => {
  const PGN_TEXT = '[Event "Candidates Tournament"]\n\n1. d4 d5 1-0\n';
  const PGN: BodyReader<string> = {
    accept: 'application/x-chess-pgn',
    ext: '.pgn',
    expected: 'a PGN',
    parse: (text) => (text.startsWith('[') ? text : undefined),
  };
  const JSON_LIST: BodyReader<number[]> = {
    accept: 'application/json',
    ext: '.json',
    expected: 'a list',
    parse: (text) => {
      const body: unknown = JSON.parse(text);
      return Array.isArray(body) ? (body as number[]) : undefined;
    },
  };

  function getHarness(replies: FakeReply[], opts: Partial<CachedGetOptions> = {}) {
    let t = 0;
    const sleeps: number[] = [];
    const fetches: { url: string; init: FetchInit }[] = [];
    const queue = [...replies];
    const get = createCachedGet({
      token: TOKEN,
      now: () => t,
      sleep: async (ms: number) => {
        sleeps.push(ms);
        t += ms;
      },
      fetch: async (url: string, init: FetchInit) => {
        fetches.push({ url, init });
        const r = queue.shift();
        if (!r) throw new Error('test fake: unexpected extra fetch');
        if ('reject' in r) throw r.reject;
        return new Response(r.body ?? '', { status: r.status });
      },
      ...opts,
    });
    return { get, sleeps, fetches };
  }

  it('reads a text body with its own Accept header, and caches it under <sha1(url)><ext> as it came', async () => {
    const dir = tempCacheDir();
    const url = 'https://explorer.lichess.org/masters/pgn/uJ9AIo6J';
    const h = getHarness([{ status: 200, body: PGN_TEXT }], { cacheDir: dir });

    expect(await h.get(url, PGN)).toEqual({ body: PGN_TEXT, cached: false });
    expect(h.fetches[0].init.headers).toEqual({ Authorization: `Bearer ${TOKEN}`, Accept: 'application/x-chess-pgn' });
    expect(fs.readFileSync(path.join(dir, `${sha1(url)}.pgn`), 'utf8')).toBe(PGN_TEXT);

    const again = getHarness([], { cacheDir: dir });
    expect(await again.get(url, PGN)).toEqual({ body: PGN_TEXT, cached: true });
    expect(again.fetches).toEqual([]);
  });

  it('one throttle across every URL and reader: 3100 ms from the start of the last request by default', async () => {
    const h = getHarness([{ status: 200, body: PGN_TEXT }, { status: 200, body: '[1,2]' }, { status: 200, body: PGN_TEXT }]);

    await h.get('https://example.test/a', PGN);
    await h.get('https://example.test/b', JSON_LIST);
    await h.get('https://example.test/c', PGN);

    expect(h.sleeps).toEqual([3100, 3100]);
  });

  it('a cached body the reader rejects is a miss; a 200 it rejects is an error naming the service and what was expected', async () => {
    const dir = tempCacheDir();
    const url = 'https://example.test/list';
    fs.writeFileSync(path.join(dir, `${sha1(url)}.json`), '{"not":"a list"}');
    const h = getHarness([{ status: 200, body: '[3]' }, { status: 200, body: '{}' }], { cacheDir: dir, service: 'Masters explorer' });

    expect(await h.get(url, JSON_LIST)).toEqual({ body: [3], cached: false });
    const err = await rejection(h.get('https://example.test/other', JSON_LIST));
    expect(err.message).toBe('Masters explorer returned a malformed 200 response (expected a list)');
  });

  it('a 200 that is not even JSON is malformed, not a SyntaxError', async () => {
    const h = getHarness([{ status: 200, body: '<html>busy</html>' }]);

    const err = await rejection(h.get('https://example.test/list', JSON_LIST));

    expect(err.message).toContain('malformed');
  });

  it('a 429 waits a minute and tells onRateLimit; a 401 names LICHESS_API_KEY with the service', async () => {
    const waits: number[] = [];
    const h = getHarness([{ status: 429 }, { status: 200, body: PGN_TEXT }, { status: 401 }], {
      service: 'Masters explorer',
      onRateLimit: (attempt) => waits.push(attempt),
    });

    expect((await h.get('https://example.test/a', PGN)).body).toBe(PGN_TEXT);
    expect(h.sleeps).toEqual([61000]);
    expect(waits).toEqual([1]);
    const err = await rejection(h.get('https://example.test/b', PGN));
    expect(err.message).toBe('Masters explorer returned 401 — LICHESS_API_KEY missing or invalid');
  });
});
