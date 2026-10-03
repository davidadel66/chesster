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

const sorted = (ids: string[]): string[] => [...ids].sort();

/** `root` plus its children: what the canvas shows on load and after a band switch / collapse-all (§4.9). */
function rootAndChildren(band: BandTree): string[] {
  return ['root', ...band.nodes.root.children];
}

/** The first child of `root` that has children (spec §5.2 tests 6 and 7). */
function firstRootChildWithChildren(band: BandTree): string {
  const id = band.nodes.root.children.find((c) => band.nodes[c].children.length > 0);
  if (!id) throw new Error(`band ${band.bandId}: no child of root has children`);
  return id;
}

/** Strict ancestors of `id`, from its parent up to `root`. */
function ancestorsOf(band: BandTree, id: string): string[] {
  const out: string[] = [];
  for (let p = band.nodes[id].parentId; p !== null; p = band.nodes[p].parentId) out.push(p);
  return out;
}

/** Asserts (web-first, polled) that the rendered `tree-node` ids are exactly `ids`. */
async function expectRendered(page: Page, ids: string[]): Promise<void> {
  await expect.poll(() => renderedNodeIds(page)).toEqual(sorted(ids));
}

const treeNode = (page: Page, id: string) => page.locator(`[data-testid="tree-node"][data-node-id="${id}"]`);
const toggleOf = (page: Page, id: string) => treeNode(page, id).getByTestId('node-toggle');
/** React Flow's node wrapper — the element that carries `is-selected` / `is-on-path` (§4.9, §5.2). */
const rfNode = (page: Page, id: string) => page.getByTestId(`rf__node-${id}`);

