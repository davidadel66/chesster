import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { bandLine, mainLineLeaf } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { BandTree, OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';
import type { BotAnswer } from './fakes/engine';

// Practice's helpers, shared by every spec that plays on a shell (Practice, the bot game, Masters) and by
// e2e/screens.ts: opening Practice or a bot game, reading the moves played back from a shell's SAN `data-line`,
// the tree's move of yours after them, and playing a line by clicks.

const WAIT = { timeout: 15_000 };

/** An opening's committed tree, read from disk (never through the registry: see CLAUDE.md). */
export const treeOf = (id: string) => JSON.parse(readFileSync(new URL(`../src/data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;

/** Practice's status, as the hidden live region says it. */
export const status = (page: Page) => page.getByTestId('drill-status');

/**
 * Practice on `opening` (the Italian by default), seed 42 (the Italian's first line is the Fried Liver), fresh unless
 * a record was stored first, with `query` added to the URL's (`&engine=…`); waits for the first "Your move".
 * `account: false` when the spec installed the fake Supabase itself.
 */
export async function openPractice(page: Page, { account = true, opening = 'italian', query = '' }: { account?: boolean; opening?: string; query?: string } = {}): Promise<void> {
  if (account) await installFakeSupabase(page);
  await page.goto(`/?seed=42${query}#/learn/${opening}?mode=practice`);
  await expect(status(page)).toHaveText('Your move', WAIT);
}

/** The moves of a shell's SAN `data-line` (Practice's `drill-line` by default) replayed on a board. */
async function replayLine(page: Page, testId: string): Promise<Chess> {
  const chess = new Chess();
  const text = (await page.getByTestId(testId).getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess;
}

/** The moves played so far (UCI) and the position after them, read back from a shell's SAN `data-line`. */
export async function linePlayed(page: Page, testId = 'drill-line'): Promise<{ moves: string[]; fen: string }> {
  const chess = await replayLine(page, testId);
  return { moves: chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')), fen: chess.fen() };
}

/** The moves played so far in Practice (or another shell, by its test id: `game-line`, `guess-line`), as UCI. */
export async function movesPlayed(page: Page, testId = 'drill-line'): Promise<string[]> {
  return (await linePlayed(page, testId)).moves;
}

/** The moves played so far on a shell, as SAN (`['e4', 'e5', 'Nf3', …]`). */
export async function sansPlayed(page: Page, testId = 'drill-line'): Promise<string[]> {
  return (await replayLine(page, testId)).history();
}

/** Your move after `moves` in the tree: the band line's, then the learner move of the node reached. */
export function yourMoveAfter(tree: OpeningTree, band: BandTree, moves: string[]): string {
  const line = bandLine(tree, band);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(band.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

/** A move by two clicks, on the page's board or, when it has two (Practice beside Explore's), on `board`'s. */
export async function clickMove(board: Page | Locator, uci: string): Promise<void> {
  await board.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await board.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}

export interface PlayLineOptions {
  /** The opening's tree (the Italian's by default). */
  tree?: OpeningTree;
  /** Before each move of yours by hand (`k`: 0 for the first): look at the page, press Hint, wait out a slide. */
  before?: (k: number) => Promise<void>;
  /** Clicks on this board's squares (`.practice-board`) rather than the page's. */
  board?: string;
}

/**
 * Plays the line in hand to its end by clicks, cleanly unless `before` presses something first: at each "Your move"
 * the tree's move for the position on the board. Returns how many moves you played by hand.
 */
export async function playLine(page: Page, { tree = treeOf('italian'), before, board }: PlayLineOptions = {}): Promise<number> {
  const band = oneTree(tree);
  for (let k = 0; k < 40; k++) {
    await expect(status(page)).toHaveText(/^\s*(Your move|Line complete!|Session done.*)\s*$/, WAIT);
    if ((await status(page).textContent())?.trim() !== 'Your move') return k;
    await before?.(k);
    const moves = await movesPlayed(page);
    await clickMove(board === undefined ? page : page.locator(board), yourMoveAfter(tree, band, moves));
    await expect.poll(async () => (await movesPlayed(page)).length).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

/** The end of the Italian's main line, where Explore offers Play on. */
export const italianLeaf = () => mainLineLeaf(oneTree(treeOf('italian')));

/**
 * A bot game against the scripted bot (`bot`: by default it plays the first legal move), from the end of the
 * Italian's main line in Explore by Play on; waits until the bot has answered and it is your move.
 */
export async function openBotGame(page: Page, bot: BotAnswer = plainBot()): Promise<void> {
  await installFakeSupabase(page);
  await installScriptedBot(page, bot);
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${italianLeaf()}`);
  await page.getByTestId('play-on').click(WAIT);
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
}
