import type { Page } from '@playwright/test';
import { syncHeld } from '../../src/games/sync';

/**
 * A fake Supabase for Playwright (profiles spec "Testing"): the auth and REST endpoints the app uses, held in
 * memory per test. The dev server points the app at https://fake.supabase.co (playwright.config.ts), and this
 * routes every call there. Rows are plain objects; the state is readable from the test.
 */
export const FAKE_URL = 'https://fake.supabase.co';
export const STORAGE_KEY = 'sb-fake-auth-token'; // supabase-js: `sb-<first host label>-auth-token`

export interface FakeUser {
  id: string;
  email: string;
}

export interface FakeConnection {
  platform: 'lichess' | 'chesscom';
  username: string;
  verified: boolean;
  last_synced_at: string | null;
  /** When the fake server last started a sync of it (migration 0005); absent on rows seeded without it. */
  last_attempt_at?: string | null;
  last_error: string | null;
  /** The server's cursor, as its answers carry it: here only the failures in a row. */
  cursor?: { failures?: number };
}

/** One call of a scripted first sync: the site, the month it reads ('YYYY/MM') and that month's games. */
export interface FakeChunk {
  platform: FakeConnection['platform'];
  month: string;
  games: FakeGame[];
}

/** A stored game: its summary is the app's GameSummary (with speed, clock and ratings since game analysis). */
export interface FakeGame {
  id: string;
  platform: string;
  summary: unknown;
}

/** A `game_analysis` row (supabase/migrations/0004_game_analysis.sql), keyed by the game's id. */
export interface FakeAnalysis {
  id: string;
  engine: string;
  version: number;
  analysed_at?: string;
  evals: unknown;
  best: unknown;
  grades: unknown;
  stages: unknown;
  summary: unknown;
}

export interface FakeState {
  user: FakeUser;
  signedIn: boolean;
  deleted: boolean;
  /**
   * The account service down (a paused project, an outage): while on, the auth health check, Google's authorize
   * page and the email link's OTP all answer 503; while off the health check answers 200.
   */
  authDown: boolean;
  progress: Record<string, { record: unknown; updated_at: string }>;
  /** Reading the progress record answers 500 while `progressReadDown` (a blip, an error, a paused project). */
  progressReadDown: boolean;
  connections: FakeConnection[];
  /** The account's games, the ones the next sync will add, and the stored ones it will rewrite (a re-match: the answer's `changed`). */
  games: FakeGame[];
  pendingGames: FakeGame[];
  pendingRewrites: FakeGame[];
  /** The account's game analyses: one row per game, gone with its game (as the foreign key cascades). */
  analysis: FakeAnalysis[];
  /** Reading the games: each GET waits for `gamesHold` when set, and answers 500 while `gamesDown`. */
  gamesHold: Promise<void> | null;
  gamesDown: boolean;
  /** Reading the analysis rows: each GET waits for `analysisHold` when set, and answers 500 while `analysisDown`. */
  analysisHold: Promise<void> | null;
  analysisDown: boolean;
  /** The game of every analysis row the app tried to write, in order (also the writes the database refused). */
  analysisPosts: string[];
  /** Reading the connections: each GET waits for `connectionsHold` when set, and answers 500 while `connectionsDown`. */
  connectionsHold: Promise<void> | null;
  connectionsDown: boolean;
  /**
   * POST /api/sync, as the server runs it: waits for `syncHold` when set. `syncThrottle` 'on' is the server's
   * throttle (`syncHeld`, per connection: a held site is left as it is, and the answer is `skipped` when none was
   * worked); 'off' works every site every time; 'skip' answers `skipped` whatever the rows say. Each site worked
   * is stamped `last_attempt_at` and listed in `siteSyncs`; a site that fails (`syncSiteError`) still answers 200
   * with `last_error` set, its last sync time kept and the failure counted; while `syncDown` the function itself
   * fails (500). The server's clock is this process's plus `aheadMs` (set it by what `page.clock` moved the page).
   * `noAttemptColumn`: the database from before migration 0005 (a select naming the column fails, nothing is stamped). Its answer carries the rows it wrote (`syncCarries`
   * 'games', fast-sync 07), or `reload` in their place (as past 200 rows), or neither (a server from before them).
   */
  syncCarries: 'games' | 'reload' | 'nothing';
  /**
   * A first sync in small calls (fast-sync 08), scripted: while chunks are left, each POST takes the first, stores
   * its games and leaves its site not synced (`last_synced_at` null), the answer saying `more` and the site's
   * `next` month (the following chunk's); the last chunk's call syncs the site. `syncCallHolds`: each POST also
   * takes the first entry and waits for it (null: no wait), so a test holds one call of the loop.
   */
  syncChunks: FakeChunk[];
  syncCallHolds: (Promise<void> | null)[];
  syncHold: Promise<void> | null;
  syncDown: boolean;
  syncThrottle: 'off' | 'on' | 'skip';
  syncSiteError: string | null;
  siteSyncs: FakeConnection['platform'][];
  aheadMs: number;
  noAttemptColumn: boolean;
  /** What the fake Lichess and Chess.com say: the Lichess username behind any token; the Chess.com players that exist. */
  lichessUser: string;
  chesscomPlayers: string[];
  otpSentTo: string[];
  requests: string[];
}

