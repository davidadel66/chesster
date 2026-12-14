import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { installFakeSupabase, presetSignedIn, syncedAgo } from './fakes/account';
import type { FakeConnection } from './fakes/account';

// The Profile page as the account hub: the player card, one tile per site with explicit states (loading, a
// failed read with Retry, not connected, connected), Disconnect (in the tile's menu) behind a confirmation that
// counts the games, connecting syncs straight away, Delete account as a quiet link behind a typed "delete", and
// 390px. Supabase and the API are the fake in e2e/fakes/account.ts.

const lichess = (): FakeConnection => ({ platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: new Date().toISOString(), last_error: null });
const games = (platform: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${platform}-${i}`, platform, summary: {} }));

/** Disconnect sits in the connected tile's ··· menu. */
async function disconnectSite(page: Page, site: string) {
  await page.getByTestId(`connection-${site}-menu`).click();
  await page.getByTestId(`disconnect-${site}`).click();
}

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
  // Short text, never the database's own words (ui-ux 04, 10): a read that failed with an answer is the title alone.
  await expect(page.getByTestId('connection-lichess-error')).toHaveText('Didn’t load');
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
  await disconnectSite(page, 'lichess');
  await expect(page.getByTestId('disconnect-dialog')).toBeVisible();
  await expect(page.getByTestId('disconnect-text')).toHaveText('This removes Lichess’s 3 games from chesster.');
  await page.getByTestId('disconnect-cancel').click();
  await expect(page.getByTestId('disconnect-dialog')).toBeHidden();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  expect(fake.requests.some((r) => r.startsWith('DELETE /api/connect'))).toBe(false);
  expect(fake.connections.map((c) => c.platform)).toEqual(['lichess']);

  await disconnectSite(page, 'lichess');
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
  await disconnectSite(page, 'lichess');
  await expect(page.getByTestId('disconnect-text')).toHaveText('This removes all of Lichess’s games from chesster.');
});

test('connecting Chess.com syncs straight away: Syncing…, then the synced text and Your games; a failed sync shows on the row with Retry', async ({ page }) => {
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
  await expect(page.getByTestId('connection-chesscom-menu'), 'the menu waits for the sync').toBeDisabled();
  release();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-chesscom-games')).toHaveText('Your games');
  expect(fake.games).toHaveLength(2);
  await page.getByTestId('connection-chesscom-games').click();
  await expect(page).toHaveURL(/#\/games$/);
});

test('connecting Chess.com syncs month by month: the tile names the month in flight; closing the page mid-way and reopening it carries on and finishes', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  // Games with their site in the summary, as the server stores them: the tile counts by it.
  const [a, b, c] = games('chesscom', 3).map((g, i) => ({ ...g, summary: { source: 'chesscom', playedAt: Date.now() - (i + 1) * 86_400_000, side: 'white', speed: 'rapid', ratings: { white: 1500, black: 1500 }, inBookPlies: 4, needed: [] } }));
  fake.syncChunks = [
    { platform: 'chesscom', month: '2026/11', games: [a] },
    { platform: 'chesscom', month: '2026/10', games: [b] },
    { platform: 'chesscom', month: '2026/09', games: [c] },
  ];
  let releaseSecond = () => {};
  fake.syncCallHolds = [null, new Promise<void>((r) => (releaseSecond = r))];
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.getByTestId('chesscom-username').fill('davidb');
  await page.getByTestId('connect-chesscom').click();
  // The first month has landed; the call for October is held.
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('Syncing · Oct 2026');
  await expect(page.getByTestId('connection-chesscom-count')).toHaveText('1game');
  await expect(page.getByTestId('connection-chesscom-games'), 'not synced yet: no link').toHaveCount(0);
  expect(fake.games).toHaveLength(1);
  expect(fake.connections[0].last_synced_at, 'a first sync under way reads as never synced').toBeNull();

  // The tab closes mid-way and opens again: the site is still due, so the visit carries on where the server stopped.
  let releaseLast = () => {};
  fake.syncCallHolds = [null, new Promise<void>((r) => (releaseLast = r))];
  const before = fake.requests.filter((r) => r === 'POST /api/sync').length;
  await page.reload();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('Syncing · Sep 2026');
  await expect(page.getByTestId('connection-chesscom-count')).toHaveText('2games');
  releaseLast();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-chesscom-count')).toHaveText('3games');
  await expect(page.getByTestId('connection-chesscom-games')).toHaveText('Your games');
  expect(fake.games.map((g) => g.id)).toEqual([a.id, b.id, c.id]);
  expect(fake.requests.filter((r) => r === 'POST /api/sync').length - before, 'the two months left, one call each').toBe(2);
  releaseSecond(); // the closed page's call: nobody is waiting for it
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

// ---- The throttle nobody sees (fast-sync 05): per site, 10 seconds; a failure holds its site 3 seconds.

/** No countdown, on the page or passing through it: every text the page showed while `during` ran. */
async function textsWhile(page: Page, during: () => Promise<void>): Promise<string> {
  await page.evaluate(() => {
    const g = globalThis as unknown as { __seen: string[]; document: { body: { innerText: string } }; MutationObserver: new (f: () => void) => { observe(n: unknown, o: unknown): void } };
    g.__seen = [g.document.body.innerText];
    new g.MutationObserver(() => g.__seen.push(g.document.body.innerText)).observe(g.document.body, { subtree: true, childList: true, characterData: true });
  });
  await during();
  return (await page.evaluate(() => (globalThis as unknown as { __seen: string[] }).__seen)).join('\n');
}

test('connecting Chess.com seconds after Lichess synced syncs it at once, and only it; no countdown shows', async ({ page }) => {
  const at = new Date(Date.now() - 3_000).toISOString();
  const fake = await installFakeSupabase(page, { connections: [{ ...lichess(), last_synced_at: at, last_attempt_at: at }], pendingGames: games('chesscom', 1) });
  fake.syncThrottle = 'on';
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  const seen = await textsWhile(page, async () => {
    await page.getByTestId('chesscom-username').fill('davidb');
    await page.getByTestId('connect-chesscom').click();
    await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now');
  });
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('Chess.com connected as davidb.');
  await expect(page.getByTestId('connection-chesscom-games')).toBeVisible();
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toHaveLength(1);
  expect(fake.siteSyncs, 'Lichess, synced 3 s ago, is left alone').toEqual(['chesscom']);
  expect(fake.games).toHaveLength(1);
  expect(seen).not.toMatch(/starts in|Retry in a minute|less than a minute/);
});

test('a failed sync shows its message and Retry; Retry within its 3 seconds changes nothing and says nothing new; a few seconds later it syncs', async ({ page }) => {
  const fake = await installFakeSupabase(page, { pendingGames: games('chesscom', 2) });
  fake.syncThrottle = 'on';
  fake.syncSiteError = 'Chess.com did not answer';
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.getByTestId('chesscom-username').fill('davidb');
  await page.getByTestId('connect-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('The sync didn’t reach Chess.com.');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('last sync failed: Chess.com did not answer');
  expect(fake.siteSyncs).toEqual(['chesscom']);

  // The site answers again. Retry at once: the server holds the site (its failure is under 3 s old).
  fake.syncSiteError = null;
  fake.aheadMs = 1_000 - (Date.now() - Date.parse(fake.connections[0].last_attempt_at!)); // the server's clock: 1 s after the failure
  const seen = await textsWhile(page, async () => {
    await page.getByTestId('connection-chesscom-sync-retry').click();
    await expect.poll(() => fake.requests.filter((r) => r === 'POST /api/sync').length).toBe(2);
    await expect(page.getByTestId('connection-chesscom-sync-retry')).toBeEnabled();
  });
  expect(fake.siteSyncs, 'Retry 1 s after the failure: the site is not asked').toEqual(['chesscom']);
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('The sync didn’t reach Chess.com.');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('last sync failed: Chess.com did not answer');
  expect(seen).not.toMatch(/starts in|Retry in a minute|less than a minute/);

  fake.aheadMs += 3_000; // 4 s after the failure
  await page.getByTestId('connection-chesscom-sync-retry').click();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-chesscom-games')).toHaveText('Your games');
  expect(fake.siteSyncs, 'Retry 4 s after the failure: asked once').toEqual(['chesscom', 'chesscom']);
  expect(fake.games).toHaveLength(2);
});

test('Sync now on a tile synced seconds ago, beside a site the call does work: that tile says nothing', async ({ page }) => {
  const at = new Date(Date.now() - 3_000).toISOString();
  const chesscom: FakeConnection = { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: syncedAgo(1), last_error: null };
  const fake = await installFakeSupabase(page, { connections: [{ ...lichess(), last_synced_at: at, last_attempt_at: at }, chesscom] });
  fake.syncThrottle = 'on';
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced 1 min ago');
  await page.getByTestId('connection-lichess-menu').click();
  await page.getByTestId('sync-lichess').click();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-lichess-menu')).toBeEnabled();
  expect(fake.siteSyncs).toEqual(['chesscom']);
  await expect(page.getByTestId('connection-lichess-notice'), 'Lichess was held: no “Synced.”').toHaveCount(0);
});

test('a site whose sync failed a minute ago is not tried again by a page load; Sync now tries it', async ({ page }) => {
  const failed: FakeConnection = { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: syncedAgo(40), last_attempt_at: syncedAgo(1), last_error: 'Chess.com did not answer', cursor: { failures: 1 } };
  const fake = await installFakeSupabase(page, { connections: [failed] });
  fake.syncThrottle = 'on';
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('last sync failed: Chess.com did not answer');
  await page.waitForTimeout(500);
  expect(fake.requests.filter((r) => r === 'POST /api/sync'), 'failed 1 min ago: the visit leaves it').toHaveLength(0);
  await page.getByTestId('connection-chesscom-menu').click();
  await page.getByTestId('sync-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-status')).toHaveText('synced just now');
});

test('a database from before migration 0005 (no last_attempt_at): the connections still load, and a stale site syncs', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [{ ...lichess(), last_synced_at: syncedAgo(40) }] });
  fake.noAttemptColumn = true;
  fake.syncThrottle = 'on';
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toHaveLength(1);
  expect(fake.connections[0]).not.toHaveProperty('last_attempt_at');
});

test('the sync on visit: a stale row says Syncing… until it lands, then its synced text; it syncs once', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [{ ...lichess(), last_synced_at: syncedAgo(40) }] });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('Syncing your games…');
  await expect(page.getByTestId('connection-lichess-menu'), 'Disconnect waits for the sync').toBeDisabled();
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-state', 'not-connected');
  release();
  await expect(page.getByTestId('connection-lichess-menu')).toBeEnabled();
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toHaveLength(1);
});

test('back from connecting Lichess with another site stale: the connect’s own sync is the only one, with no wait', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [{ platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: syncedAgo(40), last_error: null }] });
  fake.syncThrottle = 'on';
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

test('Delete account is a quiet link at the bottom, beside Sign out and apart from the card, and needs “delete” typed', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  const foot = page.getByTestId('profile-foot');
  await expect(foot.getByTestId('signout')).toBeVisible();
  await expect(foot.getByTestId('delete-account')).toHaveText('Delete account');
  await expect(page.getByTestId('profile-signed-in').getByTestId('delete-account')).toHaveCount(0);
  const order = await page.locator('[data-testid="profile-signed-in"], [data-testid="profile-connections"], [data-testid="profile-foot"]').evaluateAll((els) =>
    els.map((e) => (e as unknown as { dataset: { testid: string } }).dataset.testid),
  );
  expect(order, 'the account actions come last').toEqual(['profile-signed-in', 'profile-connections', 'profile-foot']);

  await foot.getByTestId('delete-account').click();
  const confirm = page.getByTestId('delete-account-confirm');
  await expect(confirm).toBeDisabled();
  await page.getByTestId('delete-account-type').fill('delet');
  await expect(confirm).toBeDisabled();
  await page.getByTestId('delete-account-type').press('Enter');
  expect(fake.deleted, 'Enter with the wrong word does nothing').toBe(false);
  await page.getByTestId('delete-account-cancel').click();
  expect(fake.deleted).toBe(false);

  await foot.getByTestId('delete-account').click();
  await expect(page.getByTestId('delete-account-type'), 'the typed word is cleared on reopen').toHaveValue('');
  await page.getByTestId('delete-account-type').fill('DELETE');
  await confirm.click();
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await expect(page.getByTestId('profile-notice')).toHaveText('Your account and everything under it are gone.');
  expect(fake.deleted).toBe(true);
});

test('Delete account that fails says so in a short line, never the service’s words (review pages-standards-1)', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  let answer: 'refuse' | 'no answer' = 'refuse';
  // After the fake's own routes, so it answers first.
  await page.route('https://fake.supabase.co/rest/v1/rpc/delete_account', (route) =>
    answer === 'refuse'
      ? route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'permission denied for function delete_account' }) })
      : route.abort(),
  );
  await page.goto('/#/profile');
  const foot = page.getByTestId('profile-foot');
  const deleteOnce = async () => {
    await foot.getByTestId('delete-account').click();
    await page.getByTestId('delete-account-type').fill('delete');
    await page.getByTestId('delete-account-confirm').click();
  };

  await deleteOnce();
  await expect(foot.getByTestId('danger-notice')).toHaveText('Couldn’t delete the account. Try again.');
  answer = 'no answer';
  await deleteOnce();
  await expect(foot.getByTestId('danger-notice')).toHaveText('Accounts are offline right now');
  await expect(foot.getByTestId('danger-notice')).not.toContainText(/fetch|permission/i);
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  expect(fake.deleted).toBe(false);
});

test('signed out: one block with Sign in, and no account sections', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
  await expect(page.getByTestId('signin-google')).toBeVisible();
  await expect(page.getByTestId('profile-connections')).toHaveCount(0);
  await expect(page.getByTestId('profile-foot')).toHaveCount(0);
});

// ---- Card-less (ui-ux 10): the player card is the page's one object; everything else is lines, spacing and type.

/**
 * Each element under `root` that draws a box (a fill, a shadow, a border on more than one side, or a border
 * thicker than a hairline that isn't the 2px ink rule on top), except what `skip` matches (and its insides).
 */
async function boxes(page: Page, root: string, skip: string): Promise<string[]> {
  return page.locator(root).evaluateAll(
    (roots, skipSel) => {
      type El = { matches(s: string): boolean; closest(s: string): unknown; querySelectorAll(s: string): ArrayLike<El>; className: unknown; tagName: string; getAttribute(n: string): string | null };
      const g = globalThis as unknown as { getComputedStyle(el: unknown): Record<string, string> };
      const out: string[] = [];
      for (const r of roots as unknown as El[]) {
        for (const el of [r, ...Array.from(r.querySelectorAll('*'))]) {
          if (el.closest(skipSel)) continue;
          const cs = g.getComputedStyle(el);
          const name = `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''}.${String(el.getAttribute('class') ?? '')}`;
          if (cs.boxShadow !== 'none') out.push(`${name}: shadow ${cs.boxShadow}`);
          if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') out.push(`${name}: fill ${cs.backgroundColor}`);
          if (cs.backgroundImage !== 'none') out.push(`${name}: image ${cs.backgroundImage.slice(0, 40)}`);
          const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((s) => cs[`border${s}Style`] !== 'none' && parseFloat(cs[`border${s}Width`]) > 0);
          if (sides.length > 1) out.push(`${name}: border on ${sides.join(', ')}`);
          for (const s of sides) if (parseFloat(cs[`border${s}Width`]) > 1 && !(s === 'Top' && cs.borderTopWidth === '2px')) out.push(`${name}: a ${cs[`border${s}Width`]} ${s} border`);
        }
      }
      return out;
    },
    skip,
  );
}

test('signed out: no made-up figures beside the board (no “87%”, no floating Synced pill); the perk pills are gone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installFakeSupabase(page);
  await page.goto('/#/profile');
  const out = page.getByTestId('profile-signed-out');
  await expect(out).toBeVisible();
  await expect(page.locator('.pf-signin-visual .hero-board'), 'the tilted board stays').toBeVisible();
  await expect(out.getByText('87%')).toHaveCount(0);
  await expect(out.getByText(/Your games|After book|Middle/)).toHaveCount(0);
  await expect(page.locator('.pf-signin-visual').getByText('Synced')).toHaveCount(0);
  // The page is the title, Google's button and the email field (ui-ux 10: the perks went, rather than a line under the title).
  await expect(out.getByText(/Games analysed|Streak kept/)).toHaveCount(0);
  await expect(out.locator('li')).toHaveCount(0);
});

test('signed out: “Check your inbox” after sending is one line on the page with Resend, no box', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installFakeSupabase(page);
  await page.goto('/#/profile');
  await page.getByTestId('signin-email').fill('david@example.com');
  await page.getByTestId('signin-email-send').click();
  const sent = page.getByTestId('signin-sent');
  await expect(sent).toContainText('Check your inbox');
  await expect(sent.getByTestId('signin-sent-to')).toHaveText('david@example.com');
  await expect(sent.getByTestId('signin-resend')).toHaveText('Resend');
  expect((await sent.boundingBox())!.height, 'one line').toBeLessThan(28);
  expect(await boxes(page, '[data-testid="signin-sent"]', '.never'), 'no box').toEqual([]);
});

test('signed out: “Check your inbox” stays one line with a long address: the address gives way, Resend and Change stay (review pages-spec-2)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installFakeSupabase(page);
  const address = 'firstname.lastname@company.com';
  for (const [width, height] of [
    [1440, 900],
    [1100, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('about:blank');
    await page.goto('/#/profile');
    await page.getByTestId('signin-email').fill(address);
    await page.getByTestId('signin-email-send').click();
    const sent = page.getByTestId('signin-sent');
    await expect(sent).toContainText('Check your inbox');
    await expect(sent.getByTestId('signin-sent-to'), 'the whole address on hover').toHaveAttribute('title', address);
    expect((await sent.boundingBox())!.height, `one line at ${width}`).toBeLessThan(28);
    const top = async (id: string) => Math.round((await sent.getByTestId(id).boundingBox())!.y);
    expect(await top('signin-resend'), `Resend on the address's line at ${width}`).toBe(await top('signin-sent-to'));
    expect(await top('signin-change'), `Change on it too at ${width}`).toBe(await top('signin-sent-to'));
  }
  // On a phone the links may wrap under the address, inside the width.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('about:blank');
  await page.goto('/#/profile');
  await page.getByTestId('signin-email').fill(address);
  await page.getByTestId('signin-email-send').click();
  await expect(page.getByTestId('signin-resend')).toBeVisible();
  expect(await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document.documentElement.scrollWidth)).toBe(390);
});

