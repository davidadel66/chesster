import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { installFakeSupabase, presetSignedIn, syncedAgo } from './fakes/account';
import type { FakeConnection } from './fakes/account';

// The Profile page as the account hub: one row per connected site with explicit states (loading, a failed
// read with Retry, not connected, connected), Disconnect behind a confirmation that counts the games,
// connecting syncs straight away, Delete my account in a danger zone behind a typed "delete", and 390px.
// Supabase and the API are the fake in e2e/fakes/account.ts.

const lichess = (): FakeConnection => ({ platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: new Date().toISOString(), last_error: null });
const games = (platform: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${platform}-${i}`, platform, summary: {} }));

const sideways = (page: Page) =>
  page.evaluate(() => {
    const el = (globalThis as unknown as { document: { documentElement: { scrollWidth: number; clientWidth: number } } }).document.documentElement;
    return el.scrollWidth - el.clientWidth;
  });

test('connections: each row says Checking… with its controls disabled while they load, then shows its state', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [lichess()] });
  let release = () => {};
  fake.connectionsHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  for (const site of ['lichess', 'chesscom']) {
    await expect(page.getByTestId(`connection-${site}`)).toHaveAttribute('data-state', 'loading');
    await expect(page.getByTestId(`connection-${site}`)).not.toContainText('not connected');
  }
  await expect(page.getByTestId('connect-lichess')).toBeDisabled();
  await expect(page.getByTestId('chesscom-username')).toBeDisabled();
  await expect(page.getByTestId('connect-chesscom')).toBeDisabled();
  release();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByTestId('connection-lichess-user')).toContainText('DavidOnLichess');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-lichess-games')).toHaveAttribute('href', '#/games');
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-state', 'not-connected');
  await expect(page.getByTestId('chesscom-username')).toBeEnabled();
});

test('connections: a failed read shows on each row with Retry, and Retry loads them', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [lichess()] });
  fake.connectionsDown = true;
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'error');
  await expect(page.getByTestId('connection-lichess-error')).toContainText('the database is unavailable');
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-state', 'error');
  await expect(page.getByTestId('profile-connections')).not.toContainText('not connected');
  fake.connectionsDown = false;
  await page.getByTestId('connection-lichess-retry').click();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-state', 'not-connected');
});

test('Disconnect asks first with the site’s game count: Cancel keeps the connection, Disconnect removes it and its games', async ({ page }) => {
  const analysed = (id: string) => ({ id, engine: 'sf19-lite/n100000', version: 1, evals: [], best: [], grades: [], stages: {}, summary: {} });
  const fake = await installFakeSupabase(page, {
    connections: [lichess()],
    games: [...games('lichess', 3), ...games('chesscom', 2)],
    analysis: [analysed('lichess-0'), analysed('chesscom-1')],
  });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.getByTestId('disconnect-lichess').click();
  await expect(page.getByTestId('disconnect-dialog')).toBeVisible();
  await expect(page.getByTestId('disconnect-text')).toHaveText('This removes Lichess’s 3 games from e4pawn.');
  await page.getByTestId('disconnect-cancel').click();
  await expect(page.getByTestId('disconnect-dialog')).toBeHidden();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  expect(fake.requests.some((r) => r.startsWith('DELETE /api/connect'))).toBe(false);
  expect(fake.connections.map((c) => c.platform)).toEqual(['lichess']);

  await page.getByTestId('disconnect-lichess').click();
  await expect(page.getByTestId('disconnect-cancel'), 'the dialog opens with its content, focus on Cancel').toBeFocused();
  await page.getByTestId('disconnect-confirm').click();
  await expect(page.getByTestId('connection-lichess-notice')).toHaveText('Lichess disconnected; its games are forgotten.');
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'not-connected');
  await expect(page.getByTestId('disconnect-lichess')).toHaveCount(0);
  expect(fake.connections).toEqual([]);
  expect(fake.games.map((g) => g.platform)).toEqual(['chesscom', 'chesscom']);
  expect(fake.analysis.map((a) => a.id), 'a game’s analysis goes with it').toEqual(['chesscom-1']);
});

test('Disconnect says “all of” the site’s games when they can’t be counted', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [lichess()] });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  fake.gamesDown = true;
  await page.getByTestId('disconnect-lichess').click();
  await expect(page.getByTestId('disconnect-text')).toHaveText('This removes all of Lichess’s games from e4pawn.');
});

test('connecting Chess.com syncs straight away: Syncing…, then the synced text and See your games →; a failed sync shows on the row with Retry', async ({ page }) => {
  const fake = await installFakeSupabase(page, { pendingGames: games('chesscom', 2) });
  await presetSignedIn(page, fake);
  fake.syncSiteError = 'Chess.com did not answer';
  await page.goto('/#/profile');
  await page.getByTestId('chesscom-username').fill('davidb');
  await page.getByTestId('connect-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('The sync didn’t reach Chess.com.');
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('last sync failed: Chess.com did not answer');
  await expect(page.getByTestId('connection-chesscom-games')).toHaveCount(0);

  fake.syncSiteError = null;
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await page.getByTestId('connection-chesscom-sync-retry').click();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('Syncing your games…');
  await expect(page.getByTestId('disconnect-chesscom')).toBeDisabled();
  release();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-chesscom-games')).toHaveText('See your games →');
  expect(fake.games).toHaveLength(2);
  await page.getByTestId('connection-chesscom-games').click();
  await expect(page).toHaveURL(/#\/games$/);
});

test('connecting Chess.com shows Syncing… while the first sync runs', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await page.goto('/#/profile');
  await page.getByTestId('chesscom-username').fill('davidb');
  await page.getByTestId('connect-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('Syncing your games…');
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('Chess.com connected as davidb.');
  release();
  await expect(page.getByTestId('connection-chesscom-games')).toBeVisible();
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toHaveLength(1);
});

test('connecting a second site within the minute another one synced waits the throttle out, then syncs', async ({ page }) => {
  const fake = await installFakeSupabase(page, {
    connections: [{ ...lichess(), last_synced_at: new Date(Date.now() - 57_000).toISOString() }],
    pendingGames: games('chesscom', 1),
  });
  fake.syncThrottleMs = 60_000;
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.getByTestId('chesscom-username').fill('davidb');
  await page.getByTestId('connect-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-notice')).toContainText('Another site synced under a minute ago');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('Syncing your games…');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now', { timeout: 10_000 });
  await expect(page.getByTestId('connection-chesscom-games')).toBeVisible();
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toHaveLength(2);
  expect(fake.games).toHaveLength(1);
});

test('the sync on visit: a stale row says Syncing… until it lands, then its synced text; it syncs once', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [{ ...lichess(), last_synced_at: syncedAgo(40) }] });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('Syncing your games…');
  await expect(page.getByTestId('disconnect-lichess'), 'Disconnect waits for the sync').toBeDisabled();
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-state', 'not-connected');
  release();
  await expect(page.getByTestId('disconnect-lichess')).toBeEnabled();
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toHaveLength(1);
});

test('back from connecting Lichess with another site stale: the connect’s own sync is the only one, with no wait', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [{ platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: syncedAgo(40), last_error: null }] });
  fake.syncThrottleMs = 60_000;
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now'); // this visit's sync
  const before = fake.requests.filter((r) => r === 'POST /api/sync').length;
  fake.connections = fake.connections.map((c) => ({ ...c, last_synced_at: syncedAgo(40) })); // stale again for the next load
  await page.getByTestId('connect-lichess').click(); // off to Lichess and back: a new page load
  await expect(page.getByTestId('connection-lichess-notice')).toHaveText('Lichess connected as DavidOnLichess.');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  expect(fake.requests.filter((r) => r === 'POST /api/sync').length - before).toBe(1);
});

test('a cancelled Lichess sign-in: a notice on the Lichess row, and the URL is clean', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  await page.goto('/?connect=lichess&error=access_denied&error_description=user+cancelled+authorization');
  await expect(page.getByTestId('connection-lichess-notice')).toHaveText('Lichess sign-in was cancelled.');
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'not-connected');
  await expect(page.getByTestId('connect-lichess')).toBeEnabled();
  await expect(page).toHaveURL(/\/#\/profile$/);
  expect(new URL(page.url()).search).toBe('');
  expect(fake.requests.some((r) => r.startsWith('POST lichess token'))).toBe(false);
});

test('Delete my account sits in the danger zone, apart from Sign out, and needs “delete” typed', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-in').getByTestId('signout')).toBeVisible();
  await expect(page.getByTestId('profile-signed-in').getByTestId('delete-account')).toHaveCount(0);
  const danger = page.getByTestId('profile-danger');
  await expect(danger.getByTestId('delete-account')).toBeVisible();
  const order = await page.locator('[data-testid="profile-signed-in"], [data-testid="profile-connections"], [data-testid="profile-danger"]').evaluateAll((els) =>
    els.map((e) => (e as unknown as { dataset: { testid: string } }).dataset.testid),
  );
  expect(order, 'the danger zone comes last').toEqual(['profile-signed-in', 'profile-connections', 'profile-danger']);

  await danger.getByTestId('delete-account').click();
  const confirm = page.getByTestId('delete-account-confirm');
  await expect(confirm).toBeDisabled();
  await page.getByTestId('delete-account-type').fill('delet');
  await expect(confirm).toBeDisabled();
  await page.getByTestId('delete-account-type').press('Enter');
  expect(fake.deleted, 'Enter with the wrong word does nothing').toBe(false);
  await page.getByTestId('delete-account-cancel').click();
  expect(fake.deleted).toBe(false);

  await danger.getByTestId('delete-account').click();
  await expect(page.getByTestId('delete-account-type'), 'the typed word is cleared on reopen').toHaveValue('');
  await page.getByTestId('delete-account-type').fill('DELETE');
  await confirm.click();
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await expect(page.getByTestId('profile-notice')).toHaveText('Your account and everything under it are gone.');
  expect(fake.deleted).toBe(true);
});

test('signed out: one block with Sign in, and no account sections', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await expect(page.getByTestId('signin-google')).toBeVisible();
  await expect(page.getByTestId('profile-connections')).toHaveCount(0);
  await expect(page.getByTestId('profile-danger')).toHaveCount(0);
});

test('390px wide: neither the signed-in nor the signed-out page scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fake = await installFakeSupabase(page, {
    user: { id: '11111111-2222-3333-4444-555555555555', email: 'a.very.long.address.for.testing@example-domain.com' },
    connections: [lichess(), { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: syncedAgo(5), last_error: 'Chess.com did not answer in time; it will be tried again on your next visit' }],
  });
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  expect(await sideways(page)).toBe(0);

  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.reload();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByTestId('connection-chesscom-status')).toContainText('last sync failed');
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: 'test-results/profile-390-signed-in.png', fullPage: true });
});

test('1440 wide: the signed-in page (screenshot)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const fake = await installFakeSupabase(page, { connections: [lichess()] });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: 'test-results/profile-1440-signed-in.png', fullPage: true });
});
