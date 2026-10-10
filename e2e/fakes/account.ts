import type { Page } from '@playwright/test';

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

export interface FakeState {
  user: FakeUser;
  signedIn: boolean;
  deleted: boolean;
  progress: Record<string, { record: unknown; updated_at: string }>;
  otpSentTo: string[];
  requests: string[];
}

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
export async function installFakeSupabase(page: Page, opts: { user?: FakeUser; remote?: unknown } = {}): Promise<FakeState> {
  const user = opts.user ?? DEFAULT_USER;
  const state: FakeState = {
    user,
    signedIn: false,
    deleted: false,
    progress: opts.remote === undefined ? {} : { [user.id]: { record: opts.remote, updated_at: '2026-10-05T10:00:00Z' } },
    otpSentTo: [],
    requests: [],
  };
  await page.route(`${FAKE_URL}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    state.requests.push(`${req.method()} ${path}${url.search}`);
    const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
      route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });

    // ---- auth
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
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/rest/v1/progress') {
      if (req.method() === 'GET') {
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