/** What may draw a box on the signed-in page: the player card (the one object), what floats, and marks that aren't surfaces. */
const NOT_SURFACES = [
  '[data-testid="profile-signed-in"]', // the player card
  'dialog',
  '.pf-menu-list', // the ··· menu's popover
  '.pf-mark', // a site's logo
  '.pf-verified', // the verified tick
  '.pf-live-dot', // the sync state's dot
  '.pf-bar', // the analysis bar (track and fill)
  'input', // borders only on inputs
].join(', ');

test('signed in: the player card is the only surface; each site is an open column under a 2px ink rule', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fake = await installFakeSupabase(page, {
    connections: [lichess(), { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: new Date().toISOString(), last_error: null }],
    games: [rated('l1', 'lichess', 'blitz', 1, 1847), rated('c1', 'chesscom', 'rapid', 3, 1720)],
  });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('connection-chesscom')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByTestId('connection-lichess-games')).toBeVisible();
  await expect(page.getByTestId('profile-signed-in')).toHaveCSS('background-image', /gradient/);
  expect(await boxes(page, 'main', NOT_SURFACES), 'nothing else draws a box').toEqual([]);
  for (const site of ['lichess', 'chesscom']) {
    const column = page.getByTestId(`connection-${site}`);
    await expect(column).toHaveCSS('border-top', /^2px solid rgb\(28, 25, 23\)/); // --text
    await expect(column).toHaveCSS('box-shadow', 'none');
    await expect(column).toHaveCSS('border-radius', '0px');
  }
  // The ··· menu keeps its popover.
  await page.getByTestId('connection-lichess-menu').click();
  await expect(page.locator('.pf-menu-list')).toHaveCSS('box-shadow', /rgba/);
});