/** Ids among `ids` whose `tree-node` box is missing or not fully inside the `.react-flow` box. */
async function idsOutsideCanvas(page: Page, ids: string[]): Promise<string[]> {
  const canvas = await page.locator('.react-flow').boundingBox();
  if (!canvas) return ['<.react-flow has no box>'];
  const eps = 1;
  const out: string[] = [];
  for (const id of ids) {
    const b = await treeNode(page, id).boundingBox();
    const inside =
      b !== null &&
      b.x >= canvas.x - eps &&
      b.y >= canvas.y - eps &&
      b.x + b.width <= canvas.x + canvas.width + eps &&
      b.y + b.height <= canvas.y + canvas.height + eps;
    if (!inside) out.push(id);
  }
  return out;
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
function simulatePractice(
  band: BandTree,
  seed: number,
): { steps: PracticeStep[]; finalMoves: string[]; finalNodeId: string } {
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
  if (s.nodeId === null) throw new Error('simulated drill completed inside the trunk');
  return { steps, finalMoves: s.moves, finalNodeId: s.nodeId };
}

test('loads: header, only root + its children rendered, readable first view, default band pressed', async ({ page }) => {
  const band = bandOf(DEFAULT_BAND);
  const initial = rootAndChildren(band);
  await page.goto('/');

  await expect(page.locator('h1')).toHaveText('Italian Game');
  await expect(page.getByText(formatLine(TREE.trunkSan)).first()).toBeVisible();

  await expect(page.getByTestId('band-1400-1800')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('band-u1400')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'false');

  // Progressive disclosure (§4.9): the canvas opens with exactly the root and its children.
  await expect(page.getByTestId('tree-node')).toHaveCount(1 + band.nodes.root.children.length);
  await expectRendered(page, initial);

  // Readability: wait until the focus glide has settled with every initial node inside the canvas…
  await expect
    .poll(() => idsOutsideCanvas(page, initial), {
      message: 'root + root.children should all lie inside the .react-flow box',
      timeout: 10_000,
    })
    .toEqual([]);
  // …then the start node is drawn at a readable size.
  const rootBox = await treeNode(page, 'root').boundingBox();
  expect(rootBox, 'root tree-node has a bounding box').not.toBeNull();
  expect(rootBox!.height).toBeGreaterThanOrEqual(100);

  await page.screenshot({ path: 'test-results/initial.png' });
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

test('band switch: 1800+ shows its root + children, then expand-all shows every node', async ({ page }) => {
  const defaultBand = bandOf(DEFAULT_BAND);
  const band = bandOf('1800plus');
  await page.goto('/');

  // Before the switch: the default band's root + children.
  await expectRendered(page, rootAndChildren(defaultBand));

  // Expand the default band fully so the switch has expansion state to reset (§4.9 band change).
  await page.getByTestId('expand-all').click();
  await expectRendered(page, Object.keys(defaultBand.nodes));

  await page.getByTestId('band-1800plus').click();

  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('band-1400-1800')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('tree-node')).toHaveCount(1 + band.nodes.root.children.length);
  await expectRendered(page, rootAndChildren(band));

  await page.getByTestId('expand-all').click();
  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(band.nodes).length);
  await expectRendered(page, Object.keys(band.nodes));
});

test('practice happy path: seed 42 line played by clicks ends in Line complete!', async ({ page }) => {
  const band = bandOf(DEFAULT_BAND);
  const { steps, finalMoves, finalNodeId } = simulatePractice(band, 42);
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

  // The final drill node is rendered and selected, its ancestors auto-revealed (§4.9 visible set =
  // expandPath(band, {'root'}, drill.nodeId)): root, plus the children of every strict ancestor.
  const ancestors = ancestorsOf(band, finalNodeId);
  await expect(treeNode(page, finalNodeId)).toHaveCount(1);
  await expect(rfNode(page, finalNodeId)).toHaveClass(/is-selected/);
  for (const a of ancestors) await expect(treeNode(page, a)).toHaveCount(1);
  await expectRendered(page, ['root', ...ancestors.flatMap((a) => band.nodes[a].children)]);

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

test('expand and collapse in Explore: node click, toggle, expand-all, collapse-all', async ({ page }) => {
  const band = bandOf(DEFAULT_BAND);
  const initial = rootAndChildren(band);
  const C = firstRootChildWithChildren(band);
  const cChildren = band.nodes[C].children;
  const withChildren = Object.values(band.nodes).filter((n) => n.children.length > 0);
  await page.goto('/');

  await expectRendered(page, initial);
  await expect(toggleOf(page, 'root')).toHaveText('\u2212');
  await expect(toggleOf(page, C)).toHaveText(`+${cChildren.length}`);

  // Clicking C selects it and reveals its replies.
  await treeNode(page, C).click();
  await expectRendered(page, [...initial, ...cChildren]);
  await expect(rfNode(page, C)).toHaveClass(/is-selected/);
  await expect(treeNode(page, C)).not.toHaveClass(/is-selected/); // the class lives on React Flow's wrapper
  await expect(toggleOf(page, C)).toHaveText('\u2212');

  // Its toggle collapses it again; C stays selected.
  await toggleOf(page, C).click();
  await expect(toggleOf(page, C)).toHaveText(`+${cChildren.length}`);
  await expectRendered(page, initial);
  await expect(rfNode(page, C)).toHaveClass(/is-selected/);

  // Expand all → every node; a toggle on exactly the nodes with children.
  await page.getByTestId('expand-all').click();
  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(band.nodes).length);
  await expectRendered(page, Object.keys(band.nodes));
  await expect(page.getByTestId('node-toggle')).toHaveCount(withChildren.length);

  // Collapse → root + children, root selected.
  await page.getByTestId('collapse-all').click();
  await expectRendered(page, initial);
  await expect(rfNode(page, 'root')).toHaveClass(/is-selected/);
  await expect(rfNode(page, C)).not.toHaveClass(/is-selected/);

  // §4.9 toggle details. A pair (P, L): P a child of root, L a leaf child of P (a leaf click doesn't
  // move the viewport, so P's toggle stays on screen).
  const P = band.nodes.root.children.find((c) => band.nodes[c].children.some((g) => band.nodes[g].children.length === 0));
  expect(P, 'data: some child of root has a leaf child').toBeDefined();
  const L = band.nodes[P!].children.find((g) => band.nodes[g].children.length === 0)!;
  const pChildren = band.nodes[P!].children;

  // Toggling a collapsed node expands it without selecting it (stopPropagation).
  await toggleOf(page, P!).click();
  await expect(toggleOf(page, P!)).toHaveText('\u2212');
  await expectRendered(page, [...initial, ...pChildren]);
  await expect(rfNode(page, 'root')).toHaveClass(/is-selected/);
  await expect(rfNode(page, P!)).not.toHaveClass(/is-selected/);

  // Collapsing an ancestor of the selected node moves the selection up to it, so it stays collapsed.
  await treeNode(page, L).click();
  await expect(rfNode(page, L)).toHaveClass(/is-selected/);
  await toggleOf(page, P!).click();
  await expect(toggleOf(page, P!)).toHaveText(`+${pChildren.length}`);
  await expectRendered(page, initial);
  await expect(rfNode(page, P!)).toHaveClass(/is-selected/);
});

test('toggle in Practice: the node toggle is clickable and reveals the children', async ({ page }) => {
  const band = bandOf(DEFAULT_BAND);
  const initial = rootAndChildren(band);
  const C = firstRootChildWithChildren(band);
  await page.goto('/?seed=42');
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expectRendered(page, initial);

  await expect(toggleOf(page, C)).toHaveText(`+${band.nodes[C].children.length}`);
  await toggleOf(page, C).click();

  await expectRendered(page, [...initial, ...band.nodes[C].children]);
  await expect(toggleOf(page, C)).toHaveText('\u2212');
  await expect(page.getByTestId('drill-status')).toHaveText('Your move');
});

test('practice: dragging a piece and dropping it back on its own square is not a move', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('mode-practice').click();
  const status = page.getByTestId('drill-status');
  await expect(status).toHaveText('Your move');

  // A jittery click / drag-back: react-chessboard starts a drag after 1px, then drops on the source square.
  const box = await page.locator('[data-square="e2"]').boundingBox();
  expect(box, 'e2 square has a bounding box').not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 6, cy - 6, { steps: 4 });
  await page.mouse.move(cx, cy, { steps: 4 });
  await page.mouse.up();

  await expect(status).toHaveText('Your move');
  await expect(page.getByTestId('drill-line')).toHaveText('');
  await expect(page.locator('[data-square="e2"] [data-piece="wP"]')).toHaveCount(1);
});
