import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { localDate } from '../src/progress/progress';
import type { MoveMemory } from '../src/progress/progress';
import { punishKeys, yourMoveKeys } from '../src/tree/annotations';
import { materialDiff } from '../src/tree/material';
import { oneTree } from '../src/tree/types';
import type { MastersFile } from '../src/tree/types';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeConnection } from './fakes/account';
import { NINE_GAMES, analysedFixtures } from './fakes/analysis';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';
import { storePrefs, storeProgress } from './fakes/storage';
import { clickMove, linePlayed, playLine, sansPlayed, status, treeOf } from './practice';

// Every route and state the app shows, set up the same way wherever a spec or script walks them all: `npm run shots`
// (e2e/shots/routes.shots.ts), the axe check (e2e/a11y.spec.ts), the dark theme (e2e/dark.spec.ts), the visual
// baselines (e2e/visual.spec.ts) and the specs that open one of them. Each `open` seeds what the screen needs (the
// progress record, the fake Supabase, the scripted engine), loads it and waits until it is drawn.

const OPPONENT_WAIT = { timeout: 15_000 };

const mastersOf = (id: string) => JSON.parse(readFileSync(new URL(`../src/data/${id}.masters.json`, import.meta.url), 'utf8')) as MastersFile;

/** The two pictures that move on their own, masked in a shot: the gallery's WebGL stage, the landing's hero loop. */
export const movingPictures = (page: Page): Locator[] => [page.locator('.g-canvas'), page.getByTestId('landing').locator('.hero-board')];

/** Practice on `opening` (seed 42; the Italian's first line is the Fried Liver), after a full load; waits for "Your move". */
async function openPractice(page: Page, opening = 'italian'): Promise<void> {
  await installFakeSupabase(page);
  await load(page, `/?seed=42#/learn/${opening}?mode=practice`, 'drill-status');
  await expect(status(page)).toHaveText('Your move', OPPONENT_WAIT);
}

/** Practice on the Italian, then Masters: its first master game, at your first guess. */
async function openMasters(page: Page): Promise<void> {
  await openPractice(page);
  // On a phone the toggle is in the sheet the line's name opens (ui-ux 19).
  const sheetName = page.getByTestId('practice-line-name').getByRole('button');
  if ((await sheetName.count()) > 0) await sheetName.click();
  await page.getByTestId('practice-kind-masters').first().click();
  await expect(page.getByTestId('guess-status')).toHaveText('Your move', OPPONENT_WAIT);
}

/** A full load of `url` (a hash-only `goto` would not reload the app), then waits for `ready`. */
async function load(page: Page, url: string, ready: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(url);
  // The gallery's lazy chunk and its three.js stage under SwiftShader can take several seconds.
  await expect(page.getByTestId(ready).first()).toBeVisible({ timeout: 30_000 });
}

const DAY = 86_400_000;

/**
 * A record that has practised the Italian and the Queen's Gambit as White and the Sicilian as Black: some moves
 * Known, some Learning (a few due today), a tally for today and a three-day streak.
 */
function practisedRecord(now: number) {
  const moves: Record<string, MoveMemory> = {};
  const openingIndex: Record<string, { moves: string[]; punishes: string[] }> = {};
  for (const [id, known, learning] of [
    ['italian', 8, 6],
    ['queens-gambit', 3, 5],
    ['sicilian', 4, 4],
  ] as const) {
    const tree = treeOf(id);
    const band = oneTree(tree);
    const keys = yourMoveKeys(tree, band);
    openingIndex[id] = { moves: keys, punishes: punishKeys(band) };
    keys.slice(0, known).forEach((k) => (moves[k] = { state: 'known', clean: 3, due: localDate(now + 20 * DAY), last: now - 2 * DAY }));
    keys.slice(known, known + learning).forEach((k, i) => (moves[k] = { state: 'learning', clean: 1, due: localDate(now + (i % 2 === 0 ? 0 : 3) * DAY), last: now - DAY }));
  }
  const days: Record<string, { reviews: number; goal: 20 }> = {};
  for (let d = 0; d < 3; d++) days[localDate(now - d * DAY)] = { reviews: d === 0 ? 12 : 20, goal: 20 };
  return { version: 1, moves, openingIndex, days, goal: 20 };
}

const lichess = (now: number): FakeConnection => ({ platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: new Date(now).toISOString(), last_error: null });
const chesscom = (now: number): FakeConnection => ({ platform: 'chesscom', username: 'david_chess', verified: true, last_synced_at: new Date(now).toISOString(), last_error: null });
const EMPTY_RECORD = { version: 1, moves: {}, index: {}, days: {}, goal: 20 };

/**
 * When a screen is opened. `now` (ms) is the page's clock when the caller has fixed it (`page.clock`, the visual
 * baselines): the seeded record, the games and the fake server's clock are dated from it, so a screen that shows
 * dates or counts due moves reads the same whatever day it runs. Without it, the real time.
 */
export interface OpenAt {
  now?: number;
}