// Accounts offline (ui-ux 04): with the account service down (a paused project), a sign-in says so on the page
// instead of leaving for a browser error; the probe runs only on a press or a submit.
const healthChecks = (fake: { requests: string[] }) => fake.requests.filter((r) => r.includes('/auth/v1/health'));

test('accounts down: Continue with Google stays on the profile, says accounts are offline, and can be pressed again', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  fake.authDown = true;
  await page.goto('/#/profile');
  const google = page.getByTestId('signin-google');
  await google.click();
  await expect(page.getByTestId('profile-notice')).toHaveText('Accounts are offline right now');
  await expect(page.getByTestId('profile-notice')).toHaveAttribute('data-kind', 'error');
  await expect(page).toHaveURL(/#\/profile$/);
  await expect(google).toBeEnabled();
  expect(fake.requests.filter((r) => r.includes('/auth/v1/authorize')), 'never sent to the provider').toEqual([]);
  expect(healthChecks(fake)).toHaveLength(1);
  // Back up: the same button signs in.
  fake.authDown = false;
  await google.click();
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
});

test('accounts down: sending the email link says accounts are offline and sends nothing; the field stays to send again', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  fake.authDown = true;
  await page.goto('/#/profile');
  await page.getByTestId('signin-email').fill('david@example.com');
  await page.getByTestId('signin-email-send').click();
  await expect(page.getByTestId('profile-notice')).toHaveText('Accounts are offline right now');
  await expect(page.getByTestId('signin-sent')).toHaveCount(0);
  await expect(page.getByTestId('signin-email')).toHaveValue('david@example.com');
  expect(fake.otpSentTo).toEqual([]);
  expect(fake.requests.filter((r) => r.includes('/auth/v1/otp')), 'no link asked for').toEqual([]);
  fake.authDown = false;
  await page.getByTestId('signin-email-send').click();
  await expect(page.getByTestId('signin-sent')).toContainText('Check your inbox');
  await expect(page.getByTestId('profile-notice')).toHaveCount(0);
  expect(fake.otpSentTo).toEqual(['david@example.com']);
});

