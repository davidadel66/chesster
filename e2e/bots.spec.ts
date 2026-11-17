import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { sanToUci } from '../src/games/lichess';
import { matchGame } from '../src/games/match';
import type { GameSummary } from '../src/progress/progress';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeGame } from './fakes/account';

// One-tree ticket 04 (spec "Bots at your rating"): "Play on" starts a bot game at your rating — the account's
// games when signed in (fake Supabase seeds them), the record's when signed out. A scripted engine worker (through
// `?engine=`) records the UCI options the game sets and never moves; Resign ends the game, which is summarised
// with the bot's rating.

const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const band = oneTree(TREE);
const leaf = (() => {
  let id = band.nodes.root.children[0];
  while (band.nodes[id].children.length) id = band.nodes[id].children[0];
  return id;
})();

const BOT_ENGINE_URL = '/e2e-bot-engine.js';
const BOT_LOG_URL = '/e2e-bot-engine-log';
const SCRIPT = `
onmessage = (e) => {
  const cmd = String(e.data);
  fetch(${JSON.stringify(BOT_LOG_URL)}, { method: 'POST', body: cmd });
  if (cmd === 'uci') postMessage('uciok');
  else if (cmd === 'isready') postMessage('readyok');
  else if (cmd.startsWith('go nodes')) postMessage('bestmove (none)');
};`;

/** Serves the scripted worker; returns the commands it received, in order. */
async function installBotEngine(page: Page): Promise<string[]> {
  const commands: string[] = [];
  await page.route(
    (url) => url.pathname === BOT_ENGINE_URL,
    (route) => route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body: SCRIPT }),
  );
  await page.route(
    (url) => url.pathname === BOT_LOG_URL,
    (route) => {
      commands.push(route.request().postData() ?? '');
      return route.fulfill({ status: 204 });
    },
  );
  return commands;
}

/** An imported game as the server stores it: you played White at `rating`, a day ago. */
function imported(id: string, platform: 'lichess' | 'chesscom', speed: 'rapid' | 'blitz', rating: number): FakeGame {
  const game = { id, playedAt: Date.now() - 86_400_000, side: 'white' as const, rating, moves: sanToUci(['e4', 'e5', 'Nf3', 'Nc6']), result: 'win' as const, speed, ratings: { white: rating, black: 1500 } };
  return { id, platform, summary: matchGame(game, TREE, platform) };
}

const RECORD_KEY = 'chess-tree:progress';
const storedBotGame = (page: Page) =>
  page.evaluate((key) => {
    const raw = (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(key);
    const games = (JSON.parse(raw ?? '{}') as { games?: Record<string, GameSummary> }).games ?? {};
    return Object.entries(games).find(([id]) => id.startsWith('bot-'))?.[1] ?? null;
  }, RECORD_KEY);

/** Opens the line's end, plays on, checks the bot's label and the options sent, resigns, and returns the stored game. */
async function playOnAndResign(page: Page, commands: string[], label: string, options: string[]): Promise<GameSummary> {
  // The strength is fixed when the game starts: until the account's games have been read, a game starts at the
  // record's rating, so back out and play on again until the label shows yours.
  await expect(async () => {
    commands.length = 0;
    await page.getByTestId('play-on').click();
    const shown = await page.locator('.practice-side').first().textContent();
    if (shown !== `Bot · ${label}`) {
      await page.getByTestId('game-exit').click();
      throw new Error(`the bot reads "${shown}"`);
    }
  }).toPass({ timeout: 10_000 });
  await expect.poll(() => commands.filter((c) => c.startsWith('setoption')), { message: 'the strength sent to the engine' }).toEqual(options);
  await page.getByTestId('game-resign').click();
  await expect.poll(() => storedBotGame(page), { message: 'the bot game is saved' }).not.toBeNull();
  return (await storedBotGame(page))!;
}

/** Signed in with these games, at the end of the Italian's first line. */
async function signedInAt(page: Page, games: FakeGame[]): Promise<string[]> {
  const fake = await installFakeSupabase(page, { games });
  await presetSignedIn(page, fake);
  const commands = await installBotEngine(page);
  await page.goto(`/?engine=${BOT_ENGINE_URL}#/learn/italian?node=${leaf}`);
  await expect(page.getByTestId('end-of-line')).toBeVisible();
  return commands;
}

test('bots at your rating: signed in with a Lichess rapid 1650 game, the bot plays at "about 1650" (UCI_Elo 1650) and the game is summarised at 1650', async ({ page }) => {
  const commands = await signedInAt(page, [imported('lichess-1', 'lichess', 'rapid', 1650)]);
  const game = await playOnAndResign(page, commands, 'about 1650', ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 1650']);
  expect(game.source).toBe('bot');
  expect(game.ratings).toEqual({ white: null, black: 1650 });
});

test('bots at your rating: signed in with a Chess.com rapid 1100 game, the bot plays at "about 1500" (0.74 · 1100 + 690 = 1504, to the nearest 50)', async ({ page }) => {
  const commands = await signedInAt(page, [imported('chesscom-1', 'chesscom', 'rapid', 1100)]);
  const game = await playOnAndResign(page, commands, 'about 1500', ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 1500']);
  expect(game.ratings).toEqual({ white: null, black: 1500 });
});

test('bots at your rating: signed out with no games, the bot plays at Skill 0, "about 1300", and the game is summarised at 1300', async ({ page }) => {
  await installFakeSupabase(page);
  const commands = await installBotEngine(page);
  await page.goto(`/?engine=${BOT_ENGINE_URL}#/learn/italian?node=${leaf}`);
  await expect(page.getByTestId('end-of-line')).toBeVisible();
  const game = await playOnAndResign(page, commands, 'about 1300', ['setoption name Skill Level value 0']);
  expect(game.ratings).toEqual({ white: null, black: 1300 });
});