/** A `last_synced_at` that many minutes before now (null: never synced), to seed a connection's staleness. */
export const syncedAgo = (minutes: number | null): string | null => (minutes === null ? null : new Date(Date.now() - minutes * 60_000).toISOString());

export const DEFAULT_USER: FakeUser = { id: '11111111-2222-3333-4444-555555555555', email: 'david@example.com' };

const b64url = (s: string) => Buffer.from(s).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** A session object as supabase-js stores it; the token is JWT-shaped so any decoder is happy. */
export function fakeSession(user: FakeUser) {
  const exp = Math.floor(Date.now() / 1000) + 365 * 86_400;
  const token = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ sub: user.id, email: user.email, role: 'authenticated', exp, aud: 'authenticated' }))}.sig`;
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: 365 * 86_400,
    expires_at: exp,
    refresh_token: 'fake-refresh',
    user: { id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, app_metadata: { provider: 'google' }, user_metadata: {}, created_at: '2026-10-01T00:00:00Z' },
  };
}

/** Routes the fake; returns its state. `remote` seeds the account's progress record. */
export async function installFakeSupabase(
  page: Page,
  opts: {
    user?: FakeUser;
    remote?: unknown;
    connections?: FakeConnection[];
    games?: FakeGame[];
    pendingGames?: FakeGame[];
    analysis?: FakeAnalysis[];
    lichessUser?: string;
    chesscomPlayers?: string[];
  } = {},
): Promise<FakeState> {
  const user = opts.user ?? DEFAULT_USER;
  const state: FakeState = {
    user,
    signedIn: false,
    deleted: false,
    authDown: false,
    progress: opts.remote === undefined ? {} : { [user.id]: { record: opts.remote, updated_at: '2026-10-05T10:00:00Z' } },
    connections: opts.connections ?? [],
    games: opts.games ?? [],
    pendingGames: opts.pendingGames ?? [],
    pendingRewrites: [],
    analysis: opts.analysis ?? [],
    progressReadDown: false,
    gamesHold: null,
    gamesDown: false,
    analysisHold: null,
    analysisDown: false,
    analysisPosts: [],
    connectionsHold: null,
    connectionsDown: false,
    syncHold: null,
    syncDown: false,
    syncThrottle: 'off',
    syncSiteError: null,
    siteSyncs: [],
    aheadMs: 0,
    noAttemptColumn: false,
    syncCarries: 'games',
    syncChunks: [],
    syncCallHolds: [],
    lichessUser: opts.lichessUser ?? 'DavidOnLichess',
    chesscomPlayers: opts.chesscomPlayers ?? ['davidb'],
    otpSentTo: [],
    requests: [],
  };
  await installFakeApi(page, state);
  // Real Stockfish never loads in e2e: signed in with games, the analysis queue finds no engine (tests that
  // want one serve the fake through `?engine=`, e2e/fakes/engine.ts).
  await page.route('**/engine/stockfish-19-lite-single.*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route(`${FAKE_URL}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    state.requests.push(`${req.method()} ${path}${url.search}`);
    const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
      route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });

    // ---- auth
    if (path === '/auth/v1/health') {
      return state.authDown ? json(503, { message: 'the account service is unavailable' }) : json(200, { version: 'fake', name: 'GoTrue', description: 'fake auth' });
    }
    if (state.authDown && (path === '/auth/v1/authorize' || path === '/auth/v1/otp')) {
      return json(503, { message: 'the account service is unavailable' });
    }
    if (path === '/auth/v1/authorize') {
      // The provider's page: straight back to the app with a code (the PKCE exchange follows).
      const redirect = url.searchParams.get('redirect_to') ?? 'http://localhost:5199/#/profile';
      const back = new URL(redirect);
      back.searchParams.set('code', 'fake-code');
      return route.fulfill({ status: 302, headers: { Location: back.toString() } });
    }
    if (path === '/auth/v1/token') {
      state.signedIn = true;
      return json(200, fakeSession(user));
    }
    if (path === '/auth/v1/user') {
      if (!state.signedIn || state.deleted) return json(401, { message: 'not signed in' });
      return json(200, fakeSession(user).user);
    }
    if (path === '/auth/v1/logout') {
      state.signedIn = false;
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/auth/v1/otp') {
      const body = req.postDataJSON() as { email?: string };
      if (body.email) state.otpSentTo.push(body.email);
      return json(200, {});
    }

    // ---- rest
    if (path === '/rest/v1/rpc/delete_account') {
      state.deleted = true;
      state.signedIn = false;
      delete state.progress[user.id];
      state.games = [];
      state.analysis = [];
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/rest/v1/games') {
      if (req.method() === 'HEAD') {
        // `select('id', { count: 'exact', head: true })` filtered by platform: the count rides in Content-Range.
        if (state.gamesDown) return route.fulfill({ status: 500, body: '' });
        const platform = url.searchParams.get('platform')?.replace(/^eq\./, '');
        const n = state.games.filter((g) => platform === undefined || g.platform === platform).length;
        return route.fulfill({ status: 200, headers: { 'content-range': `*/${n}`, 'access-control-expose-headers': 'content-range' }, body: '' });
      }
      if (req.method() === 'GET') {
        if (state.gamesHold) await state.gamesHold;
        if (state.gamesDown) {
          return json(500, { code: 'XX000', details: null, hint: null, message: 'the database is unavailable' });
        }
        return json(200, pageById(state.games, url).map((g) => ({ id: g.id, summary: g.summary })), exactCount(req.headers(), state.games.length));
      }
      const body = req.postDataJSON() as FakeGame | FakeGame[];
      for (const g of Array.isArray(body) ? body : [body]) if (!state.games.some((x) => x.id === g.id)) state.games.push(g);
      return route.fulfill({ status: 201, headers: { 'content-type': 'application/json' }, body: '[]' });
    }
    if (path === '/rest/v1/game_analysis') {
      if (req.method() === 'GET') {
        if (state.analysisHold) await state.analysisHold;
        if (state.analysisDown) return json(500, { code: 'XX000', details: null, hint: null, message: 'the database is unavailable' });
        return json(200, pageById(state.analysis, url).map((r) => ({ ...r, user_id: user.id })), exactCount(req.headers(), state.analysis.length));
      }
      if (req.method() === 'POST') {
        // An upsert on (user_id, id); RLS lets a row in only for a game of the account's.
        const body = req.postDataJSON() as (FakeAnalysis & { user_id?: string }) | (FakeAnalysis & { user_id?: string })[];
        const rows = Array.isArray(body) ? body : [body];
        state.analysisPosts.push(...rows.map((r) => r.id));
        if (rows.some((r) => r.user_id !== user.id || !state.games.some((g) => g.id === r.id))) {
          return json(403, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "game_analysis"' });
        }
        for (const { user_id: owner, ...r } of rows) {
          void owner; // checked above; the state keeps rows without it
          const i = state.analysis.findIndex((x) => x.id === r.id);
          if (i >= 0) state.analysis[i] = { ...state.analysis[i], ...r };
          else state.analysis.push(r);
        }
        return route.fulfill({ status: 201, headers: { 'content-type': 'application/json' }, body: '[]' });
      }
    }
    if (path === '/rest/v1/connections' && req.method() === 'GET') {
      if (state.connectionsHold) await state.connectionsHold;
      if (state.connectionsDown) {
        return json(500, { code: 'XX000', details: null, hint: null, message: 'the database is unavailable' });
      }
      if (state.noAttemptColumn && (url.searchParams.get('select') ?? '').includes('last_attempt_at')) {
        return json(400, { code: '42703', details: null, hint: null, message: 'column connections.last_attempt_at does not exist' });
      }
      return json(200, state.connections.map((c) => ({ ...c, user_id: user.id })));
    }
    if (path === '/rest/v1/progress') {
      if (req.method() === 'GET') {
        if (state.progressReadDown) return json(500, { code: 'XX000', details: null, hint: null, message: 'the database is unavailable' });
        const row = state.progress[user.id];
        const wantsObject = (req.headers()['accept'] ?? '').includes('pgrst.object');
        if (wantsObject) {
          return row
            ? json(200, row)
            : json(406, { code: 'PGRST116', details: 'The result contains 0 rows', hint: null, message: 'JSON object requested, multiple (or no) rows returned' });
        }
        return json(200, row ? [row] : []);
      }
      if (req.method() === 'POST' || req.method() === 'PATCH') {
        const body = req.postDataJSON() as { user_id: string; record: unknown } | { user_id: string; record: unknown }[];
        const rows = Array.isArray(body) ? body : [body];
        for (const r of rows) state.progress[r.user_id] = { record: r.record, updated_at: new Date().toISOString() };
        return route.fulfill({ status: 201, headers: { 'content-type': 'application/json' }, body: '[]' });
      }
    }
    return json(404, { message: `fake supabase: no route for ${req.method()} ${path}` });
  });
  return state;
}