test('a refused link shows a short line, never the service’s words: a rate limit asks for a minute', async ({ page }) => {
  await installFakeSupabase(page);
  await page.route('https://fake.supabase.co/auth/v1/otp**', (route) =>
    route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 42 seconds.' }) }),
  );
  await page.goto('/#/profile');
  await page.getByTestId('signin-email').fill('david@example.com');
  await page.getByTestId('signin-email-send').click();
  await expect(page.getByTestId('profile-notice')).toHaveText('Wait a minute, then try again');
});

test('the probe runs only on a press or a submit: loading the profile and My Games, signed out or in, asks nothing of it', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [lichess()] });
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await page.goto('/#/games');
  await expect(page.getByTestId('games-signed-out')).toBeVisible();
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.reload();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  await page.goto('/#/games');
  await expect(page.getByTestId('games-empty')).toBeVisible();
  expect(healthChecks(fake)).toEqual([]);
});

// A rated game as the sync stores it: the player's rating on their side, the speed, when it was played.
const DAY = 86_400_000;
const rated = (id: string, platform: 'lichess' | 'chesscom', speed: string, daysAgo: number, rating: number) => ({
  id,
  platform,
  summary: { source: platform, playedAt: Date.now() - daysAgo * DAY, side: 'black', speed, ratings: { white: 1500, black: rating }, inBookPlies: 4, needed: [] },
});

