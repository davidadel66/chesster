import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DEFAULT_BAND } from '../src/openings';
import type { BandId } from '../src/openings';
import type { BandTree, OpeningTree } from '../src/tree/types';
import { expectedMove, mulberry32, playOpponentMove, startDrill, submitMove } from '../src/drill';
import { formatLine, lineMoves, moveLabel, sanLine } from '../src/tree/format';

// Spec §4.0: e2e must not import src/data/tree.ts — read the JSON directly.
const TREE = JSON.parse(
  readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8'),
) as OpeningTree;

const OPPONENT_WAIT = { timeout: 10_000 }; // opponent replies take 400ms each

function bandOf(id: BandId): BandTree {
  const band = TREE.bands.find((b) => b.bandId === id);
  if (!band) throw new Error(`band ${id} missing from italian.tree.json`);
  return band;
}

async function renderedNodeIds(page: Page): Promise<string[]> {
  const ids = await page
    .getByTestId('tree-node')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-node-id') ?? ''));
  return ids.sort();
}

async function clickMove(page: Page, uci: string): Promise<void> {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}

interface PracticeStep {
  before: string[]; // moves played before this learner move
  uci: string; // the learner's expected move
}

/**
 * Replays the practice drill exactly as the app will with `?seed=<seed>`: the app consumes no rng
 * before practice starts and calls rng exactly once per tree opponent move (spec §4.8, §5.2 test 4).
 */
function simulatePractice(band: BandTree, seed: number): { steps: PracticeStep[]; finalMoves: string[] } {
  const rng = mulberry32(seed);
  let s = startDrill(TREE, band);
  const steps: PracticeStep[] = [];
  for (let guard = 0; s.status !== 'complete'; guard++) {
    if (guard > 200) throw new Error('simulated drill never completed');
    if (s.status === 'your-move') {
      const uci = expectedMove(s);
      if (uci === null) throw new Error('expectedMove is null while status is your-move');
      steps.push({ before: s.moves, uci });
      s = submitMove(s, uci);
      if (s.lastResult !== 'correct') throw new Error(`simulated expected move ${uci} was not accepted`);
    } else {
      s = playOpponentMove(s, rng);
    }
  }
  return { steps, finalMoves: s.moves };
}

test('loads: header, default band node count, default band pressed', async ({ page }) => {
  const band = bandOf(DEFAULT_BAND);
  await page.goto('/');

  await expect(page.locator('h1')).toHaveText('Italian Game');
  await expect(page.getByText(formatLine(TREE.trunkSan)).first()).toBeVisible();

  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(band.nodes).length);
  await expect.poll(() => renderedNodeIds(page)).toEqual(Object.keys(band.nodes).sort());

  await expect(page.getByTestId('band-1400-1800')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('band-u1400')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'false');
});

test("explore: clicking a node shows its line, step-prev moves the cursor, opening is shown", async ({ page }) => {
  const band = bandOf(DEFAULT_BAND);
  const id = band.nodes.root.children[0];
  const node = band.nodes[id];
  const expected = lineMoves(TREE, band, id);
  await page.goto('/');

  await page.locator(`[data-testid="tree-node"][data-node-id="${id}"]`).click();

  const items = page.getByTestId('line-move');
  await expect(items).toHaveCount(expected.length);
  await expect(items).toHaveText(expected.map((m, i) => moveLabel(i, m.san)));
  await expect(items.last()).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveCount(1);

  await page.getByTestId('step-prev').click();
  await expect(items.nth(expected.length - 2)).toHaveAttribute('aria-current', 'step');
  await expect(items.last()).not.toHaveAttribute('aria-current', 'step');
  await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveCount(1);

  const opening = page.getByTestId('panel-opening');
  await expect(opening).toHaveText(/\S/);
  await expect(opening).toHaveText(node.opening ? `${node.opening.eco} ${node.opening.name}` : 'Unnamed line');

  await page.screenshot({ path: 'test-results/explore.png' });
});

test('band switch: 1800+ renders that band’s nodes', async ({ page }) => {
  const band = bandOf('1800plus');
  await page.goto('/');
  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(bandOf(DEFAULT_BAND).nodes).length);

  await page.getByTestId('band-1800plus').click();

  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('band-1400-1800')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(band.nodes).length);
  await expect.poll(() => renderedNodeIds(page)).toEqual(Object.keys(band.nodes).sort());
});

test('practice happy path: seed 42 line played by clicks ends in Line complete!', async ({ page }) => {
  const { steps, finalMoves } = simulatePractice(bandOf(DEFAULT_BAND), 42);
  expect(steps.length).toBeGreaterThanOrEqual(3); // at least the learner's trunk moves

  await page.goto('/?seed=42');
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');

  const status = page.getByTestId('drill-status');
  const line = page.getByTestId('drill-line');
  await expect(page.getByTestId('drill-next')).toBeDisabled();

  for (const step of steps) {
    // The opponent's seeded reply (if any) has landed and matches the simulation.
    await expect(line).toHaveText(formatLine(sanLine(step.before)), OPPONENT_WAIT);
    await expect(status).toHaveText('Your move', OPPONENT_WAIT);
    await clickMove(page, step.uci);
  }

  await expect(status).toHaveText('Line complete!', OPPONENT_WAIT);
  await expect(line).toHaveText(formatLine(sanLine(finalMoves)));
  await expect(page.getByTestId('drill-next')).toBeEnabled();

  await page.screenshot({ path: 'test-results/practice.png' });
});

test('practice wrong move: d2→d4 twice says not the line and hints e4', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('mode-practice').click();

  const status = page.getByTestId('drill-status');
  await expect(status).toHaveText('Your move');

  await clickMove(page, 'd2d4');
  await expect(status).toHaveText('Not the line — try again');
  await expect(page.getByTestId('drill-hint')).toHaveCount(0);

  await clickMove(page, 'd2d4');
  await expect(status).toHaveText('Not the line — try again');
  await expect(page.getByTestId('drill-hint')).toHaveText('Hint: e4');
  await expect(page.getByTestId('drill-line')).toHaveText('');
});
