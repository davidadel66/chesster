import { Chess } from 'chess.js';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bandLine } from '../src/tree/format';
import type { BandTree, OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';

// Practice's helpers for the board's specs (board, board-extras, keys, settings, sound): opening Practice, reading
// the moves played back from the shell's SAN `data-line`, and the tree's move of yours after them.

const WAIT = { timeout: 15_000 };

/** Practice's status, as the hidden live region says it. */
export const status = (page: Page) => page.getByTestId('drill-status');

/**
 * Practice on the Italian, seed 42 (its first line is the Fried Liver), fresh unless a record was stored first;
 * waits for the first "Your move". `account: false` when the spec installed the fake Supabase itself.
 */
export async function openPractice(page: Page, { account = true }: { account?: boolean } = {}): Promise<void> {
  if (account) await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('Your move', WAIT);
}

/** The moves played so far (UCI) and the position after them, read back from a shell's SAN `data-line`. */
export async function linePlayed(page: Page, testId = 'drill-line'): Promise<{ moves: string[]; fen: string }> {
  const chess = new Chess();
  const text = (await page.getByTestId(testId).getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return { moves: chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')), fen: chess.fen() };
}

/** The moves played so far in Practice (or another shell, by its test id), as UCI. */
export async function movesPlayed(page: Page, testId = 'drill-line'): Promise<string[]> {
  return (await linePlayed(page, testId)).moves;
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