test('the player card: name, email, since when, a rating row per site with its 30-day change, the numbers and the last 28 days', async ({ page }) => {
  const today = new Date();
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const known = { state: 'known', clean: 3, due: '2099-01-01', last: Date.now() };
  const remote = {
    version: 1,
    moves: { a: known, b: known, c: { ...known, state: 'learning' } },
    openingIndex: { italian: { moves: ['a', 'c'], punishes: [] }, french: { moves: ['b'], punishes: [] } },
    days: { [ymd(today)]: { reviews: 20, goal: 20 }, [ymd(yesterday)]: { reviews: 4, goal: 20 } },
    goal: 20,
  };
  const fake = await installFakeSupabase(page, {
    remote,
    connections: [lichess(), { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: new Date().toISOString(), last_error: null }],
    games: [
      rated('l1', 'lichess', 'blitz', 1, 1847),
      rated('l2', 'lichess', 'blitz', 40, 1835),
      rated('l3', 'lichess', 'rapid', 2, 1700),
      rated('c1', 'chesscom', 'rapid', 3, 1720),
    ],
  });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  const card = page.getByTestId('profile-signed-in');
  await expect(card.getByTestId('profile-name')).toHaveText('david');
  await expect(card.getByTestId('profile-email')).toHaveText('david@example.com');
  await expect(card.getByTestId('profile-since')).toHaveText(/^Since (Sep|Oct) 2026$/); // the fake account was made 2026-10-01T00:00Z, local time either side
  // Text rows (ui-ux 10): site · speed, the rating, the trend's arrow in its colour; no chip boxes.
  const lichessRating = card.getByTestId('profile-rating-lichess');
  await expect(lichessRating).toHaveText('Lichess · Blitz1847↑up 12');
  await expect(lichessRating.locator('[data-trend="up"]')).toHaveCSS('color', 'rgb(74, 222, 128)'); // --rating-up
  await expect(card.getByTestId('profile-rating-chesscom'), 'no game 30 days older: no change').toHaveText('Chess.com · Rapid1720');
  expect(await boxes(page, '[data-testid^="profile-rating-"]', '.never'), 'no chip boxes').toEqual([]);
  await expect(card.getByTestId('profile-streak')).toHaveText('1');
  await expect(card.getByTestId('profile-known')).toHaveText('2');
  await expect(card.getByTestId('profile-openings')).toHaveText('2');
  await expect(card.getByTestId('profile-days')).toHaveAttribute('aria-label', 'Practised 2 of the last 28 days');
  await expect(card.locator('[data-testid="profile-days"] span[data-met]')).toHaveCount(1);
  await expect(page.getByTestId('connection-lichess-count')).toHaveText('3games');
  await expect(page.getByTestId('connection-chesscom-count')).toHaveText('1game');
  await expect(page.getByRole('heading', { level: 2, name: 'Sites' })).toBeVisible();
});

