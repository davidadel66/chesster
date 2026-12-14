import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bandLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { heardSounds, installFakeAudio } from './fakes/audio';

// ui-ux ticket 14 (decisions #6): the settings gear in the study pages' header (Explore, Practice, the bot game)
// with Sound on/off and the board's colours, kept on this device under `chess-tree:prefs`, never in the progress
// record; M turns the sound on and off on the study pages; every board in the app takes the board's colours.

const WAIT = { timeout: 15_000 };
const PREFS_KEY = 'chess-tree:prefs';
const PROGRESS_KEY = 'chess-tree:progress';
const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const BAND = oneTree(TREE);

const status = (page: Page) => page.getByTestId('drill-status');
const header = (page: Page) => page.locator('header.app-header');
const gear = (page: Page) => header(page).getByRole('button', { name: 'Settings' });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const soundSwitch = (page: Page) => settings(page).getByRole('switch', { name: 'Sound' });
const swatch = (page: Page, name: string) => settings(page).getByRole('button', { name, exact: true });

/** Practice on the Italian, seed 42; waits for the first "Your move". */
async function openPractice(page: Page): Promise<void> {
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('Your move', WAIT);
}

/** The UCI moves played so far, read back from drill-line's SAN `data-line`. */
async function movesPlayed(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await page.getByTestId('drill-line').getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

/** Your move after `moves` in the tree: the band line's, then the learner move of the node reached. */
function yourMoveAfter(moves: string[]): string {
  const line = bandLine(TREE, BAND);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(BAND.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

/** Plays your next move by clicks and waits for the reply. */
async function playYourMove(page: Page): Promise<void> {
  const moves = await movesPlayed(page);
  const uci = yourMoveAfter(moves);
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
  await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBeGreaterThanOrEqual(moves.length + 2);
  await expect(status(page)).toHaveText('Your move', WAIT);
}

const stored = (page: Page, key: string) =>
  page.evaluate((k) => (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(k), key);

test('Practice: the gear opens Sound and Board; Sound off silences a move and stays off after a reload; M turns it back on', async ({ page }) => {
  await installFakeAudio(page);
  await installFakeSupabase(page);
  await openPractice(page);

  await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(gear(page)).toHaveAttribute('aria-haspopup', 'dialog');
  await gear(page).click();
  await expect(settings(page)).toBeVisible();
  await expect(gear(page)).toHaveAttribute('aria-expanded', 'true');
  // Two rows and no other text: Sound (a switch, focused on opening) and Board (four swatches, wood pressed).
  await expect(settings(page)).toHaveText(/^\s*Sound\s*Board\s*$/);
  await expect(soundSwitch(page)).toBeFocused();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'true');
  for (const [name, pressed] of [['Wood', 'true'], ['Green', 'false'], ['Blue', 'false'], ['Grey', 'false']])
    await expect(swatch(page, name), name).toHaveAttribute('aria-pressed', pressed);

  await soundSwitch(page).click();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'false');
  // Escape closes it and gives focus back to the gear.
  await page.keyboard.press('Escape');
  await expect(settings(page)).toBeHidden();
  await expect(gear(page)).toBeFocused();
  await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');

  await playYourMove(page);
  await page.waitForTimeout(400);
  expect(await heardSounds(page), 'sound off: your move and the reply are silent').toEqual([]);
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'off', board: 'wood' });

  // A reload keeps it off; the switch shows it.
  await page.reload();
  await expect(status(page)).toHaveText('Your move', WAIT);
  await gear(page).click();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await expect(gear(page)).toBeFocused();

  // M turns it back on (also with the gear in focus: M means nothing to a button), and says so to a screen reader.
  await page.keyboard.press('m');
  await expect(page.getByTestId('sound-said')).toHaveText('Sound on');
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'on', board: 'wood' });
  await playYourMove(page);
  await expect.poll(async () => (await heardSounds(page)).map((s) => s.name)).toEqual(['move', 'move']);
  await gear(page).click();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  // M again: off.
  await page.keyboard.press('m');
  await expect(page.getByTestId('sound-said')).toHaveText('Sound off');
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'off', board: 'wood' });
});
