import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DEFAULT_USER, installFakeSupabase, presetSignedIn } from './fakes/account';

// Profiles spec, ticket 01: sign in (Google by PKCE, email link), the merge on sign-in, saves after changes,
// a second device, sign out and delete account. Supabase is the fake in e2e/fakes/account.ts.

const PROGRESS_KEY = 'chess-tree:progress';
const DAY0 = new Date(2026, 9, 6, 10, 0).getTime();
const KNOWN = { state: 'known', clean: 3, due: '2026-10-26', last: DAY0 - 86_400_000 };

const record = (moves: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 1, moves, openingIndex: { italian: { moves: Object.keys(moves), punishes: [] } }, days: {}, goal: 20, ...extra });

async function storeLocal(page: Page, text: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
      if (g.localStorage.getItem(key) === null) g.localStorage.setItem(key, value);
    },
    { key: PROGRESS_KEY, value: text },
  );
}

const chip = (page: Page) => page.getByTestId('account-chip');
const italianKnown = (page: Page) => page.locator('[data-testid="progress-opening"][data-opening="italian"]').getByTestId('progress-known');

test('signed out: the headers say Sign in; the profile offers Google and an email link; the link is requested, checked first, and can be sent again', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await page.goto('/#/progress');
  await expect(chip(page)).toHaveText('Sign in');
  await chip(page).click();
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await expect(page.getByTestId('signin-google')).toHaveText('Continue with Google');
  await expect(page.getByTestId('signin-email-send'), 'nothing to send yet').toBeDisabled();

  // A malformed address is caught before anything is sent.
  await page.getByTestId('signin-email').fill('david@example');
  await page.getByTestId('signin-email-send').click();
  await expect(page.getByTestId('signin-email-problem')).toHaveText('Enter a valid email');
  await expect(page.getByTestId('signin-email')).toHaveAttribute('aria-invalid', 'true');
  expect(fake.otpSentTo).toEqual([]);

  await page.getByTestId('signin-email').fill('david@example.com');
  await expect(page.getByTestId('signin-email-problem'), 'fixing it clears the problem').toHaveCount(0);
  await page.getByTestId('signin-email-send').click();
  await expect(page.getByTestId('signin-sent')).toContainText('Check your inbox');
  await expect(page.getByTestId('signin-sent-to')).toHaveText('david@example.com');
  expect(fake.otpSentTo).toEqual(['david@example.com']);

  await page.getByTestId('signin-resend').click();
  await expect(page.getByTestId('signin-resend')).toHaveText('Sent again');
  expect(fake.otpSentTo).toEqual(['david@example.com', 'david@example.com']);

  await page.getByTestId('signin-change').click();
  await expect(page.getByTestId('signin-email')).toHaveValue('david@example.com');
});

test('sign in with Google (PKCE): back on the profile signed in; the browser record and the account record are merged and the merge is saved to the account', async ({ page }) => {
  const remote = JSON.parse(record({ 'r|1': KNOWN }, { goal: 30 }));
  const fake = await installFakeSupabase(page, { remote });
  await storeLocal(page, record({ 'l|1': KNOWN }));
  await page.goto('/#/profile');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  await expect(page.getByTestId('profile-email')).toHaveText(DEFAULT_USER.email);
  await expect(chip(page)).toHaveText('Profile');
  await expect.poll(() => Object.keys((fake.progress[DEFAULT_USER.id]?.record as { moves?: Record<string, unknown> })?.moves ?? {}).sort()).toEqual(['l|1', 'r|1']);
  const saved = fake.progress[DEFAULT_USER.id].record as { goal: number; openingIndex: Record<string, { moves: string[] }> };
  expect(saved.goal, 'the account goal wins').toBe(30);
  expect(saved.openingIndex.italian.moves.sort()).toEqual(['l|1', 'r|1']);
  // The merged record is what the app shows: both moves count in the opening.
  await page.goto('/#/progress');
  await expect(italianKnown(page)).toContainText('Known 2 of 2');
});

test('a failed read of the account record at sign-in never overwrites it: the browser keeps its copy, saves wait, and the merge happens once a retried read succeeds', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: JSON.parse(record({ 'r|1': KNOWN })) });
  fake.progressReadDown = true;
  await storeLocal(page, record({ 'l|1': KNOWN }));
  const progressReads = () => fake.requests.filter((r) => r.startsWith('GET /rest/v1/progress')).length;
  const progressWrites = () => fake.requests.filter((r) => /^(POST|PATCH) \/rest\/v1\/progress/.test(r));
  const accountMoves = () => Object.keys((fake.progress[DEFAULT_USER.id]?.record as { moves?: Record<string, unknown> })?.moves ?? {}).sort();

  await page.goto('/#/profile');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  // A change while the account copy is unread stays in the browser (past the save debounce).
  await page.goto('/#/progress');
  await expect(italianKnown(page), 'the browser copy is intact').toContainText('Known 1 of 1');
  await page.getByTestId('goal-30').click();
  await page.waitForTimeout(2_600);
  expect(progressWrites(), 'nothing is written before the account copy is read').toEqual([]);
  expect(accountMoves(), 'the account copy is untouched').toEqual(['r|1']);
  await expect.poll(progressReads, 'the failed read is retried').toBeGreaterThanOrEqual(2);

  // The project is back: the next read merges both sides and saves the merge.
  fake.progressReadDown = false;
  await page.evaluate(() => (globalThis as unknown as { dispatchEvent(e: Event): boolean }).dispatchEvent(new Event('focus')));
  await expect.poll(accountMoves, { timeout: 15_000 }).toEqual(['l|1', 'r|1']);
  await expect(italianKnown(page)).toContainText('Known 2 of 2');
});