export interface Screen {
  /** File-safe name: the shot is `<name>-<w>x<h>.png`. */
  name: string;
  /** Seeds what the screen needs, loads it and waits until it is drawn. */
  open(page: Page, at?: OpenAt): Promise<void>;
  /** Shoot the whole page, not just the viewport. */
  fullPage?: boolean;
}

export const SCREENS: Screen[] = [
  {
    name: 'landing',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/', 'landing');
    },
  },
  {
    // Scrolled to the bottom so the lazy StoryBelowFold chunk and every reveal render, then shot whole.
    name: 'landing-full',
    fullPage: true,
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/', 'landing');
      await page.mouse.wheel(0, 20_000);
      await expect(page.getByTestId('cta-openings')).toBeVisible({ timeout: 15_000 });
      for (const section of await page.getByTestId('landing-section').all()) await section.scrollIntoViewIfNeeded();
      await page.evaluate(() => (globalThis as unknown as { scrollTo(x: number, y: number): void }).scrollTo(0, 0));
    },
  },
  {
    name: 'gallery-white',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/openings', 'gallery');
    },
  },
  {
    name: 'gallery-black',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/openings/black', 'gallery');
    },
  },
  {
    name: 'explore',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/learn/italian', 'mode-explore');
      await expect(page.locator('[data-square="e4"]').first()).toBeVisible();
    },
  },
  {
    name: 'practice',
    open: async (page) => {
      await openPractice(page);
    },
  },
  {
    name: 'practice-end',
    open: async (page) => {
      await openPractice(page);
      await playLine(page);
    },
  },
  {
    name: 'practice-black',
    open: async (page) => {
      await openPractice(page, 'sicilian');
    },
  },
  {
    // The settings gear's popover open (ui-ux 14), the green board picked.
    name: 'practice-settings',
    open: async (page) => {
      await storePrefs(page, { sound: 'off', board: 'green' });
      await openPractice(page);
      await page.getByTestId('settings-gear').click();
      await expect(page.getByTestId('settings-pop')).toBeVisible();
    },
  },
  {
    // A downloaded piece set (ui-ux 26): chessnut's pictures on the Practice board, the popover open on its swatch.
    name: 'practice-pieces',
    open: async (page) => {
      await storePrefs(page, { sound: 'off', board: 'wood', pieces: 'chessnut' });
      await openPractice(page);
      await expect(page.locator('.practice-board [data-piece] img').first()).toBeVisible();
      await page.getByTestId('settings-gear').click();
      await expect(page.getByTestId('settings-pop')).toBeVisible();
    },
  },
  {
    // celtic's pictures in Explore (ui-ux 26): the board, the tree's mini boards and the material row, at a node
    // where one side is up material.
    name: 'explore-pieces',
    open: async (page) => {
      await installFakeSupabase(page);
      await storePrefs(page, { sound: 'off', board: 'wood', pieces: 'celtic' });
      const tree = oneTree(treeOf('italian'));
      const node = Object.values(tree.nodes).find((n) => {
        const d = materialDiff(n.fen);
        return d.white.length + d.black.length > 0;
      })!;
      await load(page, `/#/learn/italian?node=${node.id}`, 'mode-explore');
      await expect(page.getByTestId('material-icon').first()).toBeVisible(OPPONENT_WAIT);
    },
  },
  {
    // The opening switcher open on the study header (ui-ux 17).
    name: 'practice-switcher',
    open: async (page) => {
      await openPractice(page);
      await page.getByTestId('opening-switch').click();
      await expect(page.getByTestId('opening-menu')).toBeVisible();
    },
  },
  {
    // Explore's "?" sheet open, the board flipped (ui-ux 17).
    name: 'explore-keys',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/learn/italian', 'mode-explore');
      await expect(page.locator('[data-square="e4"]').first()).toBeVisible();
      await page.keyboard.press('f');
      await page.keyboard.press('?');
      await expect(page.getByTestId('keys-sheet')).toBeVisible();
    },
  },
  {
    // The move field "/" opens, with an illegal entry refused, and a ring on e4 (ui-ux 24).
    name: 'practice-typed',
    open: async (page) => {
      await openPractice(page);
      await page.locator('.practice-board [data-square="e4"]').click({ button: 'right' });
      await page.keyboard.press('/');
      await page.keyboard.type('Nf9');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('textbox', { name: 'Type a move' })).toHaveAttribute('aria-invalid', 'true');
    },
  },
  {
    name: 'progress-empty',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/progress', 'progress-page');
    },
  },
  {
    // The first run (ui-ux 18): the side, then Black's seven openings.
    name: 'start',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/start', 'start-sides');
    },
  },
  {
    name: 'start-black',
    fullPage: true,
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/start?side=black', 'start-openings');
    },
  },
  {
    name: 'progress',
    fullPage: true,
    open: async (page, at) => {
      await storeProgress(page, practisedRecord(at?.now ?? Date.now()));
      await installFakeSupabase(page);
      await load(page, '/#/progress', 'progress-page');
    },
  },
  {
    name: 'games-out',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/games', 'games-page');
    },
  },
  {
    name: 'games',
    fullPage: true,
    open: async (page, at) => {
      const now = at?.now ?? Date.now();
      const fixtures = analysedFixtures(now, NINE_GAMES);
      const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [lichess(now)], games: fixtures.games, analysis: fixtures.analysis });
      fake.aheadMs = now - Date.now(); // the fake server's clock is the page's
      await presetSignedIn(page, fake);
      await load(page, '/#/games', 'book-body');
    },
  },
  {
    name: 'profile-out',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/profile', 'profile-page');
    },
  },
  {
    name: 'profile',
    fullPage: true,
    open: async (page, at) => {
      const now = at?.now ?? Date.now();
      const fixtures = analysedFixtures(now, NINE_GAMES);
      const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [lichess(now), chesscom(now)], games: fixtures.games, analysis: fixtures.analysis });
      fake.aheadMs = now - Date.now();
      await presetSignedIn(page, fake);
      await load(page, '/#/profile', 'profile-signed-in');
      await expect(page.getByTestId('profile-connections')).toBeVisible();
    },
  },
  {
    // A new account: nothing connected yet ("Bring your games").
    name: 'profile-new',
    fullPage: true,
    open: async (page) => {
      const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD });
      await presetSignedIn(page, fake);
      await load(page, '/#/profile', 'profile-signed-in');
      await expect(page.getByTestId('connection-lichess')).toHaveAttribute('data-state', 'not-connected');
    },
  },
  {
    name: 'credits',
    fullPage: true,
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/credits', 'credits-page');
    },
  },
  {
    name: 'not-found',
    open: async (page) => {
      await installFakeSupabase(page);
      await load(page, '/#/learn/nope', 'not-found');
    },
  },
  {
    // Practice's Masters (ui-ux 25): the Italian's first master game, your first guess.
    name: 'practice-masters',
    open: async (page) => {
      await openMasters(page);
    },
  },
  {
    // A master game to its end: the master's moves guessed, every third Skip; "n of m guessed" and Next game.
    name: 'practice-masters-end',
    open: async (page) => {
      await openMasters(page);
      const chess = new Chess();
      const ucis = mastersOf('italian').games[0].sans.map((san) => {
        const m = chess.move(san);
        return m.from + m.to + (m.promotion ?? '');
      });
      const status = page.getByTestId('guess-status');
      for (let k = 0; (await status.textContent()) === 'Your move'; k++) {
        const plies = async () => (await sansPlayed(page, 'guess-line')).length;
        const n = await plies();
        if (k % 3 === 2) await page.getByTestId('guess-skip').click();
        else await clickMove(page, ucis[n]);
        await expect(status).toHaveText(/^(Your move|\d+ of \d+ guessed)$/, OPPONENT_WAIT);
        await expect.poll(plies, OPPONENT_WAIT).toBeGreaterThan(n);
        await expect(status).toHaveText(/^(Your move|\d+ of \d+ guessed)$/, OPPONENT_WAIT);
      }
      await expect(page.getByTestId('guess-outcome')).toBeVisible();
    },
  },
  {
    // Practice → a line's end → Play on, with the scripted bot (it plays the first legal move): your move after its reply.
    name: 'bot-game',
    open: async (page) => {
      await installFakeSupabase(page);
      await installScriptedBot(page, plainBot());
      await load(page, `/?seed=42&engine=${SCRIPTED_BOT_URL}#/learn/italian?mode=practice`, 'drill-status');
      await playLine(page);
      await page.getByTestId('practice-play-on').click();
      await expect(page.getByTestId('game-turn')).toHaveText('Your move', OPPONENT_WAIT);
    },
  },
  {
    // The bot game over (ui-ux 11): one move past the book, which the scripted engine scores 2.8 pawns worse than
    // its first legal move, then Resign: the result, the score and the costliest move.
    name: 'bot-game-over',
    open: async (page) => {
      const evals = new Map<string, number>();
      const best = new Map<string, string>();
      await installFakeSupabase(page);
      await installScriptedBot(page, plainBot(evals, best));
      await load(page, `/?seed=42&engine=${SCRIPTED_BOT_URL}#/learn/italian?mode=practice`, 'drill-status');
      await playLine(page);
      await page.getByTestId('practice-play-on').click();
      await expect(page.getByTestId('game-turn')).toHaveText('Your move', OPPONENT_WAIT);
      const chess = new Chess((await linePlayed(page, 'game-line')).fen);
      const moves = chess.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')).sort();
      const [better, played] = [moves[0], moves.at(-1)!];
      evals.set(chess.fen(), 30);
      best.set(chess.fen(), better);
      chess.move({ from: played.slice(0, 2), to: played.slice(2, 4), promotion: played[4] });
      evals.set(chess.fen(), -250);
      await clickMove(page, played);
      await expect(page.getByTestId('game-turn')).toHaveText('Your move', OPPONENT_WAIT);
      await page.getByTestId('game-resign').click();
      await expect(page.getByTestId('game-worst')).toBeVisible(OPPONENT_WAIT);
    },
  },
];