test('a new account (nothing connected): the first run on the page, no box (a heading and the connect actions), dashes for the numbers, no rating', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // a still screenshot
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByRole('heading', { level: 2, name: 'Bring your games' })).toBeVisible();
  await expect(page.getByTestId('connect-lichess')).toBeVisible();
  await expect(page.getByTestId('chesscom-username')).toBeVisible();
  for (const site of ['lichess', 'chesscom']) await expect(page.getByTestId(`connection-${site}`)).toHaveAttribute('data-state', 'not-connected');
  // The connect actions are the controls on it; nothing holds them in a box.
  expect(await boxes(page, 'main', `${NOT_SURFACES}, .pf-connect-lichess, .pf-cc-connect`), 'no box').toEqual([]);
  const sites = page.getByTestId('profile-connections');
  await expect(sites.locator('p'), 'no description line').toHaveCount(0);
  for (const stat of ['profile-streak', 'profile-known', 'profile-openings', 'profile-analysed']) await expect(page.getByTestId(stat)).toHaveText('—');
  await expect(page.locator('[data-testid^="profile-rating-"]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/profile-1440-new.png', fullPage: true });
});

test('Chess.com: a malformed username is caught on the field, the server’s answer shows on the tile', async ({ page }) => {
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.getByTestId('chesscom-username').fill('david b');
  await expect(page.getByTestId('chesscom-username-problem')).toHaveText('2–30 letters, digits, _ or -');
  await expect(page.getByTestId('connect-chesscom')).toBeDisabled();
  await page.getByTestId('chesscom-username').fill('nobody');
  await expect(page.getByTestId('chesscom-username-problem')).toHaveCount(0);
  await page.getByTestId('connect-chesscom').click();
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('No Chess.com player called nobody');
  expect(fake.requests.filter((r) => r === 'POST /api/connect/chesscom')).toHaveLength(1);
});