test('no account record yet: the first sign-in saves the browser record to the account', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await storeLocal(page, record({ 'l|1': KNOWN }));
  await page.goto('/#/profile');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  await expect.poll(() => Object.keys((fake.progress[DEFAULT_USER.id]?.record as { moves?: Record<string, unknown> })?.moves ?? {})).toEqual(['l|1']);
});

test('a second device: signed in with a stored session, the account record comes down and shows; a change is saved to the account within the debounce', async ({ page }) => {
  const remote = JSON.parse(record({ 'r|1': KNOWN }, { days: { '2026-10-06': { reviews: 5, goal: 20 } } }));
  const fake = await installFakeSupabase(page, { remote });
  await presetSignedIn(page, fake);
  await page.clock.install({ time: DAY0 });
  await page.goto('/#/progress');
  await expect(chip(page)).toHaveText('Profile');
  await expect(page.getByTestId('progress-tally')).toContainText('5 of 20');
  await page.getByTestId('goal-30').click();
  await expect(page.getByTestId('progress-tally')).toContainText('5 of 30');
  await page.clock.runFor(2_500);
  await expect.poll(() => (fake.progress[DEFAULT_USER.id]?.record as { goal?: number })?.goal).toBe(30);
});

test('sign out keeps the browser copy; delete account removes the account and signs out', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: JSON.parse(record({ 'r|1': KNOWN })) });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  await page.getByTestId('signout').click();
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await page.goto('/#/progress');
  await expect(italianKnown(page), 'the browser keeps its copy').toContainText('Known 1 of 1');

  // Back in, then delete.
  await page.goto('/#/profile');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  await page.getByTestId('delete-account').click();
  await page.getByTestId('delete-account-type').fill('delete');
  await page.getByTestId('delete-account-confirm').click();
  await expect(page.getByTestId('profile-notice')).toHaveText('Your account and everything under it are gone.');
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  expect(fake.deleted).toBe(true);
  expect(fake.progress[DEFAULT_USER.id]).toBeUndefined();
});

test('connections: Chess.com by username (an unknown one shows the server’s message), Lichess by its sign-in (PKCE round trip, verified), each listed with Disconnect', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: JSON.parse(record({})) });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-connections')).toBeVisible();
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-connected', 'false');

  // Chess.com: unknown, then known.
  await page.getByTestId('chesscom-username').fill('nobody');
  await page.getByTestId('connect-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('No Chess.com player called nobody');
  await page.getByTestId('chesscom-username').fill('DavidB');
  await page.getByTestId('connect-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('Chess.com connected as davidb.');
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-connected', 'true');
  await expect(page.getByTestId('connection-chesscom-user')).toHaveText('davidb');
  await expect(page.getByTestId('connection-chesscom-status'), 'connecting synced straight away').toHaveText('synced just now');

  // Lichess: off to lichess.org and back with a code; the token is exchanged with the verifier and verified by the server.
  await page.getByTestId('connect-lichess').click();
  await expect(page.getByTestId('connection-lichess-notice')).toHaveText('Lichess connected as DavidOnLichess.');
  expect(fake.requests.some((r) => r.startsWith('POST lichess token code=lichess-code verifier=yes'))).toBe(true);
  await expect(page.getByTestId('connection-lichess-user')).toContainText('DavidOnLichess');
  await expect(page.getByTestId('connection-lichess-user')).toContainText('verified');
  await expect.poll(() => new URL(page.url()).search, 'the callback params are cleaned off the URL').toBe('');
  expect(new URL(page.url()).hash).toBe('#/profile');

  // Disconnect Lichess (confirmed): the row returns to Connect.
  await page.getByTestId('connection-lichess-menu').click();
  await page.getByTestId('disconnect-lichess').click();
  await page.getByTestId('disconnect-confirm').click();
  await expect(page.getByTestId('connection-lichess-notice')).toHaveText('Lichess disconnected; its games are forgotten.');
  await expect(page.getByTestId('connect-lichess')).toBeVisible();
  expect(fake.connections.map((c) => c.platform)).toEqual(['chesscom']);
});