/** `select(…, { count: 'exact' })` (the `Prefer: count=exact` header): the table's total rides in Content-Range, as PostgREST sends it. */
function exactCount(headers: Record<string, string>, total: number): Record<string, string> {
  if (!(headers['prefer'] ?? '').includes('count=exact')) return {};
  return { 'content-range': `*/${total}`, 'access-control-expose-headers': 'content-range' };
}

/** `.order('id').range(from, to)` as PostgREST receives it (offset and limit): the rows in id order, that page of them. */
function pageById<T extends { id: string }>(rows: T[], url: URL): T[] {
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : Infinity;
  return [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(offset, offset + limit);
}

/** Makes the next page load start signed in: the session is in storage before the app runs. */
export async function presetSignedIn(page: Page, state: FakeState): Promise<void> {
  state.signedIn = true;
  const session = fakeSession(state.user);
  await page.addInitScript(
    ({ key, value }) => {
      (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(key, value);
    },
    { key: STORAGE_KEY, value: JSON.stringify(session) },
  );
}

/** The app's own API (/api/*, the Vercel functions) and Lichess's OAuth endpoints, faked against the same state. */
async function installFakeApi(page: Page, state: FakeState): Promise<void> {
  const json = (route: Parameters<Parameters<Page['route']>[1]>[0], status: number, body: unknown) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/sync', async (route) => {
    const req = route.request();
    state.requests.push(`${req.method()} /api/sync`);
    if (!(req.headers()['authorization'] ?? '').startsWith('Bearer ')) return json(route, 401, { error: 'sign in first' });
    const callHold = state.syncCallHolds.shift();
    if (callHold) await callHold;
    if (state.syncHold) await state.syncHold;
    if (state.syncDown) return json(route, 500, { error: 'the sync is down' });
    const now = Date.now() + state.aheadMs;
    const held = new Set(state.syncThrottle === 'on' ? state.connections.filter((c) => syncHeld(c, now)) : []);
    if (state.syncThrottle === 'skip' || (state.connections.length > 0 && held.size === state.connections.length)) {
      return json(route, 200, { connections: state.connections, added: 0, changed: 0, skipped: true });
    }
    const at = new Date(now).toISOString();
    const stamp = state.noAttemptColumn ? {} : { last_attempt_at: at };
    /** Each connection the call works, changed by `next`; a held one stays as it is. */
    const work = (next: (c: FakeConnection) => FakeConnection) => {
      state.siteSyncs.push(...state.connections.filter((c) => !held.has(c)).map((c) => c.platform));
      state.connections = state.connections.map((c) => (held.has(c) ? c : next({ ...c, ...stamp })));
    };
    /** The rows the call wrote, as the server's answer carries them (a throttled answer has none of this). */
    const carried = (rows: FakeGame[]) =>
      state.syncCarries === 'games' ? { games: rows.map(({ id, platform, summary }) => ({ id, platform, summary })) } : state.syncCarries === 'reload' ? { reload: true } : {};
    if (state.syncSiteError !== null) {
      work((c) => ({ ...c, last_error: state.syncSiteError, cursor: { failures: (c.cursor?.failures ?? 0) + 1 } })); // not synced: the time stays
      return json(route, 200, { connections: state.connections, added: 0, changed: 0, skipped: false, ...carried([]) });
    }
    const chunk = state.syncChunks.find((k) => state.connections.some((c) => c.platform === k.platform && !held.has(c)));
    if (chunk) {
      // One chunk of the site's first sync; any other site the call works syncs as usual, with nothing new.
      state.syncChunks = state.syncChunks.filter((k) => k !== chunk);
      const following = state.syncChunks.find((k) => k.platform === chunk.platform);
      const fresh = chunk.games.filter((g) => !state.games.some((x) => x.id === g.id));
      state.games.push(...fresh);
      work((c) => (c.platform === chunk.platform && following ? { ...c, last_synced_at: null, last_error: null, cursor: {} } : { ...c, last_synced_at: at, last_error: null, cursor: {} }));
      // `next` is the answer's alone, as on the server: the stored row doesn't have it.
      const connections = state.connections.map((c) => (c.platform === chunk.platform && following ? { ...c, next: following.month } : c));
      return json(route, 200, { connections, added: fresh.length, changed: 0, skipped: false, ...carried(fresh), ...(state.syncChunks.length > 0 ? { more: true } : {}) });
    }
    const rewritten = state.pendingRewrites.filter((g) => state.games.some((x) => x.id === g.id));
    state.games = state.games.map((g) => rewritten.find((r) => r.id === g.id) ?? g);
    const added = state.pendingGames;
    state.games.push(...added);
    state.pendingGames = [];
    state.pendingRewrites = [];
    work((c) => ({ ...c, last_synced_at: at, last_error: null, cursor: {} }));
    return json(route, 200, { connections: state.connections, added: added.length, changed: rewritten.length, skipped: false, ...carried([...rewritten, ...added]) });
  });
  await page.route('**/api/connect/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    state.requests.push(`${req.method()} ${path}`);
    if (!(req.headers()['authorization'] ?? '').startsWith('Bearer ')) return json(route, 401, { error: 'sign in first' });
    const set = (c: FakeConnection) => {
      state.connections = [...state.connections.filter((x) => x.platform !== c.platform), c];
      return c;
    };
    if (req.method() === 'POST' && path.endsWith('/lichess')) {
      const body = req.postDataJSON() as { accessToken?: string };
      if (body.accessToken !== 'lip_fake') return json(route, 400, { error: 'Lichess did not accept the sign-in; try again' });
      return json(route, 200, { connection: set({ platform: 'lichess', username: state.lichessUser, verified: true, last_synced_at: null, last_error: null }) });
    }
    if (req.method() === 'POST' && path.endsWith('/chesscom')) {
      const body = req.postDataJSON() as { username?: string };
      const name = (body.username ?? '').trim();
      if (!state.chesscomPlayers.includes(name.toLowerCase())) return json(route, 404, { error: `No Chess.com player called ${name}` });
      return json(route, 200, { connection: set({ platform: 'chesscom', username: name.toLowerCase(), verified: false, last_synced_at: null, last_error: null }) });
    }
    if (req.method() === 'DELETE') {
      const platform = path.split('/').pop();
      state.connections = state.connections.filter((c) => c.platform !== platform);
      state.games = state.games.filter((g) => g.platform !== platform);
      state.analysis = state.analysis.filter((a) => state.games.some((g) => g.id === a.id)); // the cascade
      return json(route, 200, { ok: true });
    }
    return json(route, 404, { error: 'no such route' });
  });
  // Lichess: the authorize page sends the user straight back with a code and the state; the token endpoint accepts it.
  await page.route('https://lichess.org/oauth**', (route) => {
    const url = new URL(route.request().url());
    const back = new URL(url.searchParams.get('redirect_uri') ?? 'http://localhost:5199/?connect=lichess');
    back.searchParams.set('code', 'lichess-code');
    back.searchParams.set('state', url.searchParams.get('state') ?? '');
    return route.fulfill({ status: 302, headers: { Location: back.toString() } });
  });
  await page.route('https://lichess.org/api/token', (route) => {
    const body = new URLSearchParams(route.request().postData() ?? '');
    state.requests.push(`POST lichess token code=${body.get('code')} verifier=${body.get('code_verifier') ? 'yes' : 'no'}`);
    return json(route, 200, { token_type: 'Bearer', access_token: 'lip_fake', expires_in: 3600 });
  });
}