test('the tile menu’s Sync now syncs that site, and Escape closes the menu', async ({ page }) => {
  const fake = await installFakeSupabase(page, { connections: [lichess()], pendingGames: [rated('l9', 'lichess', 'blitz', 0, 1850)] });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.getByTestId('connection-lichess-menu').click();
  await expect(page.getByTestId('sync-lichess')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('sync-lichess')).toHaveCount(0);
  await expect(page.getByTestId('connection-lichess-menu')).toBeFocused();
  await page.getByTestId('connection-lichess-menu').click();
  await page.getByTestId('sync-lichess').click();
  await expect(page.getByTestId('connection-lichess-notice')).toHaveText('Synced.');
  await expect(page.getByTestId('connection-lichess-count')).toHaveText('1game');
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toHaveLength(1);
});

test('390px wide: no state scrolls sideways (signed out, link sent, new account, signed in)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' }); // still screenshots
  const fake = await installFakeSupabase(page, {
    user: { id: '11111111-2222-3333-4444-555555555555', email: 'a.very.long.address.for.testing@example-domain.com' },
  });
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: 'test-results/profile-390-signed-out.png', fullPage: true });
  await page.getByTestId('signin-email').fill('a.very.long.address.for.testing@example-domain.com');
  await page.getByTestId('signin-email-send').click();
  await expect(page.getByTestId('signin-sent')).toBeVisible();
  expect(await sideways(page)).toBe(0);

  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.reload();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'not-connected');
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: 'test-results/profile-390-new.png', fullPage: true });

  fake.connections = [lichess(), { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: syncedAgo(5), last_attempt_at: syncedAgo(0), last_error: 'Chess.com did not answer in time; it will be tried again on your next visit' }];
  fake.games = [rated('l1', 'lichess', 'blitz', 1, 1847), rated('l2', 'lichess', 'blitz', 40, 1835), rated('c1', 'chesscom', 'rapid', 1, 1720)];
  await page.reload();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByTestId('connection-chesscom-status')).toContainText('last sync failed');
  await expect(page.getByTestId('profile-rating-lichess')).toBeVisible();
  expect(await sideways(page)).toBe(0);
  const [lichessColumn, chesscomColumn] = [await page.getByTestId('connection-lichess').boundingBox(), await page.getByTestId('connection-chesscom').boundingBox()];
  expect(chesscomColumn!.y, 'the site columns stack').toBeGreaterThan(lichessColumn!.y + lichessColumn!.height);
  expect(chesscomColumn!.x).toBe(lichessColumn!.x);
  expect(await boxes(page, 'main', NOT_SURFACES), 'no boxes at 390 either').toEqual([]);
  await page.screenshot({ path: 'test-results/profile-390-signed-in.png', fullPage: true });
});

test('1440 wide: the signed-out and signed-in pages (screenshots)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const fake = await installFakeSupabase(page, { connections: [lichess()], games: [rated('l1', 'lichess', 'blitz', 1, 1847), rated('l2', 'lichess', 'blitz', 40, 1835)] });
  await page.emulateMedia({ reducedMotion: 'reduce' }); // still screenshots
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: 'test-results/profile-1440-signed-out.png', fullPage: true });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await page.reload();
  await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByTestId('profile-rating-lichess')).toBeVisible();
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: 'test-results/profile-1440-signed-in.png', fullPage: true });
});
