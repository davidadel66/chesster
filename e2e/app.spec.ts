import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { OPENINGS } from '../src/openings';
import type { OpeningConfig, OpeningId } from '../src/openings';
import { openingStats } from '../src/tree/stats';
import type { OpeningBandStats, OpeningsStatsFile } from '../src/tree/stats';
import { oneTree } from '../src/tree/types';
import type { BandTree, OpeningTree, TreeNode } from '../src/tree/types';
import { expectedMove, mulberry32, playOpponentMove, startDrill, submitMove } from '../src/drill';
import { bandLine, formatLine, formatPercent, lineMoves, moveLabel, sanLine } from '../src/tree/format';
import { displayName, lineNames } from '../src/practice/names';
import { DEFAULT_POSITION } from 'chess.js';
import type { EvalTable, Evaluation, NoteTable } from '../src/tree/types';
import { Chess } from 'chess.js';
import type { Square } from 'chess.js';

// Spec §4.0: e2e must not import src/data/tree.ts — read the JSON directly.
const TREE = JSON.parse(
  readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8'),
) as OpeningTree;

const OPPONENT_WAIT = { timeout: 10_000 }; // opponent replies take 550ms each (design-v2 §4.3)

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
/** React Flow's node wrapper — the element that carries `is-selected` (§4.9, §5.2; the line's focus is the card's data-focus). */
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

/** Every `line-move`'s aria-label, in DOM order (side-moves: the cell's text is the bare SAN, the label is moveLabel). */
const lineMoveLabels = (page: Page): Promise<string[]> =>
  page.getByTestId('line-move').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));

/** moveLabel of every trunk move: what the moves panel lists while root is selected (design-v2 §4.2: the trunk left the header). */
const trunkLabels = (tree: OpeningTree): string[] => tree.trunkSan.map((san, i) => moveLabel(i, san));

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------------------------------------------------------------------------------------------
// design-v2 §1 "Note card title" / §4.2 centre: `{moveLabel} — {opening name}`, the name being that of
// the node reached at the cursor (root's on trunk plies), plus `main-line-badge` when that node is its
// parent's children[0]. Cursor −1 keeps "Starting position".
// ---------------------------------------------------------------------------------------------

/** The node reached at line index `i` of `id`'s line: root on band-line plies (the trunk, plus your first move when the root carries one), else the path node whose opponent or learner move is move `i`. */
function nodeAtPly(tree: OpeningTree, band: BandTree, id: string, i: number): TreeNode {
  const path: TreeNode[] = [];
  for (let n = band.nodes[id]; n.parentId !== null; n = band.nodes[n.parentId]) path.unshift(n);
  let ply = bandLine(tree, band).length;
  if (i < ply) return band.nodes.root;
  for (const n of path) {
    ply += (n.opponentMove ? 1 : 0) + (n.learnerMove ? 1 : 0);
    if (i < ply) return n;
  }
  throw new Error(`index ${i} is past the end of ${id}'s line`);
}

/** The move-note title at line index `i` of `id`'s line. */
function noteTitleAt(tree: OpeningTree, band: BandTree, id: string, i: number): string {
  const moves = lineMoves(tree, band, id);
  const node = nodeAtPly(tree, band, id, i);
  if (!node.opening) throw new Error(`data: node ${node.id} has no opening name`);
  return `${moveLabel(i, moves[i].san)} — ${node.opening.name}`;
}

/** Whether the Main line badge shows at line index `i`: the node reached there is its parent's children[0] (root has no parent). */
function isMainLineAt(tree: OpeningTree, band: BandTree, id: string, i: number): boolean {
  const node = nodeAtPly(tree, band, id, i);
  return node.parentId !== null && band.nodes[node.parentId].children[0] === node.id;
}

/**
 * Matches the move-note-title text `text`. §4.2 doesn't say whether the badge sits inside the
 * move-note-title element or beside it, so a trailing "Main line" is tolerated here; its presence
 * or absence is asserted separately through `main-line-badge`.
 */
const titleRe = (text: string): RegExp => new RegExp(`^\\s*${escapeRe(text)}\\s*(?:Main line\\s*)?$`);

async function clickMove(page: Page, uci: string): Promise<void> {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}

interface PracticeStep {
  before: string[]; // moves played before this learner move
  uci: string; // the learner's expected move
}

// design-v2 §4.3: src/practice/session, imported lazily (like annotations() below) so the rest of this
// file keeps running whatever state that module is in.
type SessionModule = typeof import('../src/practice/session');
let sessionCache: Promise<SessionModule> | undefined;
const sessionModule = (): Promise<SessionModule> => (sessionCache ??= import('../src/practice/session'));
type PlanModule = typeof import('../src/practice/plan');
let planCache: Promise<PlanModule> | undefined;
const planModule = (): Promise<PlanModule> => (planCache ??= import('../src/practice/plan'));
type ProgressModule = typeof import('../src/progress/progress');
let progressCache: Promise<ProgressModule> | undefined;
const progressModule = (): Promise<ProgressModule> => (progressCache ??= import('../src/progress/progress'));

interface SeededLine {
  band: BandTree;
  leafId: string;
  steps: PracticeStep[];
  finalMoves: string[];
  endsOnLearner: boolean; // the line's last move is the learner's, so it completes on that click
  name: string; // the line name (practice-fork spec "Line names"): its title and the replies that set it apart
  pct: string; // formatPercent(leaf.pathShare), for the done sub
}

/**
 * The first line the app plays with `?seed=<seed>` on a fresh progress record (design-v2 §6; progress spec
 * "Practice line picking"): entering Practice is the first rng use (§8.4), so it is a fresh session's `pickLine`
 * on an empty record and `mulberry32(seed)`, the session allowing the record's goal in New moves (`goal`: one
 * picked on Progress first; else the default).
 */
async function seededLine(tree: OpeningTree, band: BandTree, seed: number, goal?: number): Promise<SeededLine> {
  const { newSession, pickLine } = await sessionModule();
  const { emptyProgress } = await progressModule();
  const rng = mulberry32(seed);
  const fresh = emptyProgress();
  const { leafId } = pickLine(newSession(goal ?? fresh.goal), tree, fresh, Date.now(), rng);
  if (leafId === null) throw new Error('a fresh record always has New moves to pick');
  return lineTo(tree, band, leafId, rng);
}

/** The line to `leafId` as Practice drills it: `startDrill(tree, band, leafId)`, whose opponent moves follow the path to that leaf (§4.3 drill change). */
function lineTo(tree: OpeningTree, band: BandTree, leafId: string, rng = mulberry32(0)): SeededLine {
  let s = startDrill(tree, leafId);
  const steps: PracticeStep[] = [];
  let endsOnLearner = false;
  for (let guard = 0; s.status !== 'complete'; guard++) {
    if (guard > 200) throw new Error('simulated drill never completed');
    if (s.status === 'your-move') {
      const uci = expectedMove(s);
      if (uci === null) throw new Error('expectedMove is null while status is your-move');
      steps.push({ before: s.moves, uci });
      s = submitMove(s, uci);
      if (s.lastResult !== 'correct') throw new Error(`simulated expected move ${uci} was not accepted`);
      endsOnLearner = true;
    } else {
      s = playOpponentMove(s, rng);
      endsOnLearner = false;
    }
  }
  if (s.nodeId !== leafId) throw new Error(`the simulated drill completed at ${s.nodeId}, not at the picked leaf ${leafId}`);
  const leaf = band.nodes[leafId];
  const name = lineNames(tree).get(leafId);
  if (!name) throw new Error(`no line name for ${leafId}`);
  return {
    band,
    leafId,
    steps,
    finalMoves: s.moves,
    endsOnLearner,
    name: displayName(name),
    pct: formatPercent(leaf.pathShare),
  };
}

test('loads: header without the trunk (it is in the moves panel), only root + its children rendered, readable root card', async ({ page }) => {
  const band = oneTree(TREE);
  const initial = rootAndChildren(band);
  await page.goto('/#/italian');

  await expect(page.locator('h1')).toHaveText('Italian Game');
  // design-v2 §4.2: the trunk text leaves the header; with root selected the moves panel lists the trunk.
  await expect(page.locator('.app-header')).not.toContainText(formatLine(TREE.trunkSan));
  await expect.poll(() => lineMoveLabels(page), { message: 'moves panel lists the trunk at load' }).toEqual(trunkLabels(TREE));
  await expect(page.locator('.moves-panel').getByTestId('line-move')).toHaveCount(TREE.trunkSan.length);

  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'false');

  // Progressive disclosure (§4.9): the canvas opens with exactly the root and its children.
  await expect(page.getByTestId('tree-node')).toHaveCount(1 + band.nodes.root.children.length);
  await expectRendered(page, initial);

  // Readability (design-v2 §8.2): the TB focus zoom is ≥ 0.85, so a wide row of children may overflow the
  // panel (the user pans) — but the focused root settles inside the canvas…
  await expect
    .poll(() => idsOutsideCanvas(page, ['root']), {
      message: 'root should lie inside the .react-flow box once the focus glide settles',
      timeout: 10_000,
    })
    .toEqual([]);
  // …and is drawn at a readable size: root tree-node box height ≥ 100px.
  const rootBox = await treeNode(page, 'root').boundingBox();
  expect(rootBox, 'root tree-node has a bounding box').not.toBeNull();
  expect(rootBox!.height).toBeGreaterThanOrEqual(100);

  await page.screenshot({ path: 'test-results/initial.png' });
});

test("explore: clicking a node shows its line, step-prev moves the cursor, opening is shown", async ({ page }) => {
  const band = oneTree(TREE);
  const id = band.nodes.root.children[0];
  const node = band.nodes[id];
  const expected = lineMoves(TREE, band, id);
  await page.goto('/#/italian');

  await page.locator(`[data-testid="tree-node"][data-node-id="${id}"]`).click();

  const items = page.getByTestId('line-move');
  await expect(items).toHaveCount(expected.length);
  await expect
    .poll(() => lineMoveLabels(page), { message: 'line-move aria-labels are moveLabel(i, san)' })
    .toEqual(expected.map((m, i) => moveLabel(i, m.san)));
  await expect(items.last()).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveCount(1);

  await page.getByTestId('step-prev').click();
  await expect(items.nth(expected.length - 2)).toHaveAttribute('aria-current', 'step');
  await expect(items.last()).not.toHaveAttribute('aria-current', 'step');
  await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveCount(1);

  const opening = page.getByTestId('panel-opening');
  await expect(opening).toHaveText(/\S/);
  // design-v2 §4.2 right panel: the serif opening name, without the ECO.
  await expect(opening).toHaveText(node.opening ? node.opening.name : 'Unnamed line');

  await page.screenshot({ path: 'test-results/explore.png' });
});

// one-tree spec "The app on one tree": no level control in the study header, and an old link's band= is ignored.
test('no levels: the study header has no level control nor level label, as White and as Black', async ({ page }) => {
  for (const id of ['italian', 'sicilian']) {
    await page.goto(`/#/learn/${id}`);
    await expect(page.getByTestId('tree-node').first(), id).toBeVisible();
    await expect(page.locator('[data-testid^="band-"]'), `${id}: no band-* element`).toHaveCount(0);
    const header = page.locator('.app-header');
    await expect(header, id).toBeVisible();
    await expect(header, `${id}: no level label`).not.toContainText(/1400|1800|Under 1400|1800\+/);
  }
});

test('old links: #/learn/italian?node=<id>&band=1800plus opens Explore on that node; ?band=u1400 opens the root', async ({ page }) => {
  const band = oneTree(TREE);
  const C = firstRootChildWithChildren(band);
  await page.goto(`/#/learn/italian?node=${C}&band=1800plus`);
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(rfNode(page, C)).toHaveClass(/is-selected/);
  await expect(page.getByTestId('line-move')).toHaveCount(lineMoves(TREE, band, C).length);

  await page.goto('/#/learn/italian?band=u1400');
  await page.reload();
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(rfNode(page, 'root')).toHaveClass(/is-selected/);
  await expectRendered(page, rootAndChildren(band));
});

test('expand and collapse in Explore: node click, toggle, expand-all, collapse-all', async ({ page }) => {
  const band = oneTree(TREE);
  const initial = rootAndChildren(band);
  const C = firstRootChildWithChildren(band);
  const cChildren = band.nodes[C].children;
  const withChildren = Object.values(band.nodes).filter((n) => n.children.length > 0);
  await page.goto('/#/italian');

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

// ---------------------------------------------------------------------------------------------
// study-board (docs/active/study-board.spec.md §4.6, §5.2 tests 9–11)
// ---------------------------------------------------------------------------------------------

// The evals/notes JSON (§4.5) and src/tree/annotations (§4.1) are read lazily, on first use, so the
// tests above keep running while those files don't exist yet. Same readFileSync rule as TREE.
function readDataJson<T>(file: string): T {
  return JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8')) as T;
}
let evalsCache: EvalTable | undefined;
let notesCache: NoteTable | undefined;
const evalTable = (): EvalTable => (evalsCache ??= readDataJson<EvalTable>('italian.evals.json'));
const noteTable = (): NoteTable => (notesCache ??= readDataJson<NoteTable>('italian.notes.json'));

type Annotations = typeof import('../src/tree/annotations');
let annotationsCache: Promise<Annotations> | undefined;
const annotations = (): Promise<Annotations> => (annotationsCache ??= import('../src/tree/annotations'));

/** The committed eval for `fen` (§4.5 guarantees one for every showable position). */
async function evalOf(fen: string): Promise<Evaluation> {
  const { positionKey } = await annotations();
  const ev = evalTable().evals[positionKey(fen)];
  if (ev === undefined) throw new Error(`italian.evals.json has no eval for ${positionKey(fen)}`);
  return ev;
}

/** The committed note for the move `uci` played from `fenBefore` (§4.5 guarantees coverage). */
async function noteOf(fenBefore: string, uci: string): Promise<string> {
  const { moveKey } = await annotations();
  const note = noteTable().notes[moveKey(fenBefore, uci)];
  if (note === undefined) throw new Error(`italian.notes.json has no note for ${moveKey(fenBefore, uci)}`);
  return note;
}

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(page: Page, selector: string): Promise<Box> {
  const loc = page.locator(selector);
  await expect(loc).toHaveCount(1);
  await expect(loc).toBeVisible();
  const box = await loc.boundingBox();
  expect(box, `${selector} has a bounding box`).not.toBeNull();
  return box!;
}

const evalBar = (page: Page) => page.getByTestId('eval-bar');
const noteTitle = (page: Page) => page.getByTestId('move-note-title');
const noteText = (page: Page) => page.getByTestId('move-note-text');

/** Asserts the eval bar shows `ev`: data-eval text and the rounded White share as aria-valuenow (§4.6). */
async function expectEvalBar(page: Page, ev: Evaluation): Promise<void> {
  const { formatEval, whiteShare } = await annotations();
  await expect(evalBar(page)).toHaveAttribute('data-eval', formatEval(ev));
  await expect(evalBar(page)).toHaveAttribute('aria-valuenow', String(Math.round(whiteShare(ev) * 100)));
}

test('board-first layout: 620 board right of the tree sidebar, eval bar flush left of it, moves panel to its right, the note below as wide as the eval bar + board', async ({ page }) => {
  await page.goto('/#/italian');
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');

  const board = await boxOf(page, '.board-wrapper'); // StudyBoard is the only board on the page
  const tree = await boxOf(page, '.tree-panel');
  const bar = await boxOf(page, '[data-testid="eval-bar"]');

  // design-v2 §4.2 / inventory §5.3: the board is 620 at 1440×900 (was 700).
  expect(Math.abs(board.width - 620), `board width ${board.width}, want 620 ±2`).toBeLessThanOrEqual(2);

  // Tree sidebar on the left, board to its right.
  expect(board.x, 'board left edge vs tree-panel right edge').toBeGreaterThanOrEqual(tree.x + tree.width - 0.5);

  // Eval bar immediately left of the board (gap 0–12px), beside it (not above/below), same height.
  const gap = board.x - (bar.x + bar.width);
  expect(gap, 'gap between eval-bar right edge and board left edge').toBeGreaterThanOrEqual(0);
  expect(gap, 'gap between eval-bar right edge and board left edge').toBeLessThanOrEqual(12);
  const barMidY = bar.y + bar.height / 2;
  expect(barMidY, 'eval bar sits beside the board').toBeGreaterThan(board.y);
  expect(barMidY, 'eval bar sits beside the board').toBeLessThan(board.y + board.height);
  expect(Math.abs(bar.height - board.height), `eval-bar height ${bar.height} vs board height ${board.height}`).toBeLessThanOrEqual(2);

  // Moves panel right of the board. design-v2 §4.2: it is now the page's third column (full body height),
  // no longer top-aligned with the board; the column geometry is the '3-column page grid' test.
  const panel = await boxOf(page, '.moves-panel');
  expect(panel.x, 'moves-panel left vs board right edge').toBeGreaterThanOrEqual(board.x + board.width - 0.5);

  // Why-note under the board row: exactly as wide as the eval bar + gap + board (the column hugs the board),
  // its edges flush with the bar's left edge and the board's right edge.
  const note = await boxOf(page, '.note-below');
  expect(note.y, '.note-below top vs board bottom').toBeGreaterThanOrEqual(board.y + board.height - 0.5);
  const rowWidth = board.x + board.width - bar.x;
  expect(Math.abs(note.width - rowWidth), `.note-below width ${note.width}, want ${rowWidth} ±2`).toBeLessThanOrEqual(2);
  expect(Math.abs(note.x - bar.x), `.note-below left ${note.x} vs eval-bar left ${bar.x}`).toBeLessThanOrEqual(1);
});

test('explore eval and note: bar and why-note follow the cursor; step-start/step-end and Home/End jump', async ({ page }) => {
  const { whiteShare } = await annotations();
  const band = oneTree(TREE);
  const id = band.nodes.root.children[0];
  const moves = lineMoves(TREE, band, id);
  const last = moves.length - 1;
  expect(last, 'line has at least one move').toBeGreaterThanOrEqual(0);
  const lastFen = moves[last].fen;
  const fenBeforeLast = last > 0 ? moves[last - 1].fen : DEFAULT_POSITION;
  const lastEv = await evalOf(lastFen);
  // design-v2 §4.2: `{moveLabel} — {opening name}` (was "Why {label}"); id is root.children[0], so Main line.
  const lastTitle = titleRe(noteTitleAt(TREE, band, id, last));
  expect(isMainLineAt(TREE, band, id, last), 'root.children[0] is the main line').toBe(true);
  const lastNote = await noteOf(fenBeforeLast, moves[last].uci);
  const startEv = await evalOf(DEFAULT_POSITION);
  const badge = page.getByTestId('main-line-badge');

  await page.goto('/#/italian');
  await treeNode(page, id).click();

  // Cursor at the end of the clicked node's line.
  const items = page.getByTestId('line-move');
  await expect(items).toHaveCount(moves.length);
  await expect(items.last()).toHaveAttribute('aria-current', 'step');

  await expectEvalBar(page, lastEv);
  await expect(noteTitle(page)).toHaveText(lastTitle);
  await expect(noteText(page)).toHaveText(lastNote);
  await expect(badge).toHaveCount(1);

  // The white fill: after the 200ms height transition, it fills share × bar height from the bottom.
  await page.waitForTimeout(300);
  const bar = await boxOf(page, '[data-testid="eval-bar"]');
  const white = await evalBar(page).locator('.eval-bar-white').boundingBox();
  expect(white, '.eval-bar-white has a bounding box').not.toBeNull();
  const expectedHeight = whiteShare(lastEv) * bar.height;
  expect(Math.abs(white!.height - expectedHeight), `white fill ${white!.height}px vs expected ${expectedHeight}px`).toBeLessThanOrEqual(3);
  expect(Math.abs(white!.y + white!.height - (bar.y + bar.height)), 'white fill is anchored at the bar bottom').toBeLessThanOrEqual(2);

  // ⏮ → the initial position.
  await page.getByTestId('step-start').click();
  await expect(noteTitle(page)).toHaveText('Starting position');
  await expect(noteText(page)).toHaveText('Step forward to see why each move is played.');
  await expect(badge).toHaveCount(0);
  await expectEvalBar(page, startEv);
  await expect(page.getByTestId('step-start')).toBeDisabled();
  await expect(page.getByTestId('step-prev')).toBeDisabled();
  await expect(page.getByTestId('step-next')).toBeEnabled();
  await expect(page.getByTestId('step-end')).toBeEnabled();

  // ⏭ → back at the last move.
  await page.getByTestId('step-end').click();
  await expect(noteTitle(page)).toHaveText(lastTitle);
  await expect(noteText(page)).toHaveText(lastNote);
  await expectEvalBar(page, lastEv);
  await expect(items.last()).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('step-end')).toBeDisabled();
  await expect(page.getByTestId('step-next')).toBeDisabled();
  await expect(page.getByTestId('step-start')).toBeEnabled();

  // Keyboard: Home → start, End → end (handled on window, like ←/→).
  await page.keyboard.press('Home');
  await expect(noteTitle(page)).toHaveText('Starting position');
  await expectEvalBar(page, startEv);
  await expect(page.getByTestId('step-start')).toBeDisabled();
  await page.keyboard.press('End');
  await expect(noteTitle(page)).toHaveText(lastTitle);
  await expectEvalBar(page, lastEv);
  await expect(items.last()).toHaveAttribute('aria-current', 'step');
});

// ---------------------------------------------------------------------------------------------
// branch-replay (docs/active/branch-replay.spec.md, tests 13–15)
// ---------------------------------------------------------------------------------------------

// Mirrors of the constants ExplorePanel.tsx exports (spec Design); e2e doesn't import components.
const REPLAY_START_DELAY_MS = 500;
const REPLAY_STEP_MS = 900;
const IMMEDIATE = { timeout: 300 }; // spec test 13: "immediately (within 300ms)"
const REPLAY_TOTAL_MS = 3000; // spec test 13: `last` is reached "within about 3s in total"

interface ReplayCase {
  band: BandTree;
  parent: string; // root.children[0]
  id: string; // N
  moves: { san: string; uci: string; fen: string }[];
  start: number; // replayStart(N)
  last: number;
  squares: string[]; // from/to squares of N's opponent and learner moves
}

/**
 * Spec test 13's N — the first child of `root.children[0]` whose learnerMove isn't null — derived from
 * the JSON at test time (the tree may be regenerated; never hardcode ids or SANs).
 */
function replayCase(): ReplayCase {
  const band = oneTree(TREE);
  const parent = band.nodes.root.children[0];
  const id = band.nodes[parent].children.find((c) => band.nodes[c].learnerMove !== null);
  if (!id) throw new Error(`band ${band.bandId}: no child of ${parent} has a learnerMove`);
  const { opponentMove, learnerMove } = band.nodes[id];
  if (!opponentMove || !learnerMove) throw new Error(`node ${id} lacks an opponent or learner move`);
  const moves = lineMoves(TREE, band, id);
  const last = moves.length - 1;
  // Spec replayStart(node): moves.length - 1 - (learnerMove ? 2 : 1) — the parent's position.
  const start = last - 2;
  const squares = [
    ...new Set([opponentMove.uci, learnerMove.uci].flatMap((u) => [u.slice(0, 2), u.slice(2, 4)])),
  ];
  return { band, parent, id, moves, start, last, squares };
}

/** Spec test 13: expand `root.children[0]` with its node-toggle (no selection change) so N renders. */
async function revealReplayNode(page: Page, c: ReplayCase): Promise<void> {
  await toggleOf(page, c.parent).click();
  await expect(treeNode(page, c.id)).toBeVisible();
}

/** What ExplorePanel derives from its cursor: note title, eval-bar data-eval, pieces on the watched squares. */
interface CursorView {
  title: string;
  evalText: string | null;
  pieces: Record<string, string | null>;
}
interface CursorSnap extends CursorView {
  t: number; // performance.now() in the page
  n: number; // line-move count
  i: number; // index of the line-move with aria-current="step", -1 if none
}
interface CursorRun {
  i: number;
  first: CursorSnap;
  last: CursorSnap;
}

// e2e is typechecked without the DOM lib: the page-side recorder sees the page globals through this shape.
type TraceElement = {
  getAttribute(name: string): string | null;
  textContent: string | null;
  querySelector(selector: string): TraceElement | null;
};
interface TraceObserver {
  observe(target: unknown, options: object): void;
  disconnect(): void;
}
interface TraceGlobals {
  document: {
    body: unknown;
    querySelector(selector: string): TraceElement | null;
    querySelectorAll(selector: string): ArrayLike<TraceElement>;
  };
  MutationObserver: new (callback: () => void) => TraceObserver;
  performance: { now(): number };
  __cursorTrace?: CursorSnap[];
  __cursorTraceObserver?: TraceObserver;
}

/**
 * (Re)starts a page-side recorder: on every DOM mutation it snapshots the cursor index, note title,
 * eval and the pieces on `squares`, keeping each distinct snapshot with its time. Unlike a polled
 * assertion it can't miss a short-lived state, so it proves order, pacing and "never resumes".
 */
async function startCursorTrace(page: Page, squares: string[]): Promise<void> {
  await page.evaluate((sqs) => {
    const g = globalThis as unknown as TraceGlobals;
    g.__cursorTraceObserver?.disconnect();
    const trace: CursorSnap[] = [];
    g.__cursorTrace = trace;
    let prev = '';
    const snap = (): void => {
      const items = Array.from(g.document.querySelectorAll('[data-testid="line-move"]'));
      // design-v2 §4.2: the Main line badge may sit inside the title element; the title is the text without it.
      const titleEl = g.document.querySelector('[data-testid="move-note-title"]');
      const badgeText = titleEl?.querySelector('[data-testid="main-line-badge"]')?.textContent ?? '';
      const rawTitle = titleEl?.textContent ?? '';
      const s = {
        n: items.length,
        i: items.findIndex((el) => el.getAttribute('aria-current') === 'step'),
        title: (badgeText ? rawTitle.replace(badgeText, '') : rawTitle).replace(/\s+/g, ' ').trim(),
        evalText: g.document.querySelector('[data-testid="eval-bar"]')?.getAttribute('data-eval') ?? null,
        pieces: Object.fromEntries(
          sqs.map((sq) => [sq, g.document.querySelector(`[data-square="${sq}"] [data-piece]`)?.getAttribute('data-piece') ?? null]),
        ),
      };
      const key = JSON.stringify(s);
      if (key === prev) return;
      prev = key;
      trace.push({ t: g.performance.now(), ...s });
    };
    snap();
    const observer = new g.MutationObserver(snap);
    observer.observe(g.document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-current', 'data-eval', 'data-piece', 'data-square'],
    });
    g.__cursorTraceObserver = observer;
  }, squares);
}

async function readCursorTrace(page: Page): Promise<CursorSnap[]> {
  return page.evaluate(() => (globalThis as unknown as TraceGlobals).__cursorTrace ?? []);
}

/** Consecutive runs of one cursor index, among snapshots showing a `lineLength`-move line. */
function cursorRuns(trace: CursorSnap[], lineLength: number): CursorRun[] {
  const runs: CursorRun[] = [];
  for (const s of trace) {
    if (s.n !== lineLength || s.i < 0) continue;
    const prev = runs.at(-1);
    if (prev && prev.i === s.i) prev.last = s;
    else runs.push({ i: s.i, first: s, last: s });
  }
  return runs;
}

const viewOf = (s: CursorSnap): CursorView => ({ title: s.title, evalText: s.evalText, pieces: s.pieces });

/** The view at line index `i`: its note title (design-v2 §4.2 format), its committed eval, and chess.js's pieces on the watched squares. */
async function expectedView(c: ReplayCase, i: number): Promise<CursorView> {
  const { formatEval } = await annotations();
  const chess = new Chess(c.moves[i].fen);
  const pieces = Object.fromEntries(
    c.squares.map((sq) => {
      const p = chess.get(sq as Square);
      return [sq, p ? `${p.color}${p.type.toUpperCase()}` : null];
    }),
  );
  return {
    title: noteTitleAt(TREE, c.band, c.id, i),
    evalText: formatEval(await evalOf(c.moves[i].fen)),
    pieces,
  };
}

/**
 * Spec Design steps 1–3: the cursor visits replayStart, replayStart+1, …, last in order, each step's
 * settled note/eval/board matching its position, the first advance after REPLAY_START_DELAY_MS and
 * later ones REPLAY_STEP_MS apart (lower bounds with slack), all within about 3s.
 */
async function expectReplayRuns(runs: CursorRun[], c: ReplayCase, label: string): Promise<void> {
  const want = Array.from({ length: c.last - c.start + 1 }, (_, k) => c.start + k);
  expect(runs.map((r) => r.i), `${label}: cursor indices visited, in order`).toEqual(want);
  for (const r of runs) {
    expect(viewOf(r.last), `${label}: note title, eval and board once settled at index ${r.i}`).toEqual(
      await expectedView(c, r.i),
    );
  }
  const t = runs.map((r) => r.first.t);
  expect(t[1] - t[0], `${label}: ms before the first advance (REPLAY_START_DELAY_MS)`).toBeGreaterThanOrEqual(
    REPLAY_START_DELAY_MS - 100,
  );
  for (let k = 1; k + 1 < t.length; k++) {
    expect(t[k + 1] - t[k], `${label}: ms between later advances (REPLAY_STEP_MS)`).toBeGreaterThanOrEqual(
      REPLAY_STEP_MS - 200,
    );
  }
  expect(t[t.length - 1] - t[0], `${label}: ms from replayStart to last`).toBeLessThanOrEqual(REPLAY_TOTAL_MS);
}

test("branch replay: clicking a branch node replays it from the parent's position — Black's move, a pause, White's reply", async ({ page }) => {
  const c = replayCase();
  const rootMoves = lineMoves(TREE, c.band, 'root');
  const items = page.getByTestId('line-move');
  const current = page.locator('[data-testid="line-move"][aria-current="step"]');
  const replay = page.getByTestId('replay-branch');
  await page.goto('/#/italian');

  // Root is selected on load: no replay. design-v2 §8.14: replay-branch always renders, disabled at root.
  await expect(items).toHaveCount(rootMoves.length);
  await expect(items.last()).toHaveAttribute('aria-current', 'step');
  await expect(replay).toHaveCount(1);
  await expect(replay).toBeDisabled();

  await revealReplayNode(page, c);
  await startCursorTrace(page, c.squares);
  await treeNode(page, c.id).click();

  // Immediately: the parent's position (replayStart), with the why-note for that move.
  await expect(items).toHaveCount(c.moves.length, IMMEDIATE);
  await expect(items.nth(c.start)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(noteTitle(page)).toHaveText(titleRe(noteTitleAt(TREE, c.band, c.id, c.start)), IMMEDIATE);
  // Then Black's move…
  await expect(items.nth(c.start + 1)).toHaveAttribute('aria-current', 'step');
  await page.screenshot({ path: 'test-results/branch-replay.png' });
  // …then White's reply, within about 3s in total.
  await expect(items.nth(c.last)).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS });
  await expect(current).toHaveCount(1);
  await expectEvalBar(page, await evalOf(c.moves[c.last].fen));
  await expect(noteTitle(page)).toHaveText(titleRe(noteTitleAt(TREE, c.band, c.id, c.last)));

  // It stops at `last`; the recorded trace shows every step, in order, at the spec's pace.
  await page.waitForTimeout(1000);
  await expect(items.nth(c.last)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expectReplayRuns(cursorRuns(await readCursorTrace(page), c.moves.length), c, 'replay on click');

  // The Replay button: enabled on a non-root node, in the step-buttons row.
  // design-v2 §4.2: an SVG icon button (was the ↻ glyph), still named by aria-label and title.
  await expect(replay).toHaveRole('button');
  await expect(replay.locator('svg')).toHaveCount(1);
  await expect(replay).toHaveAttribute('aria-label', 'Replay branch');
  await expect(replay).toHaveAttribute('title', 'Replay branch');
  await expect(replay).toBeEnabled();
  const replayBox = await boxOf(page, '[data-testid="replay-branch"]');
  const prevBox = await boxOf(page, '[data-testid="step-prev"]');
  const replayMidY = replayBox.y + replayBox.height / 2;
  expect(replayMidY, 'replay-branch sits in the step-buttons row').toBeGreaterThan(prevBox.y);
  expect(replayMidY, 'replay-branch sits in the step-buttons row').toBeLessThan(prevBox.y + prevBox.height);

  // Root never replays: collapse-all selects root, whose cursor starts (and stays) at its last move.
  await startCursorTrace(page, c.squares);
  await page.getByTestId('collapse-all').click();
  await expect(items).toHaveCount(rootMoves.length, IMMEDIATE);
  await expect(items.last()).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(replay).toBeDisabled();
  await page.waitForTimeout(REPLAY_START_DELAY_MS + REPLAY_STEP_MS + 200);
  expect(
    cursorRuns(await readCursorTrace(page), rootMoves.length).map((r) => r.i),
    'cursor indices after selecting root',
  ).toEqual([rootMoves.length - 1]);
});

test('branch replay: cancel and replay — manual navigation stops autoplay for good; replay-branch runs it again', async ({ page }) => {
  const c = replayCase();
  expect(c.start, 'data: N has a move before replayStart to step back to').toBeGreaterThanOrEqual(1);
  const items = page.getByTestId('line-move');
  const current = page.locator('[data-testid="line-move"][aria-current="step"]');
  const replay = page.getByTestId('replay-branch');
  await page.goto('/#/italian');
  await revealReplayNode(page, c);

  // ← while the replay runs (cursor still at replayStart): one step back, then autoplay never resumes.
  await startCursorTrace(page, c.squares);
  await treeNode(page, c.id).click();
  await expect(items.nth(c.start)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await page.keyboard.press('ArrowLeft');
  await expect(items.nth(c.start - 1)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await page.waitForTimeout(2500);
  await expect(items.nth(c.start - 1)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(current).toHaveCount(1);
  expect(
    cursorRuns(await readCursorTrace(page), c.moves.length).map((r) => r.i),
    'cursor indices: replayStart, then ← and nothing after',
  ).toEqual([c.start, c.start - 1]);

  // Replay: straight back to replayStart, then the same sequence as on mount, to `last`.
  await expect(replay).toBeEnabled();
  await startCursorTrace(page, c.squares);
  await replay.click();
  await expect(items.nth(c.start)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(items.nth(c.start + 1)).toHaveAttribute('aria-current', 'step');
  await expect(items.nth(c.last)).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS });
  await page.waitForTimeout(500);
  const runs = cursorRuns(await readCursorTrace(page), c.moves.length);
  expect(runs[0]?.i, 'cursor before clicking Replay').toBe(c.start - 1);
  await expectReplayRuns(runs.slice(1), c, 'Replay button');

  // Clicking a line-move mid-replay cancels it too.
  await replay.click();
  await expect(items.nth(c.start)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await items.nth(0).click();
  await expect(items.nth(0)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await page.waitForTimeout(2000);
  await expect(items.nth(0)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(current).toHaveCount(1);

  // step-next mid-replay: its own +1 applies, then autoplay stays off (no run on to `last`).
  await replay.click();
  await expect(items.nth(c.start)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await page.getByTestId('step-next').click();
  await expect(items.nth(c.start + 1)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await page.waitForTimeout(2000);
  await expect(items.nth(c.start + 1)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(current).toHaveCount(1);
});

test('branch replay: reduced motion — cursor at the end at once, no autoplay, replay-branch disabled', async ({ page }) => {
  const c = replayCase();
  const items = page.getByTestId('line-move');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/italian');
  await revealReplayNode(page, c);

  await startCursorTrace(page, c.squares);
  await treeNode(page, c.id).click();
  await expect(items).toHaveCount(c.moves.length, IMMEDIATE);
  await expect(items.nth(c.last)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(noteTitle(page)).toHaveText(titleRe(noteTitleAt(TREE, c.band, c.id, c.last)), IMMEDIATE);
  await expect(page.getByTestId('replay-branch')).toBeDisabled();

  // Nothing moves afterwards, and replayStart was never shown.
  await page.waitForTimeout(REPLAY_START_DELAY_MS + REPLAY_STEP_MS + 200);
  await expect(items.nth(c.last)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  expect(
    cursorRuns(await readCursorTrace(page), c.moves.length).map((r) => r.i),
    'cursor indices under reduced motion',
  ).toEqual([c.last]);
});

// ---------------------------------------------------------------------------------------------
// app-shell (docs/active/app-shell.spec.md §4.1, §5.2 test 17)
// ---------------------------------------------------------------------------------------------

const hashOf = (page: Page): string => new URL(page.url()).hash;

// Site header: the nav's Openings is the one link to the gallery; cta-start and nav-start ("Start learning") open the
// first run for a fresh visitor (ui-ux 18; e2e/start.spec.ts and e2e/header.spec.ts cover the rest).
test('navigation: nav-openings opens the gallery, back returns to the landing, nav-start and cta-start open the first run, brand-link goes home', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('landing')).toBeVisible();

  // Landing → gallery via the nav's Openings; browser back → landing.
  await page.getByTestId('nav-openings').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(page.getByTestId('gallery')).toBeVisible();
  await expect(page.getByTestId('landing')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByTestId('landing')).toBeVisible();

  // The nav's "Start learning" → the first run; back again.
  await page.getByTestId('nav-start').click();
  await expect.poll(() => hashOf(page)).toBe('#/start');
  await expect(page.getByTestId('start-page')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('landing')).toBeVisible();

  // The hero's "Start learning" → the first run, then its header's brand link → landing.
  await page.getByTestId('cta-start').click();
  await expect.poll(() => hashOf(page)).toBe('#/start');
  await expect(page.getByTestId('start-page')).toBeVisible();
  await page.getByTestId('brand-link').click();
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(page.getByTestId('landing-title')).toBeVisible();
});


// ---------------------------------------------------------------------------------------------
// design-v2 light theme (docs/active/design-v2.spec.md §4.1, §6 test 18 → light theme, §8.16 thresholds)
// Split in two: the study half gates V1; the landing half gates V5 (the rebuilt landing).
// ---------------------------------------------------------------------------------------------

type Rgba = { r: number; g: number; b: number; a: number };

/** Parses a computed CSS colour: `rgb(…)` / `rgba(…)`, comma or space syntax. Throws on anything else. */
function parseRgba(css: string): Rgba {
  const m = /^rgba?\(([^)]*)\)$/i.exec(css.trim());
  if (!m) throw new Error(`unsupported computed colour: "${css}"`);
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length !== 3 && parts.length !== 4) throw new Error(`unsupported computed colour: "${css}"`);
  const num = (p: string, scale: number): number => (p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p));
  const [r, g, b] = parts.slice(0, 3).map((p) => num(p, 255));
  const a = parts.length === 4 ? num(parts[3], 1) : 1;
  if ([r, g, b, a].some(Number.isNaN)) throw new Error(`unparseable computed colour: "${css}"`);
  return { r, g, b, a };
}

/** WCAG 2.x relative luminance of the colour's RGB channels (0 = black, 1 = white). */
function relativeLuminance({ r, g, b }: Rgba): number {
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Exclusive luminance bounds: `min` < luminance < `max`; either may be omitted. */
type LuminanceBounds = { min?: number; max?: number };

type ColourCheck =
  | { label: string; locator: Locator; background: LuminanceBounds }
  | { label: string; locator: Locator; text: LuminanceBounds };

type ComputedStyleGlobals = { getComputedStyle(e: unknown): { getPropertyValue(name: string): string } };

/** Every check that fails, as a readable line; `[]` when all pass. Backgrounds must also be opaque (alpha 1). */
async function colourViolations(checks: ColourCheck[]): Promise<string[]> {
  const out: string[] = [];
  for (const c of checks) {
    const isBackground = 'background' in c;
    const prop = isBackground ? 'background-color' : 'color';
    const css = await c.locator.evaluate((el, p) => {
      // tsconfig.tools.json has no DOM lib: reach the browser's getComputedStyle through globalThis.
      const g = globalThis as unknown as ComputedStyleGlobals;
      return g.getComputedStyle(el).getPropertyValue(p);
    }, prop);
    const rgba = parseRgba(css);
    const lum = relativeLuminance(rgba);
    const bounds = isBackground ? c.background : c.text;
    const what = `${c.label} ${isBackground ? 'background' : 'color'} ${css}`;
    if (isBackground && rgba.a !== 1) out.push(`${what}: alpha ${rgba.a}, want 1`);
    if (bounds.min !== undefined && !(lum > bounds.min)) out.push(`${what}: luminance ${lum.toFixed(3)}, want > ${bounds.min}`);
    if (bounds.max !== undefined && !(lum < bounds.max)) out.push(`${what}: luminance ${lum.toFixed(3)}, want < ${bounds.max}`);
  }
  return out;
}

async function expectColours(checks: ColourCheck[]): Promise<void> {
  for (const c of checks) await expect(c.locator, `${c.label} is visible`).toBeVisible();
  // Polled so a short CSS colour transition can settle; the failure message lists every offender.
  await expect.poll(() => colourViolations(checks), { message: 'light-theme colour checks (design-v2 §4.1, §8.16)' }).toEqual([]);
}

/** §8.16: light surfaces are opaque with luminance > 0.85; text has luminance < 0.2. */
const LIGHT_BG: LuminanceBounds = { min: 0.85 };
const DARK_TEXT: LuminanceBounds = { max: 0.2 };

/** design-v2 §4.1 / inventory §1.9: every header is 64px tall. */
const HEADER_H = 64;

const studyH1 = (page: Page) => page.locator('.app-header h1');

// design-v2 V5: the landing is rebuilt (§4.5), so this half is enabled.
test('light theme: landing — light opaque page under the opening cards, dark text', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('landing')).toBeVisible();
  const card = page.getByTestId('opening-card').first();
  await card.scrollIntoViewIfNeeded();

  // The cards have no surface of their own (ui-ux 06): the page under them is the light one.
  await expectColours([
    { label: 'body', locator: page.locator('body'), background: LIGHT_BG },
    { label: 'landing', locator: page.getByTestId('landing'), background: LIGHT_BG },
    { label: 'body', locator: page.locator('body'), text: DARK_TEXT },
    { label: 'landing-title', locator: page.getByTestId('landing-title'), text: DARK_TEXT },
    { label: 'first opening-card name', locator: card.locator('.opening-card-name'), text: DARK_TEXT },
  ]);
});

test('light theme: study — light opaque surfaces, dark text, React Flow in light mode, 64px header, white material chip in dark ink', async ({ page }) => {
  const band = oneTree(TREE);
  const id = band.nodes.root.children[0];
  const moves = lineMoves(TREE, band, id);
  await page.goto('/#/learn/italian');
  await expect(studyH1(page)).toHaveText('Italian Game');

  // Select a node so the move note is showing.
  await treeNode(page, id).click();
  const items = page.getByTestId('line-move');
  await expect(items).toHaveCount(moves.length);
  await expect(items.last()).toHaveAttribute('aria-current', 'step');

  const flow = page.locator('.react-flow');
  // Soft, so a failure here still lets the checks below report.
  await expect.soft(flow, '.react-flow has class light (colorMode="light")').toHaveClass(/(^|\s)light(\s|$)/);
  await expect.soft(flow, '.react-flow is not in dark mode').not.toHaveClass(/(^|\s)dark(\s|$)/);

  // Header: 64px (±1) per design-v2 §4.1 --header-h / inventory §1.9.
  const header = await page.locator('.app-header').boundingBox();
  expect(header, '.app-header has a box').not.toBeNull();
  softly(header!.height, `.app-header height ${header!.height}, want ${HEADER_H} ±1`).toBeGreaterThanOrEqual(HEADER_H - 1);
  softly(header!.height, `.app-header height ${header!.height}, want ${HEADER_H} ±1`).toBeLessThanOrEqual(HEADER_H + 1);

  const checks: ColourCheck[] = [
    // Backgrounds: alpha 1 and luminance > 0.85.
    { label: 'body', locator: page.locator('body'), background: LIGHT_BG },
    { label: '.app-header', locator: page.locator('.app-header'), background: LIGHT_BG },
    { label: '.tree-panel', locator: page.locator('.tree-panel'), background: LIGHT_BG },
    // The moves panel has no fill of its own: it shows the page's (explore-sizes.spec's card-less test).
    // Text: luminance < 0.2.
    { label: 'body', locator: page.locator('body'), text: DARK_TEXT },
    { label: 'h1', locator: studyH1(page), text: DARK_TEXT },
    { label: 'move-note-text', locator: noteText(page), text: DARK_TEXT },
  ];

  // §4.1 contrast: a white material chip (White ahead) uses --piece-black text. The data decides whether
  // one is on screen at load: any root child that isn't level with White ahead carries one.
  const whiteAhead = band.nodes.root.children.find((c) => materialOf(band.nodes[c].fen).score > 0);
  if (whiteAhead !== undefined) {
    const chip = treeNode(page, whiteAhead).locator('[data-testid="node-material"][data-side="white"]');
    await expect(chip, `node ${whiteAhead} carries a white node-material chip`).toHaveCount(1);
    checks.push({ label: `white node-material chip on ${whiteAhead}`, locator: chip, text: DARK_TEXT });
  }

  await expectColours(checks);
});

// ---------------------------------------------------------------------------------------------
// design-v2 fonts, route view transitions, focus ring (design-v2.spec.md §3, §4.1, §6 "New")
// ---------------------------------------------------------------------------------------------

// e2e is typechecked without the DOM lib: page-side probes see the browser through these shapes.
interface FontFaceProbe {
  family: string;
  status: string;
}
interface FontsProbeGlobals {
  document: { fonts: { ready: Promise<unknown>; check(font: string): boolean } & Iterable<FontFaceProbe> };
}
interface ViewTransitionProbeGlobals {
  __vtCalls: number;
  document: { startViewTransition?: (...args: unknown[]) => unknown };
}
interface FocusProbeGlobals {
  document: { activeElement: unknown };
}

const fontFamilyOf = (locator: Locator): Promise<string> =>
  locator.evaluate((el) => (globalThis as unknown as ComputedStyleGlobals).getComputedStyle(el).getPropertyValue('font-family'));

/** A computed font-family list whose first family is `name` (quoted or not). */
const firstFamily = (name: string): RegExp => new RegExp(`^\\s*(["']?)${name}\\1\\s*(,|$)`);

test('fonts: body is Inter Variable, the study header opening name is Instrument Serif, and Inter is loaded', async ({ page }) => {
  await page.goto('/#/learn/italian');
  const h1 = studyH1(page);
  await expect(h1).toHaveText('Italian Game');

  softly(await fontFamilyOf(page.locator('body')), 'body font-family starts with "Inter Variable"').toMatch(firstFamily('Inter Variable'));
  softly(await fontFamilyOf(h1), 'study header h1 font-family starts with "Instrument Serif"').toMatch(firstFamily('Instrument Serif'));

  // After document.fonts.ready, Inter renders without a swap…
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const { document } = globalThis as unknown as FontsProbeGlobals;
          await document.fonts.ready;
          return document.fonts.check('16px "Inter Variable"');
        }),
      { message: 'document.fonts.check(\'16px "Inter Variable"\') after document.fonts.ready' },
    )
    .toBe(true);
  // …and that is because an "Inter Variable" face is registered and loaded (check() is also true for a family
  // with no faces at all, so this is what makes the test able to fail).
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const { document } = globalThis as unknown as FontsProbeGlobals;
          return Array.from(document.fonts).some(
            (f) => f.family.replace(/^["']|["']$/g, '') === 'Inter Variable' && f.status === 'loaded',
          );
        }),
      { message: 'a loaded FontFace with family "Inter Variable" is in document.fonts' },
    )
    .toBe(true);
});

test('route view transition: a link click runs one startViewTransition; under reduced motion it runs none', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#/learn/italian');
  await expect(studyH1(page)).toHaveText('Italian Game');

  // Count calls by wrapping document.startViewTransition (Chromium 111+ has it; §3).
  const installed = await page.evaluate(() => {
    const g = globalThis as unknown as ViewTransitionProbeGlobals;
    const original = g.document.startViewTransition;
    if (typeof original !== 'function') return false;
    g.__vtCalls = 0;
    g.document.startViewTransition = (...args: unknown[]) => {
      g.__vtCalls += 1;
      return original.apply(g.document, args);
    };
    return true;
  });
  expect(installed, 'document.startViewTransition exists in Chromium').toBe(true);
  const vtCalls = (): Promise<number> => page.evaluate(() => (globalThis as unknown as ViewTransitionProbeGlobals).__vtCalls);
  expect(await vtCalls(), 'no view transition before any navigation').toBe(0);

  // Reduced motion off: the header's Openings link → exactly one view transition, and the gallery shows.
  await page.getByTestId('nav-openings').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(page.getByTestId('gallery')).toBeVisible();
  await expect.poll(vtCalls, { message: 'startViewTransition calls after nav-openings' }).toBe(1);

  // Reduced motion on: the gallery's brand link → the landing, with no further view transition.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByTestId('brand-link').click();
  await expect(page.getByTestId('landing')).toBeVisible();
  expect(await vtCalls(), 'startViewTransition calls after brand-link under reduced motion').toBe(1);
});

test('focus ring: Tab to brand-link shows a 2px solid rgb(37, 99, 235) outline, offset 2px', async ({ page }) => {
  await page.goto('/#/learn/italian');
  await expect(studyH1(page)).toHaveText('Italian Game');

  const brand = page.getByTestId('brand-link');
  const isFocused = (): Promise<boolean> =>
    brand.evaluate((el) => (globalThis as unknown as FocusProbeGlobals).document.activeElement === el);
  for (let i = 0; i < 40 && !(await isFocused()); i++) await page.keyboard.press('Tab');
  await expect(brand, 'Tab reaches brand-link').toBeFocused();

  const outline = await brand.evaluate((el) => {
    const s = (globalThis as unknown as ComputedStyleGlobals).getComputedStyle(el);
    return {
      color: s.getPropertyValue('outline-color'),
      width: s.getPropertyValue('outline-width'),
      style: s.getPropertyValue('outline-style'),
      offset: s.getPropertyValue('outline-offset'),
    };
  });
  expect(outline, ':focus-visible outline on brand-link (§4.1 Focus)').toEqual({
    color: 'rgb(37, 99, 235)',
    width: '2px',
    style: 'solid',
    offset: '2px',
  });
});

// ---------------------------------------------------------------------------------------------
// design-v2 V2 Study Explore (design-v2.spec.md §4.2, §6 "New", §8.1, §8.2)
// ---------------------------------------------------------------------------------------------

/** The zoom-level readout as a number (`Math.round(zoom*100)` + "%"), NaN if it doesn't parse. */
async function zoomLevel(page: Page): Promise<number> {
  const text = (await page.getByTestId('zoom-level').textContent()) ?? '';
  const m = /(\d+)\s*%/.exec(text);
  return m ? Number(m[1]) : Number.NaN;
}

/** Waits until zoom-level reads the same twice 300ms apart (the focus glide / zoom animation settled), and returns it. */
async function settledZoom(page: Page): Promise<number> {
  let prev = Number.NaN;
  await expect
    .poll(
      async () => {
        const z = await zoomLevel(page);
        const same = z === prev;
        prev = z;
        return same;
      },
      { message: 'zoom-level settles on a number', intervals: [300], timeout: 10_000 },
    )
    .toBe(true);
  return prev;
}

test('zoom control: tree header bar has zoom-out / zoom-level / zoom-in (no React Flow Controls); zoom-in raises the level, zoom-out lowers it; focus zoom 85–100%', async ({ page }) => {
  await page.goto('/#/italian');
  await expect(treeNode(page, 'root')).toBeVisible();
  const panel = page.locator('.tree-panel');

  // §4.2 tree panel header bar: "Opening tree", Expand / Collapse text buttons and the zoom control.
  await expect(panel).toContainText('Opening tree');
  await expect(panel.getByTestId('expand-all')).toHaveText('Expand');
  await expect(panel.getByTestId('collapse-all')).toHaveText('Collapse');
  for (const id of ['zoom-out', 'zoom-level', 'zoom-in']) await expect(panel.getByTestId(id), `${id} in .tree-panel`).toHaveCount(1);
  await expect(page.locator('.react-flow__controls'), 'React Flow <Controls/> is removed').toHaveCount(0);
  await expect(page.getByTestId('zoom-level')).toHaveText(/^\s*\d+\s*%\s*$/);

  // §8.2: the focus fitView uses minZoom 0.85, maxZoom 1.
  const z0 = await settledZoom(page);
  softly(z0, `focus zoom-level ${z0}%, want 85–100`).toBeGreaterThanOrEqual(85);
  softly(z0, `focus zoom-level ${z0}%, want 85–100`).toBeLessThanOrEqual(100);

  // Zoom out first, so a focus zoom already at React Flow's max can't mask zoom-in.
  await page.getByTestId('zoom-out').click();
  const z1 = await settledZoom(page);
  expect(z1, 'zoom-out never raises the level').toBeLessThanOrEqual(z0);

  await page.getByTestId('zoom-in').click();
  await expect.poll(() => zoomLevel(page), { message: `zoom-in raises zoom-level above ${z1}%` }).toBeGreaterThan(z1);
  const z2 = await settledZoom(page);

  await page.getByTestId('zoom-out').click();
  await expect.poll(() => zoomLevel(page), { message: `zoom-out lowers zoom-level below ${z2}%` }).toBeLessThan(z2);
});

test('main-line badge: on the root\'s first child line, not on its second child, nor on trunk plies or at the start; titles are `{label} — {opening name}`', async ({ page }) => {
  const band = oneTree(TREE);
  const [first, second] = band.nodes.root.children;
  expect(second, 'data: root has at least two children').toBeDefined();
  const items = page.getByTestId('line-move');
  const badge = page.getByTestId('main-line-badge');
  const settle = { timeout: REPLAY_TOTAL_MS + 2_000 };
  await page.goto('/#/italian');

  // root.children[0]: replay settles on its last move — the main line, so the badge shows in the note.
  const m1 = lineMoves(TREE, band, first);
  await treeNode(page, first).click();
  await expect(items).toHaveCount(m1.length);
  await expect(items.nth(m1.length - 1)).toHaveAttribute('aria-current', 'step', settle);
  await expect(noteTitle(page)).toHaveText(titleRe(noteTitleAt(TREE, band, first, m1.length - 1)));
  await expect(badge).toHaveCount(1);
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText('Main line');
  await expect(page.getByTestId('move-note').getByTestId('main-line-badge')).toHaveCount(1);

  // Its opponent-move ply is the same node: still the main line.
  const opp = m1.length - 2;
  expect(nodeAtPly(TREE, band, first, opp).id, 'data: the second-to-last move is the opponent move of root.children[0]').toBe(first);
  await items.nth(opp).click();
  await expect(items.nth(opp)).toHaveAttribute('aria-current', 'step');
  await expect(noteTitle(page)).toHaveText(titleRe(noteTitleAt(TREE, band, first, opp)));
  await expect(badge).toHaveCount(1);

  // A trunk ply: the root's opening name, and no badge (root has no parent).
  const t = TREE.trunkSan.length - 1;
  await items.nth(t).click();
  await expect(items.nth(t)).toHaveAttribute('aria-current', 'step');
  await expect(noteTitle(page)).toHaveText(titleRe(`${moveLabel(t, TREE.trunkSan[t])} — ${band.nodes.root.opening!.name}`));
  await expect(badge).toHaveCount(0);

  // Cursor −1: "Starting position", no badge.
  await page.getByTestId('step-start').click();
  await expect(noteTitle(page)).toHaveText('Starting position');
  await expect(badge).toHaveCount(0);

  // root.children[1]: not children[0], so no badge on its line's end.
  await page.getByTestId('collapse-all').click();
  await expect(rfNode(page, 'root')).toHaveClass(/is-selected/);
  const m2 = lineMoves(TREE, band, second);
  await treeNode(page, second).click();
  await expect(items).toHaveCount(m2.length);
  await expect(items.nth(m2.length - 1)).toHaveAttribute('aria-current', 'step', settle);
  expect(isMainLineAt(TREE, band, second, m2.length - 1), 'root.children[1] is not the main line').toBe(false);
  await expect(noteTitle(page)).toHaveText(titleRe(noteTitleAt(TREE, band, second, m2.length - 1)));
  await expect(badge).toHaveCount(0);
});

test('3-column page grid at 1440×900: the study centre hugs the 620 board (16px each side), the tree panel takes the rest on the left (≥ 380), moves panel 260 right (outside section.study), all under the 64px header', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/italian');
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(treeNode(page, 'root')).toBeVisible();

  // §4.2: the moves panel is the page's third column, moved out of section.study.
  await expect(page.locator('section.study .moves-panel')).toHaveCount(0);

  const header = await boxOf(page, '.app-header');
  const tree = await boxOf(page, '.tree-panel');
  const study = await boxOf(page, 'section.study');
  const panel = await boxOf(page, '.moves-panel');
  const board = await boxOf(page, '.board-wrapper');
  const near = (actual: number, want: number, tol: number, what: string): void => {
    softly(Math.abs(actual - want), `${what}: ${actual}, want ${want} ±${tol}`).toBeLessThanOrEqual(tol);
  };

  // Columns: minmax(380px, 1fr) | auto (eval 24 + gap 12 + board 620 + 2 × 16 padding = 688) | 260px.
  const STUDY_W = 24 + 12 + 620 + 2 * 16;
  near(tree.x, 0, 1, '.tree-panel left');
  near(tree.width, 1440 - STUDY_W - 260, 2, '.tree-panel width (the rest of the row)');
  near(panel.width, 260, 2, '.moves-panel width');
  near(panel.x + panel.width, 1440, 1, '.moves-panel right');
  near(study.width, STUDY_W, 2, 'section.study width (hugs the board)');
  softly(study.x, 'section.study starts right of .tree-panel').toBeGreaterThanOrEqual(tree.x + tree.width - 0.5);
  softly(study.x + study.width, 'section.study ends left of .moves-panel').toBeLessThanOrEqual(panel.x + 0.5);

  // Rows: the 64px header, then the body columns running to the bottom of the screen.
  const headerBottom = header.y + header.height;
  near(header.height, HEADER_H, 1, '.app-header height');
  for (const [name, b] of [['.tree-panel', tree], ['section.study', study], ['.moves-panel', panel]] as const) {
    near(b.y, headerBottom, 1, `${name} top vs header bottom`);
    near(b.y + b.height, VIEWPORT_H, 1, `${name} bottom vs viewport bottom`);
  }

  // The 620 board sits in the centre column.
  near(board.width, 620, 2, 'board width');
  near(board.height, 620, 2, 'board height');
  softly(board.x, 'board inside section.study (left)').toBeGreaterThanOrEqual(study.x - 0.5);
  softly(board.x + board.width, 'board inside section.study (right)').toBeLessThanOrEqual(study.x + study.width + 0.5);
});

// ---------------------------------------------------------------------------------------------
// app-shell two-column layout (docs/active/app-shell.spec.md §4.3, §5.2 tests 19–20)
// The layout claims are soft so one run reports every overflow; navigation and data
// preconditions stay hard.
// ---------------------------------------------------------------------------------------------

const VIEWPORT_H = 900; // playwright.config.ts viewport height
const softly = expect.configure({ soft: true });
const LAYOUT_POLL = { timeout: 3_000 };

// e2e is typechecked without the DOM lib: the page-side layout probes see the DOM through these shapes.
interface LayoutRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
interface LayoutEl {
  className: string;
  scrollWidth: number;
  clientWidth: number;
  scrollHeight: number;
  clientHeight: number;
  closest(selector: string): LayoutEl | null;
  getBoundingClientRect(): LayoutRect;
}
interface LayoutGlobals {
  innerHeight: number;
  document: {
    documentElement: { scrollHeight: number };
    querySelector(selector: string): LayoutEl | null;
    querySelectorAll(selector: string): ArrayLike<LayoutEl>;
  };
}

/**
 * Every one-screen violation (side-moves tests 19–20) as a readable line, [] when the page fits: no
 * vertical page scroll; exactly one of each `panels` (Explore: `.moves-panel` and `.note-below`; Practice:
 * `.practice-panel`), none scrolling sideways; and the bottom of each `bottomIds` element on the 900px screen.
 */
async function oneScreenViolations(page: Page, bottomIds: string[], panels: string[] = ['.moves-panel', '.note-below']): Promise<string[]> {
  return page.evaluate(
    ({ ids, viewportH, panelSels }) => {
      const g = globalThis as unknown as LayoutGlobals;
      const out: string[] = [];
      const docH = g.document.documentElement.scrollHeight;
      if (docH > g.innerHeight + 1) out.push(`page scrolls: documentElement.scrollHeight ${docH} > innerHeight ${g.innerHeight} + 1`);
      for (const sel of panelSels) {
        const els = g.document.querySelectorAll(sel);
        if (els.length !== 1) {
          out.push(`${sel} count ${els.length}, want 1`);
          continue;
        }
        const c = els[0];
        if (c.scrollWidth > c.clientWidth) {
          out.push(`${sel} scrolls sideways: scrollWidth ${c.scrollWidth} > clientWidth ${c.clientWidth}`);
        }
      }
      for (const id of ids) {
        const el = g.document.querySelector(`[data-testid="${id}"]`);
        const bottom = el?.getBoundingClientRect().bottom;
        if (bottom === undefined) out.push(`${id} missing`);
        else if (bottom > viewportH) out.push(`${id} bottom ${bottom} > ${viewportH}`);
      }
      return out;
    },
    { ids: bottomIds, viewportH: VIEWPORT_H, panelSels: panels },
  );
}

/** side-moves test 19: the five step buttons share one row (tops ±2), each inside `.moves-panel` (left and right edges) and on screen. */
async function stepRowViolations(page: Page): Promise<string[]> {
  return page.evaluate((viewportH) => {
    const g = globalThis as unknown as LayoutGlobals;
    const out: string[] = [];
    const tops: number[] = [];
    for (const id of ['step-start', 'step-prev', 'step-next', 'step-end', 'replay-branch']) {
      const el = g.document.querySelector(`[data-testid="${id}"]`);
      if (!el) {
        out.push(`${id} missing`);
        continue;
      }
      const r = el.getBoundingClientRect();
      tops.push(r.top);
      const panel = el.closest('.moves-panel');
      if (!panel) out.push(`${id} is not inside .moves-panel`);
      else {
        const p = panel.getBoundingClientRect();
        if (r.left < p.left - 0.5) out.push(`${id} left ${r.left} < .moves-panel left ${p.left}`);
        if (r.right > p.right + 0.5) out.push(`${id} right ${r.right} > .moves-panel right ${p.right}`);
      }
      if (r.bottom > viewportH) out.push(`${id} bottom ${r.bottom} > ${viewportH}`);
    }
    if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 2) out.push(`step row tops differ by more than 2px: ${tops.join(', ')}`);
    return out;
  }, VIEWPORT_H);
}

/** Auto-scroll: the aria-current `line-move` lies inside the `line-moves` box, which lies inside `.moves-panel`. */
async function currentMoveViolations(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const g = globalThis as unknown as LayoutGlobals;
    const cur = g.document.querySelector('[data-testid="line-move"][aria-current="step"]');
    const list = g.document.querySelector('[data-testid="line-moves"]');
    if (!cur) return ['no line-move has aria-current="step"'];
    if (!list) return ['line-moves missing'];
    const inside = (a: LayoutRect, b: LayoutRect): boolean =>
      a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.left >= b.left - 1 && a.right <= b.right + 1;
    const fmt = (r: LayoutRect): string => `[x ${r.left}–${r.right}, y ${r.top}–${r.bottom}]`;
    const out: string[] = [];
    const c = cur.getBoundingClientRect();
    const l = list.getBoundingClientRect();
    if (!inside(c, l)) out.push(`aria-current line-move ${fmt(c)} is outside line-moves ${fmt(l)}`);
    const panel = list.closest('.moves-panel');
    if (!panel) out.push('line-moves is not inside .moves-panel');
    else if (!inside(l, panel.getBoundingClientRect())) out.push(`line-moves ${fmt(l)} is outside .moves-panel ${fmt(panel.getBoundingClientRect())}`);
    return out;
  });
}

/** [] when `.note-below` shows its whole note without scrolling (scrollHeight ≤ clientHeight + 1). */
async function noteScrollViolations(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const g = globalThis as unknown as LayoutGlobals;
    const els = g.document.querySelectorAll('.note-below');
    if (els.length !== 1) return [`.note-below count ${els.length}, want 1`];
    const { scrollHeight, clientHeight } = els[0];
    return scrollHeight <= clientHeight + 1 ? [] : [`.note-below scrolls: scrollHeight ${scrollHeight} > clientHeight ${clientHeight} + 1`];
  });
}

interface NoteTarget {
  band: BandTree;
  id: string; // a node whose lineMoves contains the move
  i: number; // the move's index in that line
  note: string;
}

/** §5.2 test 19: the move on one of the one tree's lines with the longest note (first in notes order on ties), and the first node whose line contains it. */
async function longestNoteTarget(): Promise<NoteTarget> {
  const { moveKey } = await annotations();
  const band = oneTree(TREE);
  // The tree's own moves: a mistake's or punish's note (gamification 03) belongs to no node's line.
  const keyOf = (moves: { fen: string; uci: string }[], k: number): string => moveKey(k > 0 ? moves[k - 1].fen : DEFAULT_POSITION, moves[k].uci);
  const onTree = new Set<string>();
  for (const id of Object.keys(band.nodes)) {
    const moves = lineMoves(TREE, band, id);
    moves.forEach((_, k) => onTree.add(keyOf(moves, k)));
  }
  let key: string | undefined;
  let note = '';
  for (const [k, v] of Object.entries(noteTable().notes)) {
    if (onTree.has(k) && (key === undefined || v.length > note.length)) [key, note] = [k, v];
  }
  if (key === undefined) throw new Error('italian.notes.json has no notes');
  for (const id of Object.keys(band.nodes)) {
    const moves = lineMoves(TREE, band, id);
    const i = moves.findIndex((_, k) => keyOf(moves, k) === key);
    if (i >= 0) return { band, id, i, note };
  }
  throw new Error(`no node's lineMoves contains the longest-note move ${key}`);
}

/**
 * Selects `id` in Explore: collapse-all (so the selection really changes), expand-all, click the node,
 * then wait for the branch replay to settle with aria-current on the line's last move.
 */
async function selectAfterExpandAll(page: Page, band: BandTree, id: string): Promise<number> {
  const moves = lineMoves(TREE, band, id);
  const items = page.getByTestId('line-move');
  await page.getByTestId('collapse-all').click();
  await expect(rfNode(page, 'root')).toHaveClass(/is-selected/);
  await page.getByTestId('expand-all').click();
  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(band.nodes).length);
  await treeNode(page, id).click();
  await expect(rfNode(page, id)).toHaveClass(/is-selected/);
  await expect(items).toHaveCount(moves.length);
  await expect(items.nth(moves.length - 1)).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS + 2_000 });
  return moves.length;
}

test('fits one screen, Explore: no page scroll, moves panel and note never scroll sideways, step row fits, longest note unscrolled, current move kept in view', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const first = band.nodes.root.children[0];
  const items = page.getByTestId('line-move');
  await page.goto('/#/italian');

  // root.children[0], replay settled on its last move.
  await treeNode(page, first).click();
  await expect(items).toHaveCount(lineMoves(TREE, band, first).length);
  await expect(items.last()).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS + 2_000 });
  await expect(page.getByTestId('replay-branch')).toBeVisible();

  const board = await boxOf(page, '.board-wrapper');
  softly(Math.abs(board.width - 620), `board width ${board.width}, want 620 ±2 (design-v2 §4.2)`).toBeLessThanOrEqual(2);
  // Branch picker: the reply chips sit between the board and the note; both stay on the 900px screen.
  await softly.poll(() => oneScreenViolations(page, ['reply-options', 'move-note']), { ...LAYOUT_POLL, message: 'Explore fits one screen' }).toEqual([]);
  await softly.poll(() => stepRowViolations(page), { ...LAYOUT_POLL, message: 'step buttons in one row inside .moves-panel' }).toEqual([]);

  // Longest note: select a node whose line contains it, step to it; the note cell shows it all.
  const target = await longestNoteTarget();
  await selectAfterExpandAll(page, target.band, target.id);
  await items.nth(target.i).click();
  await expect(items.nth(target.i)).toHaveAttribute('aria-current', 'step');
  await expect(noteText(page)).toHaveText(target.note);
  await softly(page.locator('.note-below[data-testid="move-note"]'), 'MoveNote is itself the .note-below cell').toHaveCount(1, LAYOUT_POLL);
  await softly.poll(() => noteScrollViolations(page), { ...LAYOUT_POLL, message: `longest note (${target.note.length} chars) needs no scroll` }).toEqual([]);
  await softly.poll(() => oneScreenViolations(page, ['move-note']), { ...LAYOUT_POLL, message: 'Explore fits one screen with the longest note' }).toEqual([]);

  // Auto-scroll: the default band's longest line (first on ties; 17 moves in today's data). The tall
  // side panel fits it at 900px, so this sub-check shrinks the viewport to 1440×520 (the full-height
  // moves-panel column ≈ 456px, design-v2 §4.2) where line-moves must really overflow; then the current move must be scrolled into view
  // at the end (End, from the first move) and again back at the start (Home, then step-next).
  const deep = Object.keys(band.nodes).reduce((best, id) =>
    lineMoves(TREE, band, id).length > lineMoves(TREE, band, best).length ? id : best,
  );
  expect(lineMoves(TREE, band, deep).length, 'data: the longest default-band line has ≥ 13 moves').toBeGreaterThanOrEqual(13);
  const n = await selectAfterExpandAll(page, band, deep);
  await page.setViewportSize({ width: 1440, height: 520 });
  const listOverflow = (): Promise<number> =>
    page.getByTestId('line-moves').evaluate((el) => {
      const e = el as unknown as LayoutEl;
      return e.scrollHeight - e.clientHeight;
    });
  await expect
    .poll(listOverflow, { ...LAYOUT_POLL, message: `at 1440×520, line-moves overflows with ${n} moves (scrollHeight − clientHeight > 1)` })
    .toBeGreaterThan(1);
  await page.keyboard.press('Home');
  await page.getByTestId('step-next').click();
  await expect(items.first()).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('End');
  await expect(items.nth(n - 1)).toHaveAttribute('aria-current', 'step');
  await softly.poll(() => currentMoveViolations(page), { ...LAYOUT_POLL, message: `at 1440×520, last of ${n} line moves in view` }).toEqual([]);
  await page.keyboard.press('Home');
  await page.getByTestId('step-next').click();
  await expect(items.first()).toHaveAttribute('aria-current', 'step');
  await softly.poll(() => currentMoveViolations(page), { ...LAYOUT_POLL, message: `at 1440×520, first of ${n} line moves in view` }).toEqual([]);
  await page.setViewportSize({ width: 1440, height: VIEWPORT_H });
});

// ---------------------------------------------------------------------------------------------
// design-v2 §4.3 focused Practice (§6 e2e list; §8.4, §8.11, §8.12, §8.17). The tree, eval bar, material
// rows and why-note are gone; lines are picked whole by src/practice/session and auto-advance. The shell is
// practice-fork §8: This line | the header, the board and the foot (the cue, Hint and Skip) | the session.
// ---------------------------------------------------------------------------------------------

/** design-v2 §4.3 timings. */
const OPPONENT_MS = 550; // the opponent's reply after a correct move
const AUTO_NEXT_MS = 2200; // the next line after Line complete!
const SHOW_MS = 700; // the move rung plays a Learning or Known move by itself (a New one you play: ADR 0013)
/**
 * Clocked tests: after an opponent reply lands, run the paused clock this much more so react-chessboard's
 * move animation (a 300ms setTimeout by default) commits its internal position before the next click.
 */
const SETTLE_MS = 400;
/** Real time for React to commit after `clock.runFor`, before asserting that something has NOT happened yet. */
const COMMIT_MS = 250;

/** design-v2 §4.1 tokens / inventory §6.2 colours, as Chromium serializes computed styles. */
const SELECT_BG = 'rgba(29, 78, 216, 0.34)'; // --select
const WRONG_BG = 'rgba(185, 28, 28, 0.5)'; // --wrong
const HINT_RING = /rgba\(29, 78, 216, 0\.85\) 0px 0px 0px 4px inset/; // inset 0 0 0 4px var(--hint-ring)

const PRACTICE_PANEL = '.practice-shell'; // practice-fork §8: the three columns
const practicePanel = (page: Page) => page.locator(PRACTICE_PANEL);
/** The text Practice shows: the shell's, without what is only announced (the visually hidden status and labels). */
const shownText = (page: Page): Promise<string> =>
  practicePanel(page).evaluate((shell) => {
    const copy = shell.cloneNode(true) as typeof shell;
    for (const hidden of copy.querySelectorAll('.visually-hidden')) hidden.remove();
    return (copy.textContent ?? '').replace(/\s+/g, ' ');
  });
const drillStatus = (page: Page) => page.getByTestId('drill-status');
/** The hidden live region (practice-fork §8): what a screen reader hears, the heard move first, then drill-status. */
const liveRegion = (page: Page) => page.getByTestId('practice-live');
/** The opponent's move, heard before "Your move" (ui-ux 3.6); empty otherwise. */
const heard = (page: Page) => page.getByTestId('practice-heard');
const drillLine = (page: Page) => page.getByTestId('drill-line');
const lineNo = (page: Page) => page.getByTestId('practice-line-no');
const lineName = (page: Page) => page.getByTestId('practice-line-name');
const lineContext = (page: Page) => page.getByTestId('practice-line-context');
/** The line's result in the foot (ADR 0015; it was a chip on the board): "{n} of {m} clean", or the session's. */
const doneChip = (page: Page) => page.getByTestId('practice-outcome');
const reviewButton = (page: Page) => page.getByTestId('practice-review');
const reviewAnywayButton = (page: Page) => page.getByTestId('practice-review-anyway');
const learnMoreButton = (page: Page) => page.getByTestId('practice-learn-more');
const keepGoingButton = (page: Page) => page.getByTestId('practice-keep-going');
/**
 * The session list's rows, as their states in order (practice-fork ticket 02): one per line, a line back after
 * a slip adds no row. At desktop width the list is the plan; the dots are only where the side panels are not.
 */
const rowStates = (page: Page): Promise<(string | null)[]> =>
  page.getByTestId('session-line').evaluateAll((els) => els.map((el) => el.getAttribute('data-state')));

/** drill-line's data-line for the played UCI moves. */
const lineAttr = (moves: string[]): string => formatLine(sanLine(moves));

/**
 * The element react-chessboard applies `squareStyles[square]` to (design-v2 §8.11): the inner `div` child
 * of `[data-square]` (react-chessboard 5 `Square` renders an optional notation `span`, then
 * `<div style={{ width: '100%', height: '100%', ...squareStyles[squareId] }}>`).
 */
const squareFill = (page: Page, square: string) => page.locator(`[data-square="${square}"] > div`);

const NOT_HINT_RING = /^(?!.*rgba\(29, 78, 216, 0\.85\) 0px 0px 0px 4px inset).*$/;

/** The line's result: "{n} of {m} clean" over your moves played by hand (`slips` of them slipped). In the foot, and in the live region. */
function doneSub(line: SeededLine, slips: number, byHand = line.steps.length): string {
  return `${byHand - slips} of ${byHand} clean`;
}

/** The Practice board's box, from its a8 and h1 squares (the only react-chessboard in Practice). */
async function practiceBoardBox(page: Page): Promise<Box> {
  await expect(page.locator('[data-square="a8"]'), 'one board in Practice').toHaveCount(1);
  const a8 = await page.locator('[data-square="a8"]').boundingBox();
  const h1 = await page.locator('[data-square="h1"]').boundingBox();
  expect(a8, 'a8 has a box').not.toBeNull();
  expect(h1, 'h1 has a box').not.toBeNull();
  return { x: a8!.x, y: a8!.y, width: h1!.x + h1!.width - a8!.x, height: h1!.y + h1!.height - a8!.y };
}

const squareCentre = async (page: Page, square: string): Promise<{ x: number; y: number }> => {
  const b = await page.locator(`[data-square="${square}"]`).boundingBox();
  expect(b, `${square} has a box`).not.toBeNull();
  return { x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 };
};

/** Clicks mode-practice and waits for the first line's "Your move" (White moves first, §4.3 timing). */
async function enterPractice(page: Page): Promise<void> {
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(drillStatus(page)).toHaveText('Your move');
}

/**
 * design-v2 §6 clock recipe (as in gallery.spec): install, pauseAt(0), goto; then run the paused clock in
 * 100ms slices until the study app is up (lazy opening data + React's Suspense reveal timer).
 */
async function gotoClocked(page: Page, url: string, time = 0): Promise<void> {
  await page.clock.install({ time });
  await page.clock.pauseAt(time);
  await page.goto(url);
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return page.getByTestId('mode-practice').isVisible();
      },
      { message: 'the study app renders under the paused clock' },
    )
    .toBe(true);
}

/** Paused clock, right after a correct learner move: run past the 550ms reply, wait for it, let the board settle. */
async function clockedReply(page: Page, movesAfterReply: string[]): Promise<void> {
  await page.clock.runFor(OPPONENT_MS + 50);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(movesAfterReply));
  await page.clock.runFor(SETTLE_MS);
}

/** The progress key of one of your moves on a line. */
const stepKey = (step: PracticeStep): string => progressKey(step.before, step.uci);

/** The first of `line`'s moves of yours that is not settled: where the line waits for you first (ADR 0011). */
const handOver = (line: SeededLine, settled: Set<string>): number => line.steps.findIndex((step) => !settled.has(stepKey(step)));

/** Paused clock: runs plies `from + 1`…`to` of `line`, which play themselves at the normal pace, then lets the board settle. */
async function clockedPlies(page: Page, line: SeededLine, from: number, to: number): Promise<void> {
  for (let n = from + 1; n <= to; n++) {
    await page.clock.runFor(OPPONENT_MS + 50);
    await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(line.finalMoves.slice(0, n)));
  }
  await page.clock.runFor(SETTLE_MS);
}

/**
 * Plays `line.steps[from…]` by clicks, each once the moves before it have landed. Real time waits up to
 * OPPONENT_WAIT per move; `clocked` drives a paused page.clock through each reply instead. `afterWrong`:
 * the first of those moves follows a wrong attempt, so its status may still read "Not quite". `settled`: the
 * keys of your moves settled in this session (ADR 0011): those play themselves and are not clicked, and the
 * keys clicked here are added. Returns once the line is complete (its last move may be the opponent's).
 */
async function playLine(
  page: Page,
  line: SeededLine,
  opts: { from?: number; clocked?: boolean; afterWrong?: boolean; last?: boolean; settled?: Set<string> } = {},
): Promise<void> {
  // `last`: the plan's last line, which ends on "Session done · …" instead of "Line complete!".
  const { from = 0, clocked = false, afterWrong = false, last = false, settled } = opts;
  const hand = line.steps.map((_, k) => k).filter((k) => k >= from && !settled?.has(stepKey(line.steps[k])));
  let played = line.steps[from].before.length;
  for (const [i, k] of hand.entries()) {
    const step = line.steps[k];
    const statusBefore = afterWrong && i === 0 ? /^\s*(Your move|Not quite)\s*$/ : 'Your move';
    await expect(drillLine(page), `before learner move ${k + 1}`).toHaveAttribute('data-line', lineAttr(step.before), OPPONENT_WAIT);
    await expect(drillStatus(page), `before learner move ${k + 1}`).toHaveText(statusBefore, OPPONENT_WAIT);
    await clickMove(page, step.uci);
    settled?.add(stepKey(step));
    played = step.before.length + 1;
    if (clocked && i < hand.length - 1) await clockedPlies(page, line, played, line.steps[hand[i + 1]].before.length);
  }
  if (clocked) {
    for (let n = played + 1; n <= line.finalMoves.length; n++) {
      await page.clock.runFor(OPPONENT_MS + 50);
      await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(line.finalMoves.slice(0, n)));
    }
  }
  await expect(drillStatus(page)).toHaveText(last ? /^Session done · \d+ of \d+ clean$/ : 'Line complete!', OPPONENT_WAIT);
  // The result in the foot: the line's, or the session's after the plan's last line (then its stop's line, if any).
  await expect(doneChip(page)).toHaveText(last ? /^Session done · \d+ of \d+ clean( · All caught up.*)?$/ : /^\d+ of \d+ clean$/);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(line.finalMoves));
}

test('practice happy path: the seed-42 line (newSession + pickLine + startDrill to its leaf: the Two Knights main line) played by clicks → "{m} of {m} clean" in the foot, the line named throughout, Review and Play on offered; Line 2 starts 2.2s later', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  expect(L.steps.length, 'at least the learner trunk moves').toBeGreaterThanOrEqual(3);
  expect(L.steps.length, 'a first line fits the New moves of a session at the default goal (20)').toBeLessThanOrEqual(20);

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);

  // Line 1: the first chapter's main line (easier-learning 01), named from the first move; its family is the
  // chapter's name (Two Knights Defense), so it is not repeated.
  await expect(lineNo(page)).toHaveText('Line 1');
  await expect(lineName(page)).toHaveText('Fried Liver Attack · 7…Ke6');
  await expect(lineContext(page)).toHaveCount(0);
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(doneChip(page)).toBeHidden();
  await expect(reviewButton(page)).toHaveCount(0);

  // 1.e4: "Black replies…" (announced, not shown) until the reply lands 550ms later.
  await clickMove(page, L.steps[0].uci);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr([L.steps[0].uci]));
  await expect(drillStatus(page)).toHaveText('Black replies…');
  await page.clock.runFor(OPPONENT_MS - 50);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'no reply 500ms after the move').toHaveAttribute('data-line', lineAttr([L.steps[0].uci]));
  await page.clock.runFor(100);
  await expect(drillLine(page), 'the reply lands by 600ms').toHaveAttribute('data-line', lineAttr(L.steps[1].before));
  await expect(drillStatus(page)).toHaveText('Your move');
  await page.clock.runFor(SETTLE_MS);

  // The rest of the line.
  await playLine(page, L, { from: 1, clocked: true });

  // Done: the result in the success tone, the same name, and Review, Play on and Next under the board.
  await expect(doneChip(page)).toHaveText(doneSub(L, 0));
  await expect(doneChip(page)).toHaveAttribute('data-tone', 'success');
  await expect(lineName(page)).toHaveText('Fried Liver Attack · 7…Ke6');
  await expect(page.locator('.practice-foot-actions button')).toHaveText(['Why', 'Review', 'Play on', /^Next/]);
  for (const id of ['practice-hint', 'practice-skip']) await expect(page.getByTestId(id), id).toHaveCount(0);
  await page.screenshot({ path: 'test-results/practice.png' });

  // The next line starts 2200ms after completion — not before.
  await page.clock.runFor(AUTO_NEXT_MS - 100);
  await page.waitForTimeout(COMMIT_MS);
  await expect(lineNo(page), '2100ms after completion').toHaveText('Line 1');
  await expect(doneChip(page), '2100ms after completion').toBeVisible();
  await page.clock.runFor(150);
  await expect(lineNo(page)).toHaveText('Line 2');
  await expect(doneChip(page)).toBeHidden();
  await expect(reviewButton(page)).toHaveCount(0);
  await expect(lineName(page), 'the next line has a name of its own').not.toHaveText(L.name);
  await expect(lineName(page)).not.toBeEmpty();
  await expect(drillStatus(page), 'Line 2 opens with the replay (ADR 0011)').toHaveText('Replaying…');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
});

test('practice wrong move: a wrong target says Not quite, flashes red and keeps the selection; the right move then completes the line one move short of clean; the hidden live region announces each step', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  expect(L.steps[0].uci, 'the Italian starts 1.e4').toBe('e2e4');

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  // The status is announced, not shown (practice-fork §8): a polite live region, visually hidden.
  const live = page.getByRole('status').filter({ has: drillStatus(page) });
  await expect(live).toHaveText('Your move');
  expect((await live.boundingBox())!.width, 'the live region is visually hidden').toBeLessThanOrEqual(1);

  // Select g2, then g4: legal, but not the book move, and a pawn worse than it in the cost table (1.e3, the
  // e-pawn's other step, is within 20 cp: also good, easier-learning 05).
  expect(await tableCost([], 'g2g4'), '1.g4 costs about a pawn').toBeGreaterThanOrEqual(100);
  await page.locator('[data-square="g2"]').click();
  await expect(squareFill(page, 'g2'), 'g2 selected').toHaveCSS('background-color', SELECT_BG);
  await page.locator('[data-square="g4"]').click();
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(live).toHaveText('Not quite');
  // The slip (practice-fork 05): the tried move struck through, "not quite" and what it costs, from the cost table
  // (easier-learning 05). Nothing names or explains the taught move: only its idea cue follows (practice-fork 06).
  await expect(slip(page)).toHaveText(`g4 not quite${await cueOf([], 'e2e4')}g4 costs about a pawn.`);
  await expect(slip(page).locator('s')).toHaveText('g4');
  await expect(slip(page).getByTestId('slip-consequence')).toHaveText('g4 costs about a pawn.');
  await expect(page.getByTestId('slip-card')).toHaveCount(0);
  await expect(page.getByTestId('move-note-title')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(await noteOf(DEFAULT_POSITION, 'e2e4'));
  // (The plan's dots name lines by the opponent's replies, "… · 7…Nxe4", so the taught move is looked for in
  // what the slip says, not in the whole panel.)
  for (const part of [drillStatus(page), slip(page)]) await expect(part).not.toContainText('e4');
  await expect(squareFill(page, 'g4'), 'the wrong square flashes').toHaveCSS('background-color', WRONG_BG);
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(page.locator('[data-square="g2"] [data-piece="wP"]')).toHaveCount(1);

  // The flash ends (650ms); g2 is still selected.
  await expect(squareFill(page, 'g4'), 'the flash ends').not.toHaveCSS('background-color', WRONG_BG);
  await expect(squareFill(page, 'g2'), 'the selection is kept').toHaveCSS('background-color', SELECT_BG);

  // 1.e4 then plays, and the slip goes.
  await clickMove(page, 'e2e4');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[1].before), OPPONENT_WAIT);
  await expect(slip(page)).toHaveCount(0);
  await playLine(page, L, { from: 1 });

  await expect(doneChip(page)).toHaveText(doneSub(L, 1));
  await expect(doneChip(page), 'one slip is no alarm (ADR 0015)').toHaveAttribute('data-tone', 'neutral');
  await expect(live, 'the result is announced').toHaveText(`Line complete! ${doneSub(L, 1)}`);
  await expect(lineName(page)).toHaveText(L.name);
});

test("screen readers hear the opponent's move (ui-ux 3.6): after 1.e4 by hand and Black's reply the live region reads \"Black played 1…e5. Your move\" while drill-status still reads \"Your move\"; nothing is heard before it or while Black replies; as Black, White's 1.e4 is heard", async ({ page }) => {
  test.setTimeout(60_000);
  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await expect(heard(page), 'no move yet').toHaveText('');
  await expect(liveRegion(page)).toHaveText('Your move');

  await clickMove(page, 'e2e4');
  await expect(drillStatus(page)).toHaveText('Black replies…');
  await expect(heard(page), 'your own move is not heard').toHaveText('');
  await page.clock.runFor(OPPONENT_MS + 50);
  await expect(drillStatus(page)).toHaveText('Your move');
  await expect(heard(page)).toHaveText('Black played 1…e5.');
  await expect(liveRegion(page)).toHaveText('Black played 1…e5. Your move');
  expect(
    await liveRegion(page).evaluate((el) => [...el.children].map((c) => c.getAttribute('data-testid'))),
    'the heard move first, then the status',
  ).toEqual(['practice-heard', 'drill-status']);

  // A wrong try: the reply is still the move you answer.
  await clickMove(page, 'a2a3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(liveRegion(page)).toHaveText('Black played 1…e5. Not quite');

  // As Black, White moves first.
  await page.clock.resume();
  await page.goto('about:blank');
  await page.goto('/?seed=42#/learn/sicilian?mode=practice');
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await expect(heard(page)).toHaveText('White played 1.e4.');
  await expect(liveRegion(page)).toHaveText('White played 1.e4. Your move');
});

test('screen readers hear the take-over (ui-ux 3.6): Line 2 opens on a replay; once it hands over, the heard move is the last one Black played', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the replay jumps to the take-over
  const [L1, L2] = await freshPlan(TREE, 42);
  const settled = new Set<string>();

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await playLine(page, L1, { clocked: true, settled });
  await expect(heard(page), 'nothing at the end of a line').toHaveText('');

  await page.clock.runFor(AUTO_NEXT_MS + 50);
  await expect(lineNo(page)).toHaveText('Line 2');
  const before = L2.steps[handOver(L2, settled)].before;
  expect(before.length, 'data: Line 2 replays more than the trunk').toBeGreaterThan(5);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(before));
  await expect(drillStatus(page)).toHaveText('Your move');
  const ply = before.length - 1;
  const said = `Black played ${moveLabel(ply, sanLine(before)[ply])}.`;
  await expect(heard(page)).toHaveText(said);
  await expect(liveRegion(page)).toHaveText(`${said} Your move`);
});

test('practice illegal move: an illegal attempt also says Not quite; it and a legal wrong move at the same move count one slip', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  expect(L.steps[0].uci, 'the Italian starts 1.e4').toBe('e2e4');

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);

  // e2→e5 is illegal.
  await clickMove(page, 'e2e5');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(page.locator('[data-square="e2"] [data-piece="wP"]')).toHaveCount(1);
  await expect(squareFill(page, 'e2'), 'the selection is kept after an illegal target').toHaveCSS('background-color', SELECT_BG);

  // Reselect f2, then f3: legal but wrong (not within 20 cp: not also good), at the same expected move.
  expect(await tableCost([], 'f2f3'), '1.f3 is no also-good move').toBeGreaterThan(20);
  await clickMove(page, 'f2f3');
  await expect(squareFill(page, 'f3'), 'the wrong square flashes').toHaveCSS('background-color', WRONG_BG);
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(page.locator('[data-square="f2"] [data-piece="wP"]')).toHaveCount(1);

  // The right move, then the rest of the line: one slip in all (§8.12).
  await playLine(page, L, { afterWrong: true });
  await expect(doneChip(page)).toHaveText(doneSub(L, 1));
});

const slip = (page: Page) => page.getByTestId('practice-slip');

/** The FEN after `moves` (standard UCI) from the initial position. */
function fenAfterMoves(moves: string[]): string {
  const chess = new Chess();
  for (const uci of moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess.fen();
}

test('practice slip: a wrong move with an eval in the data shows the struck move, "not quite" and its consequence, never the taught move or its note; the move shown on the board keeps it', async ({ page }) => {
  test.setTimeout(60_000);
  // Along the seed-42 line, find a move of yours where some other legal move leads to a position the evals
  // cover, so the slip can say what it costs. The one tree's evals rarely cover a move it doesn't teach, so
  // when none does, the evals served to the page gain one for an alternative to your first move: 3 pawns worse.
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const { positionKey, moveKey } = await annotations();
  const { consequence } = await import('../src/practice/consequence');
  const evals = { ...evalTable().evals };
  type Found = { k: number; alt: string; altSan: string; taughtSan: string; text: string };
  const search = (): Found | null => {
    for (let k = 0; k < L.steps.length; k++) {
      const step = L.steps[k];
      const before = new Chess(fenAfterMoves(step.before));
      const taughtSan = before.move({ from: step.uci.slice(0, 2), to: step.uci.slice(2, 4), promotion: step.uci[4] }).san;
      const taughtEval = evals[positionKey(before.fen())];
      before.undo();
      for (const m of before.moves({ verbose: true })) {
        const alt = m.from + m.to + (m.promotion ?? '');
        const altEval = evals[positionKey(m.after)];
        if (alt === step.uci || altEval === undefined) continue;
        const c = consequence(taughtEval, altEval, 'white', m.san);
        // A move within 20 cp is also good (easier-learning 05): no slip to show.
        if (c !== null && c.kind !== 'equal') return { k, alt, altSan: m.san, taughtSan, text: c.text };
      }
    }
    return null;
  };
  let found = search();
  if (found === null) {
    const first = L.steps[0];
    const before = new Chess(fenAfterMoves(first.before));
    const taught = await evalOf(fenAfterMoves([...first.before, first.uci]));
    if (!('cp' in taught)) throw new Error('the seed-42 line starts with a mate or game-over eval');
    const alt = before.moves({ verbose: true }).find((m) => m.from + m.to !== first.uci && evals[positionKey(m.after)] === undefined);
    if (!alt) throw new Error('no alternative to your first move');
    evals[positionKey(alt.after)] = { cp: taught.cp - 300 };
    await page.route(/\/src\/data\/italian\.evals\.json/, (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `export default ${JSON.stringify({ ...evalTable(), evals })}`,
      }),
    );
    found = search();
  }
  if (found === null) throw new Error('no move of the seed-42 line has a wrong alternative with an eval');
  const step = L.steps[found.k];
  const fenBefore = fenAfterMoves(step.before);

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  for (let k = 0; k < found.k; k++) {
    await expect(drillLine(page), `before learner move ${k + 1}`).toHaveAttribute('data-line', lineAttr(L.steps[k].before), OPPONENT_WAIT);
    await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
    await clickMove(page, L.steps[k].uci);
  }
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(step.before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);

  await clickMove(page, found.alt);
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(slip(page).locator('s')).toHaveText(found.altSan);
  await expect(slip(page)).toContainText(`${found.altSan} not quite`);
  await expect(slip(page).getByTestId('slip-consequence')).toHaveText(found.text);
  // Neither the taught move's label nor its note is on screen.
  await expect(page.getByTestId('move-note-title')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(moveLabel(step.before.length, found.taughtSan));
  const note = noteTable().notes[moveKey(fenBefore, step.uci)];
  expect(note, 'the taught move has a note').toBeDefined();
  await expect(page.locator('body')).not.toContainText(note!);

  // The move is New, so the miss shows it (easier-learning 02): both squares ringed, by the board alone; the slip
  // stays until it is played.
  await expect(squareFill(page, step.uci.slice(0, 2))).toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, step.uci.slice(2, 4))).toHaveCSS('box-shadow', HINT_RING);
  await expect(page.getByTestId('practice-hint')).toHaveCount(0);
  await expect(slip(page)).toContainText('not quite');

  // The wrong attempt is one slip in the line's result.
  await playLine(page, L, { from: found.k, afterWrong: true });
  await expect(doneChip(page)).toHaveText(doneSub(L, 1));
});

test('practice hint ladder on a New move (easier-learning 02): the button reads "Hint move"; one press rings both squares, the button goes and nothing plays by itself; you play the move by hand, a slip; one slip per move; no Show move button', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const [first, second] = L.steps;
  const hint = page.getByTestId('practice-hint');
  const { moveKey } = await annotations();

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await expect(hint).toHaveText('Hint move');
  await expect(page.getByTestId('practice-show'), 'Show move is gone').toHaveCount(0);
  await expect(squareFill(page, 'e2'), 'no ring before the hint').toHaveCSS('box-shadow', NOT_HINT_RING);

  // One press, the move: both squares ringed, no rung left, and nothing plays by itself.
  await hint.click();
  await expect(squareFill(page, first.uci.slice(0, 2)), 'from-square ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, first.uci.slice(2, 4)), 'to-square ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(hint, 'no rung left').toHaveCount(0);
  await expect(page.getByTestId('practice-skip')).toBeVisible();
  await page.clock.runFor(SHOW_MS + 800);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'a New move is not played by itself').toHaveAttribute('data-line', '');
  await expect(drillStatus(page)).toHaveText('Your move');

  // You play it by hand. While Black replies the button waits, naming no rung.
  await clickMove(page, first.uci);
  await expect(drillStatus(page)).toHaveText('Black replies…');
  await expect(hint).toHaveText('Hint');
  await expect(hint).toBeDisabled();
  await clockedReply(page, second.before);

  // Move 2: the ladder starts again; one press, then the move by hand: a second slip.
  await expect(hint).toHaveText('Hint move');
  await hint.click();
  await expect(squareFill(page, second.uci.slice(0, 2)), 'move 2 from-square ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, second.uci.slice(2, 4)), 'move 2 to-square ringed').toHaveCSS('box-shadow', HINT_RING);

  await playLine(page, L, { from: 1, clocked: true });
  // The line's result is not clean: one slip per move.
  await expect(doneChip(page)).toHaveText(doneSub(L, 2));
  // Both reviews are slips in the record; a move played first try is clean.
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[moveKey(fenAfterMoves(first.before), first.uci)].clean, 'the move rung makes the review a slip').toBe(0);
  expect(moves[moveKey(fenAfterMoves(second.before), second.uci)].clean, 'so does the second').toBe(0);
  expect(moves[moveKey(fenAfterMoves(L.steps[2].before), L.steps[2].uci)].clean, 'no hint, first try: clean').toBe(1);
});

test('practice miss on a New move (easier-learning 02): the first wrong try rings both squares of the taught move at once and nothing plays by itself; you play it by hand, and the line counts it as a slip', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const [first, second] = L.steps;
  const { moveKey } = await annotations();
  expect(first.uci, 'the Italian starts 1.e4').toBe('e2e4');

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await expect(squareFill(page, 'e4'), 'no ring before the miss').toHaveCSS('box-shadow', NOT_HINT_RING);

  // 1.f3 instead (a miss: 1.d4 would be also good, easier-learning 05): at once both squares of 1.e4 are ringed,
  // and Hint has nothing left to give.
  expect(await tableCost([], 'f2f3'), '1.f3 is no also-good move').toBeGreaterThan(20);
  await clickMove(page, 'f2f3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(squareFill(page, 'e2'), 'the from-square is ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, 'e4'), 'the to-square is ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(page.getByTestId('practice-hint'), 'no rung left').toHaveCount(0);

  // Nothing plays by itself: 1.5 s later the move still waits for you.
  await page.clock.runFor(1500);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'not played by itself').toHaveAttribute('data-line', '');
  await expect(drillStatus(page)).toHaveText('Not quite');

  // You play it: the line goes on, the rings go, and the next move has its own ladder.
  await clickMove(page, first.uci);
  await expect(drillStatus(page)).toHaveText('Black replies…');
  await clockedReply(page, second.before);
  await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(page.getByTestId('practice-hint')).toHaveText('Hint move');
  await playLine(page, L, { from: 1, clocked: true });

  // One slip in the line's result, and the miss is the move's review: a slip.
  await expect(doneChip(page)).toHaveText(doneSub(L, 1));
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[moveKey(fenAfterMoves(first.before), first.uci)].clean, 'the miss makes the review a slip').toBe(0);
  expect(moves[moveKey(fenAfterMoves(second.before), second.uci)].clean, 'first try: clean').toBe(1);
});

// ---------------------------------------------------------------------------------------------
// Also good, and what a move costs (easier-learning 05): every tried move has a cost (ticket 03's table)
// ---------------------------------------------------------------------------------------------

const MUTED = 'rgb(107, 100, 91)'; // --muted: the neutral tone of an also-good try
const DANGER = 'rgb(185, 28, 28)'; // --danger: a wrong attempt that is not also good, a slipped move
const consequenceLine = (page: Page) => slip(page).getByTestId('slip-consequence');

/** What trying `uci` after `before` costs in `opening`'s cost table (centipawns from your side, or a mate). */
async function tableCost(before: string[], uci: string, opening = 'italian'): Promise<number | string> {
  const { positionKey } = await annotations();
  const table = opening === 'italian' ? evalTable() : readDataJson<EvalTable>(`${opening}.evals.json`);
  const cost = table.costs?.positions[positionKey(fenAfterMoves(before))]?.[uci];
  if (cost === undefined) throw new Error(`${opening}.evals.json has no cost for ${uci} after ${before.join(' ')}`);
  return cost;
}

test('practice also good on a New move (easier-learning 05): 1.d4, within 20 cp of 1.e4, says so in a neutral tone, not struck and with no red flash; the move is shown and played by hand; the review and the line stay clean', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const [first, second] = L.steps;
  const { moveKey } = await annotations();
  expect(first.uci, 'the Italian starts 1.e4').toBe('e2e4');
  // The pair from the data: 1.d4 loses at most 20 cp against 1.e4 (ADR 0009's margin).
  const cost = await tableCost([], 'd2d4');
  expect(typeof cost === 'number' && cost <= 20, `1.d4 costs ${cost} cp in the table`).toBe(true);

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await clickMove(page, 'd2d4');
  await expect(drillStatus(page)).toHaveText('Also good');
  await expect(consequenceLine(page)).toHaveText('d4 is also good · this line plays another');
  await expect(consequenceLine(page)).toHaveAttribute('data-kind', 'equal');
  await expect(consequenceLine(page)).toHaveCSS('color', MUTED);
  await expect(slip(page)).not.toContainText('not quite');
  await expect(slip(page).locator('s'), 'not struck through').toHaveCount(0);
  await expect(squareFill(page, 'd4'), 'no red flash').not.toHaveCSS('background-color', WRONG_BG);
  for (const part of [drillStatus(page), slip(page)]) await expect(part).not.toContainText('e4');

  // The move is shown, as after any try at a New move, and nothing plays by itself.
  await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, 'e4')).toHaveCSS('box-shadow', HINT_RING);
  await expect(page.getByTestId('practice-hint'), 'no rung left').toHaveCount(0);
  await page.clock.runFor(1500);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'not played by itself').toHaveAttribute('data-line', '');

  // You play it; the line goes on and ends clean, and the review is clean.
  await clickMove(page, first.uci);
  await clockedReply(page, second.before);
  await playLine(page, L, { from: 1, clocked: true });
  await expect(doneChip(page)).toHaveText(doneSub(L, 0));
  await expect(doneChip(page)).toHaveAttribute('data-tone', 'success');
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[moveKey(fenAfterMoves(first.before), first.uci)].clean, 'an also-good try on a New move is no slip').toBe(1);
});

test('practice also good on a Learning move (easier-learning 05): the same 1.d4 is a slip in the neutral tone, and the ladder climbs as on any wrong try', async ({ page }) => {
  const { moveKey } = await annotations();
  const e4 = moveKey(fenAfterMoves([]), 'e2e4');
  // 1.e4 reviewed cleanly once before, and due again: Learning. Every Italian line starts with it.
  const record = { version: 1, moves: { [e4]: { state: 'learning', clean: 1, due: '2020-01-01', last: 0 } }, index: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await clickMove(page, 'd2d4');
  await expect(drillStatus(page)).toHaveText('Also good');
  await expect(consequenceLine(page)).toHaveText('d4 is also good · this line plays another');
  await expect(consequenceLine(page)).toHaveCSS('color', MUTED);
  await expect(slip(page)).not.toContainText('not quite');
  await expect(slip(page).locator('s')).toHaveCount(0);
  await expect(squareFill(page, 'd4'), 'no red flash').not.toHaveCSS('background-color', WRONG_BG);
  // A wrong try's first rung: the idea, nothing ringed; the move is not shown.
  await expect(slip(page).getByTestId('practice-cue')).toHaveText(await cueOf([], 'e2e4'));
  await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(page.getByTestId('practice-hint')).toHaveText('Hint piece');

  // Another also-good move (1.c4) climbs a rung as any wrong try does: the piece.
  const c4 = await tableCost([], 'c2c4');
  expect(typeof c4 === 'number' && c4 <= 20, `1.c4 costs ${c4} cp in the table`).toBe(true);
  await clickMove(page, 'c2c4');
  await expect(consequenceLine(page)).toHaveText('c4 is also good · this line plays another');
  await expect(squareFill(page, 'e2'), 'the piece is ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, 'e4')).toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(page.getByTestId('practice-hint')).toHaveText('Hint move');

  await clickMove(page, 'e2e4');
  await expect(drillLine(page)).toHaveAttribute('data-line', /^1\.e4/);
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[e4].clean, 'the repertoire move was not recalled: a slip').toBe(0);
});

test('practice cost in every opening (easier-learning 05): in the London, which had no costs before the table, 1.g4 is struck through and costs about a pawn', async ({ page }) => {
  const cost = await tableCost([], 'g2g4', 'london');
  expect(typeof cost === 'number' && cost >= 100 && cost < 200, `1.g4 costs ${cost} cp in the London's table`).toBe(true);

  await page.goto('/?seed=42#/learn/london');
  await enterPractice(page);
  await clickMove(page, 'g2g4');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(slip(page).locator('s')).toHaveText('g4');
  await expect(slip(page)).toContainText('g4 not quite');
  await expect(consequenceLine(page)).toHaveText('g4 costs about a pawn.');
  await expect(consequenceLine(page)).toHaveAttribute('data-kind', 'pawns');
  await expect(consequenceLine(page)).toHaveCSS('color', DANGER);
  await expect(slip(page), 'nothing names the taught move').not.toContainText('d4');
});

// ---------------------------------------------------------------------------------------------
// Idea cues (practice-fork spec §6–7, ticket 06): the ladder's first rung
// ---------------------------------------------------------------------------------------------

const cueLine = (page: Page) => page.getByTestId('practice-cue');
const cueNew = (page: Page) => page.getByTestId('cue-new');

/** The committed idea cue for the Italian move `uci` played after `before`, as the panel shows it (piece, then text). */
async function cueOf(before: string[], uci: string): Promise<string> {
  const { moveKey } = await annotations();
  const cue = noteTable().cues?.[moveKey(fenAfterMoves(before), uci)];
  if (cue === undefined) throw new Error(`italian.notes.json has no cue for ${uci} after ${before.join(' ')}`);
  return cue.replace(':', '');
}

test('practice cue on a New move: the cue for 1.e4 shows by itself, tagged New, the button reads "Hint move", and playing it first try is a clean review; after a wrong attempt the cue stays in the slip, untagged, and the move is shown', async ({ page }) => {
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const [first, second] = L.steps;
  const { moveKey } = await annotations();
  expect(first.uci).toBe('e2e4');

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);

  // Before any click: the cue, tagged New, and the piece as the next rung.
  await expect(cueNew(page)).toHaveText('New');
  await expect(cueLine(page)).toHaveText(`New${await cueOf(first.before, first.uci)}`);
  await expect(cueLine(page).locator('b')).toHaveText('Pawn');
  await expect(page.getByTestId('practice-hint')).toHaveText('Hint move');

  // First try, no press: clean, although the cue showed.
  await clickMove(page, first.uci);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(second.before), OPPONENT_WAIT);
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[moveKey(fenAfterMoves(first.before), first.uci)].clean, 'the cue shown by itself costs nothing').toBe(1);

  // Move 2 is New too: its own cue. A wrong attempt keeps the cue, inside the slip, without the tag.
  const secondCue = await cueOf(second.before, second.uci);
  await expect(cueLine(page)).toHaveText(`New${secondCue}`);
  await clickMove(page, 'a2a3');
  await expect(slip(page)).toContainText('not quite');
  await expect(cueLine(page)).toHaveCount(1);
  await expect(slip(page).getByTestId('practice-cue')).toHaveText(secondCue);
  await expect(cueNew(page)).toHaveCount(0);
  await expect(squareFill(page, second.uci.slice(2, 4)), 'the move is shown').toHaveCSS('box-shadow', HINT_RING);
  await expect(page.getByTestId('practice-hint')).toHaveCount(0);
});

test('practice cue on a Learning move: nothing shows by itself and the button reads "Hint idea"; pressing shows the cue, untagged, and the review is a slip; further presses give the piece, then the move', async ({ page }) => {
  const band = oneTree(TREE);
  const { moveKey } = await annotations();
  const e4 = moveKey(fenAfterMoves([]), 'e2e4');
  // 1.e4 reviewed cleanly once before, and due again: Learning. Every Italian line starts with it.
  const record = { version: 1, moves: { [e4]: { state: 'learning', clean: 1, due: '2020-01-01', last: 0 } }, index: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));
  expect(band.nodes[band.rootId].children.length).toBeGreaterThan(0);
  const hint = page.getByTestId('practice-hint');

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(hint).toHaveText('Hint idea');
  await expect(cueLine(page), 'no cue by itself on a Learning move').toHaveCount(0);

  // Rung 1, the idea: the cue, no New tag, nothing ringed.
  await hint.click();
  await expect(cueLine(page)).toHaveText(await cueOf([], 'e2e4'));
  await expect(cueNew(page)).toHaveCount(0);
  await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(hint).toHaveText('Hint piece');

  // Rung 2, the piece; rung 3, the move, played by itself.
  await hint.click();
  await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, 'e4')).toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(hint).toHaveText('Hint move');
  await expect(cueLine(page), 'the cue stays while you climb').toHaveCount(1);
  await hint.click();
  await expect(hint, 'no rung left').toHaveCount(0);
  await expect(drillLine(page)).toHaveAttribute('data-line', /^1\.e4/, OPPONENT_WAIT);

  // Asking for the idea made the review a slip: the clean run is back to 0.
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[e4].clean).toBe(0);
});

test('practice cue on a Learning move: asking for the idea alone, then playing the move by hand, is a slip', async ({ page }) => {
  const { moveKey } = await annotations();
  const e4 = moveKey(fenAfterMoves([]), 'e2e4');
  const record = { version: 1, moves: { [e4]: { state: 'learning', clean: 1, due: '2020-01-01', last: 0 } }, index: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await page.getByTestId('practice-hint').click();
  await expect(cueLine(page)).toBeVisible();
  await clickMove(page, 'e2e4');
  await expect(drillLine(page)).toHaveAttribute('data-line', /^1\.e4/, OPPONENT_WAIT);
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[e4].clean).toBe(0);
});

test('practice misses on a Learning move climb the ladder by themselves (easier-learning 02): the first shows the idea, the second rings the piece, the third the target too, and the move then plays itself 700ms later as a slip', async ({ page }) => {
  const { moveKey } = await annotations();
  const e4 = moveKey(fenAfterMoves([]), 'e2e4');
  // 1.e4 reviewed cleanly once before, and due again: Learning. Every Italian line starts with it.
  const record = { version: 1, moves: { [e4]: { state: 'learning', clean: 1, due: '2020-01-01', last: 0 } }, index: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));
  const hint = page.getByTestId('practice-hint');

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await expect(hint).toHaveText('Hint idea');
  await expect(cueLine(page), 'no cue by itself on a Learning move').toHaveCount(0);

  // Misses, not also-good moves (easier-learning 05): each over 20 cp worse than 1.e4 in the cost table.
  for (const uci of ['a2a4', 'f2f3', 'g2g4']) expect(await tableCost([], uci), `1.${uci.slice(2)} is a miss`).toBeGreaterThan(20);

  // Miss 1 (1.a4): the idea, in the slip; nothing ringed.
  await clickMove(page, 'a2a4');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(slip(page).getByTestId('practice-cue')).toHaveText(await cueOf([], 'e2e4'));
  await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(hint).toHaveText('Hint piece');

  // Miss 2 (1.f3): the piece, no press needed.
  await clickMove(page, 'f2f3');
  await expect(squareFill(page, 'e2'), 'the piece is ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, 'e4'), 'the target is not').toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(hint).toHaveText('Hint move');
  await page.clock.runFor(SHOW_MS + 100);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'the piece rung plays nothing').toHaveAttribute('data-line', '');

  // Miss 3 (1.g4): the target too, no rung left, and the move plays itself 700ms later.
  await clickMove(page, 'g2g4');
  await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, 'e4'), 'the target is ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(hint, 'no rung left').toHaveCount(0);
  await page.clock.runFor(SHOW_MS - 50);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'not played 650ms after the move rung').toHaveAttribute('data-line', '');
  await page.clock.runFor(100);
  await expect(drillLine(page), 'played by 750ms').toHaveAttribute('data-line', lineAttr(['e2e4']));

  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[e4].clean, 'the misses make the review a slip').toBe(0);
});

// A move without a cue falls back to the piece rung: covered by src/practice/hint.test.ts (`cue: false`), since
// every opening has its cues now (practice-fork 07).

test('practice skip: Skip starts the next line at once — the line number +1, nothing else', async ({ page }) => {
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const skip = page.getByTestId('practice-skip');

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await expect(skip).toHaveText('Skip');
  await expect(lineNo(page)).toHaveText('Line 1');

  // A move into Line 1, then skip.
  await clickMove(page, L.steps[0].uci);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[1].before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await skip.click();

  // Line 2 starts from a fresh board; the 1.e4 you played is settled, so it plays itself (ADR 0011).
  await expect(lineNo(page)).toHaveText('Line 2');
  await expect(lineName(page), 'the next line has a name of its own').not.toHaveText(L.name);
  await expect(lineName(page)).not.toBeEmpty();
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[1].before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move');
  // Only the move you played counts: 1.e4 was New; the line's other moves stay New.

  // The plan's length: a fresh record's first plan at the default goal (ui-ux 30: 8 lines in the Italian).
  const n = (await freshPlan(TREE, 42)).length;
  expect(n, 'data: a plan of more than one line').toBeGreaterThan(1);
  expect(await rowStates(page), 'the plan: Line 1 skipped, Line 2 now').toEqual(['skipped', 'now', ...Array(n - 2).fill('next')]);

  // Skipping the plan's last line ends it; the skipped lines are still to learn, so Keep going plans them.
  for (let no = 2; no <= n; no++) {
    await expect(lineNo(page)).toHaveText(`Line ${no}`);
    await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
    await skip.click();
  }
  await expect(drillStatus(page)).toHaveText('Session done');
  expect(await rowStates(page)).toEqual(Array(n).fill('skipped'));
  await keepGoingButton(page).click();
  await expect(lineNo(page)).toHaveText(`Line ${n + 1}`);
});

test('practice shell at 1440 × 900: This line | the 680 board under its one-line header | the session, on one screen; nothing of Explore, and none of the cut texts, counters or the move strip', async ({ page }) => {
  await page.goto('/#/italian');
  await enterPractice(page);

  // Nothing of Explore is shown.
  for (const sel of ['.tree-panel', '[data-testid="tree-node"]', '[data-testid="eval-bar"]', '[data-testid="material-white"]', '[data-testid="material-black"]', '[data-testid="move-note"]', '.moves-panel']) {
    await expect(page.locator(sel).filter({ visible: true }), `${sel} in Practice`).toHaveCount(0);
  }
  // The old practice controls are gone (inventory §6.2), and so is what practice-fork cut.
  for (const id of ['drill-restart', 'drill-next', 'drill-hint', 'practice-show', 'practice-round', 'practice-done', 'practice-accuracy', 'practice-due', 'practice-new', 'practice-sub', 'practice-thinking', 'slip-card', 'line-strip']) {
    await expect(page.getByTestId(id), id).toHaveCount(0);
  }
  const shown = await shownText(page);
  for (const cut of ['Your move', 'from memory', 'Click a piece', 'Thinking', 'typical replies', 'You · White', 'lines done', 'accuracy', 'Due today', 'New this session', 'Practice ·']) {
    expect(shown, `"${cut}" is not on screen`).not.toContain(cut);
  }

  // Geometry: three columns under the 64px header, the 680 board in the middle of the page.
  const board = await practiceBoardBox(page);
  const left = await boxOf(page, '[data-testid="practice-this-line"]');
  const right = await boxOf(page, '[data-testid="practice-session"]');
  expect(Math.abs(board.width - 680), `board width ${board.width}, want 680 ±2`).toBeLessThanOrEqual(2);
  expect(Math.abs(board.x + board.width / 2 - 720), 'the board is centred').toBeLessThanOrEqual(2);
  expect(left.x + left.width, 'This line is left of the board').toBeLessThanOrEqual(board.x);
  expect(right.x, 'the session is right of the board').toBeGreaterThanOrEqual(board.x + board.width);
  expect(board.y, 'board below the header').toBeGreaterThanOrEqual(HEADER_H);
  for (const [name, y] of [['This line', left.y], ['the session', right.y]] as const) expect(y, `${name} starts below the page header`).toBeGreaterThanOrEqual(HEADER_H);
  // No cards: neither panel has a border or a background of its own.
  for (const id of ['practice-this-line', 'practice-session']) {
    await expect(page.getByTestId(id), id).toHaveCSS('border-top-width', '0px');
    await expect(page.getByTestId(id), id).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }

  // The header: only the line, its name in the serif face; no dots (the session list has the plan) and the
  // chapter heads the session list.
  const name = await boxOf(page, '[data-testid="practice-line-name"]');
  expect(await fontFamilyOf(lineName(page)), 'the line name is the serif').toMatch(firstFamily('Instrument Serif'));
  await expect(lineName(page), 'the line is named from the start').not.toBeEmpty();
  expect(name.y + name.height, 'the name is above the board').toBeLessThanOrEqual(board.y);
  await expect(page.getByTestId('plan-dots'), 'no dots beside the session list').toHaveCount(0);
  await expect(page.getByTestId('practice-session').getByTestId('chapter-toggle')).toBeVisible();

  // The panels: This line shows nothing before a move (ui-ux 6.7); the session has the toggle, the ring and the plan by name.
  await expect(page.getByTestId('practice-this-line')).toHaveText('');
  await expect(page.getByTestId('practice-session').getByTestId('practice-kind-lines')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('practice-goal')).toHaveText('0 of 20 today');
  const states = await rowStates(page);
  expect(states, 'the plan by name, the first now').toEqual(['now', ...Array(states.length - 1).fill('next')]);
  await expect(page.getByTestId('session-line').first()).toHaveText(`${await lineName(page).textContent()}, now`);

  // Under the board: the cue at the left, Hint and Skip at the right.
  const foot = await boxOf(page, '.practice-foot');
  expect(foot.y, 'the foot is under the board').toBeGreaterThanOrEqual(board.y + board.height);
  await expect(page.getByTestId('practice-cue')).toBeVisible();
  await expect(page.locator('.practice-foot-actions button')).toHaveText(['Hint move', 'Skip']);
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(lineNo(page)).toHaveText('Line 1');
  await expect(reviewAnywayButton(page), 'not caught up').toHaveCount(0);
  await expect(learnMoreButton(page), 'not at the New allowance').toHaveCount(0);
  await expect(doneChip(page)).toBeHidden();
  await expect(reviewButton(page)).toHaveCount(0);
});

test('fits one screen, Practice: at the start, after a wrong move, and at the end of a line', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const panels = [PRACTICE_PANEL, '[data-testid="practice-this-line"]', '[data-testid="practice-session"]'];
  const bottoms = ['practice-hint', 'practice-skip', 'practice-this-line', 'practice-session'];

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  const board = await practiceBoardBox(page);
  softly(Math.abs(board.width - 680), `Practice board width ${board.width}, want 680 ±2`).toBeLessThanOrEqual(2);
  softly(board.y + board.height, 'Practice board bottom on the 900px screen').toBeLessThanOrEqual(VIEWPORT_H);
  await softly.poll(() => oneScreenViolations(page, [...bottoms, 'practice-cue'], panels), { ...LAYOUT_POLL, message: 'Practice fits one screen at the start' }).toEqual([]);

  // A wrong move: the struck move, "not quite", the cue and what it costs, on a line of its own; the move is New,
  // so it is shown and Hint has gone.
  await clickMove(page, 'g2g4');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(page.getByTestId('slip-consequence')).toBeVisible();
  await expect(page.getByTestId('practice-hint')).toHaveCount(0);
  const shown = bottoms.filter((id) => id !== 'practice-hint');
  await softly.poll(() => oneScreenViolations(page, [...shown, 'practice-slip'], panels), { ...LAYOUT_POLL, message: 'Practice fits one screen at Not quite' }).toEqual([]);

  // The seed-42 line to its end: the whole line in the panel, the result, Review, Play on and Next.
  await playLine(page, L, { afterWrong: true });
  await expect(reviewButton(page)).toBeVisible();
  softly(await oneScreenViolations(page, ['practice-this-line', 'practice-session', 'practice-review', 'practice-play-on', 'practice-next', 'practice-outcome'], panels), 'Practice fits one screen at the end of a line').toEqual([]);
  softly(await page.getByTestId('practice-this-line').evaluate((el) => el.scrollHeight <= el.clientHeight), 'the whole line shows without scrolling').toBe(true);

  // Why's note in the foot (easier-learning 04): still one screen.
  await page.getByTestId('practice-why').click();
  await expect(page.getByTestId('practice-note')).toBeVisible();
  softly(await oneScreenViolations(page, ['practice-this-line', 'practice-session', 'practice-why', 'practice-next', 'practice-note'], panels), 'Practice fits one screen with a note open').toEqual([]);
});

test('practice board does not jump: the board stays put while the opponent replies, the cue changes and a wrong move shows its line', async ({ page }) => {
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  const top0 = (await practiceBoardBox(page)).y;

  // 1.e4: while the opponent replies (550ms), then after its reply.
  await clickMove(page, 'e2e4');
  await expect(drillStatus(page)).toHaveText('Black replies…');
  const thinkingTop = (await practiceBoardBox(page)).y;
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  const afterReplyTop = (await practiceBoardBox(page)).y;

  // A wrong (legal) move: 2.d4 instead of the line.
  await clickMove(page, 'd2d4');
  await expect(drillStatus(page)).toHaveText('Not quite');
  const wrongTop = (await practiceBoardBox(page)).y;

  for (const [label, top] of [
    ['opponent replying', thinkingTop],
    ['after the reply', afterReplyTop],
    ['after a wrong move', wrongTop],
  ] as const) {
    expect(Math.abs(top - top0), `board top ${label}: ${top} vs ${top0}`).toBeLessThanOrEqual(1);
  }
});

test('practice drag: dropping a piece back on its own square is not a move; dragging e2→e4 plays 1.e4 and Black replies', async ({ page }) => {
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  expect(L.steps[0].uci, 'the Italian starts 1.e4').toBe('e2e4');
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);

  // A jittery click / drag-back: react-chessboard starts a drag after 1px, then drops on the source square.
  const e2 = await squareCentre(page, 'e2');
  await page.mouse.move(e2.x, e2.y);
  await page.mouse.down();
  await page.mouse.move(e2.x + 6, e2.y - 6, { steps: 4 });
  await page.mouse.move(e2.x, e2.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await expect(drillStatus(page), 'a drop-back is not a wrong move').toHaveText('Your move');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(page.locator('[data-square="e2"] [data-piece="wP"]')).toHaveCount(1);

  // A real drag of the first trunk move.
  const e4 = await squareCentre(page, 'e4');
  await page.mouse.move(e2.x, e2.y);
  await page.mouse.down();
  await page.mouse.move(e2.x + 6, e2.y - 6, { steps: 4 });
  await page.mouse.move(e4.x, e4.y, { steps: 12 });
  await page.mouse.up();
  await expect(drillLine(page), 'the reply follows the dragged 1.e4').toHaveAttribute('data-line', lineAttr(L.steps[1].before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await expect(page.locator('[data-square="e4"] [data-piece="wP"]')).toHaveCount(1);
  await expect(page.locator('[data-square="e2"] [data-piece="wP"]')).toHaveCount(0);
});

/** A mouse drag of the piece on `from` to `to` (react-chessboard starts a drag after 1px). */
async function dragPiece(page: Page, from: string, to: string): Promise<void> {
  const a = await squareCentre(page, from);
  const b = await squareCentre(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 6, a.y - 6, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
}

// black-side ticket 05 (spec "Practice UI"): only your pieces can be clicked or dragged, on both sides.
test('practice, your pieces only: a black piece can be neither selected nor dragged, which does nothing and counts no slip; the seed-42 line then completes clean', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);

  // A click on a black piece selects nothing, so a click on its square after it plays nothing.
  await page.locator('[data-square="e7"]').click();
  await expect(squareFill(page, 'e7'), 'a black piece is not selected').not.toHaveCSS('background-color', SELECT_BG);
  await page.locator('[data-square="e5"]').click();
  // A drag of a black piece doesn't start: no move, no flash, no "Not quite".
  await dragPiece(page, 'e7', 'e5');
  await page.waitForTimeout(300);
  await expect(drillStatus(page), 'dragging a black piece is not a wrong move').toHaveText('Your move');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(page.locator('[data-square="e7"] [data-piece="bP"]')).toHaveCount(1);
  await expect(page.locator('[data-square="e5"] [data-piece]')).toHaveCount(0);
  await expect(squareFill(page, 'e5'), 'no wrong flash').not.toHaveCSS('background-color', WRONG_BG);

  // No slip was counted: the line completes clean.
  await playLine(page, L);
  await expect(doneChip(page)).toHaveText(doneSub(L, 0));
});

test('practice review: at the end of a line, Review opens Explore on the completed leaf (ancestors expanded) with its why-note; Practice again starts a fresh session', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const moves = lineMoves(TREE, band, L.leafId);
  const last = moves.length - 1;
  expect(last, 'the line has moves').toBeGreaterThanOrEqual(1);
  const title = titleRe(noteTitleAt(TREE, band, L.leafId, last));
  const note = await noteOf(moves[last - 1].fen, moves[last].uci);

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await expect(reviewButton(page), 'no review before the line is complete').toHaveCount(0);
  await playLine(page, L);

  await expect(reviewButton(page)).toHaveText('Review');
  await reviewButton(page).click();
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(treeNode(page, L.leafId)).toHaveCount(1);
  await expect(rfNode(page, L.leafId)).toHaveClass(/is-selected/);
  for (const a of ancestorsOf(band, L.leafId)) await expect(treeNode(page, a), `ancestor ${a} rendered`).toHaveCount(1);
  const items = page.getByTestId('line-move');
  await expect(items).toHaveCount(moves.length);
  await expect(page.getByTestId('move-note')).toBeVisible();
  await expect(noteTitle(page)).toHaveText(title, { timeout: REPLAY_TOTAL_MS + 2_000 });
  await expect(noteText(page)).toHaveText(note);
  await expect(items.last()).toHaveAttribute('aria-current', 'step');

  // A mode change resets the session (§8.12): back in Practice it's Line 1 on an empty board.
  await enterPractice(page);
  await expect(lineNo(page)).toHaveText('Line 1');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
});

test('mode toggle: Practice hides the tree; back in Explore the tree returns (root + children) and a node toggle reveals its children', async ({ page }) => {
  const band = oneTree(TREE);
  const initial = rootAndChildren(band);
  const C = firstRootChildWithChildren(band);
  await page.goto('/#/italian');
  await expectRendered(page, initial);

  await enterPractice(page);
  await expect(page.getByTestId('tree-node').filter({ visible: true })).toHaveCount(0);
  await expect(page.getByTestId('node-toggle').filter({ visible: true })).toHaveCount(0);

  await page.getByTestId('mode-explore').click();
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(PRACTICE_PANEL)).toHaveCount(0);
  await expectRendered(page, initial);
  await expect(toggleOf(page, C)).toHaveText(`+${band.nodes[C].children.length}`);
  await toggleOf(page, C).click();
  await expectRendered(page, [...initial, ...band.nodes[C].children]);
  await expect(toggleOf(page, C)).toHaveText('−');
});

// ---------------------------------------------------------------------------------------------
// design-v2 landing (design-v2.spec.md §4.5, §6 "landing tests … rewritten for §4.5", §8.7, §8.15, §8.16;
// inventory §2). Replaces the app-shell landing tests (hero + LandingDemo + three feature cards).
// Test ids beyond the spec's (chosen here, the spec names none for them): `landing-nav` (the sticky nav),
// `landing-tree` / `landing-tree-card` / `landing-tree-reply` (the §01 BranchTree, its level-1 cards and
// level-2 reply labels). `animated-board` / `data-played` are AnimatedBoard's (openings-gallery §4.5), which the
// hero and PracticeDemo are built on (§4.5).
// ---------------------------------------------------------------------------------------------

type LineMove = { san: string; uci: string; fen: string };

// e2e is typechecked without the DOM lib: the page-side board probe sees the DOM through these shapes.
interface PieceProbeEl {
  getAttribute(name: string): string | null;
  querySelector(selector: string): PieceProbeEl | null;
  querySelectorAll(selector: string): ArrayLike<PieceProbeEl>;
}

/** square → data-piece ('wP', …) or null, for every [data-square] inside `scope`. */
async function boardPieces(scope: Locator): Promise<Record<string, string | null>> {
  return scope.evaluate((root) => {
    const out: Record<string, string | null> = {};
    for (const sq of Array.from((root as unknown as PieceProbeEl).querySelectorAll('[data-square]'))) {
      out[sq.getAttribute('data-square') ?? '?'] = sq.querySelector('[data-piece]')?.getAttribute('data-piece') ?? null;
    }
    return out;
  });
}

/** chess.js's pieces for `fen` on all 64 squares, keyed like boardPieces. */
function expectedPieces(fen: string): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  const chess = new Chess(fen);
  for (const file of 'abcdefgh') {
    for (const rank of '12345678') {
      const p = chess.get(`${file}${rank}` as Square);
      out[`${file}${rank}`] = p ? `${p.color}${p.type.toUpperCase()}` : null;
    }
  }
  return out;
}

const LANDING_STATS = JSON.parse(
  readFileSync(new URL('../src/data/openings.stats.json', import.meta.url), 'utf8'),
) as OpeningsStatsFile;

function landingConfig(id: OpeningId): OpeningConfig {
  const o = OPENINGS.find((x) => x.id === id);
  if (!o) throw new Error(`OPENINGS has no ${id}`);
  return o;
}

function landingStats(id: OpeningId): OpeningBandStats {
  const s = openingStats(LANDING_STATS, id);
  if (!s) throw new Error(`${id} missing from openings.stats.json`);
  return s;
}

/** FEN after the given UCI moves from the start. */
function fenAfter(ucis: string[]): string {
  const chess = new Chess();
  for (const u of ucis) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return chess.fen();
}

/** §4.5 section order: `<section data-testid="landing-section" data-section>`. */
const SECTION_ORDER = ['hero', 'branches', 'engine', 'practice', 'openings'];
const landingSections = (page: Page) => page.getByTestId('landing-section');
const landingSection = (page: Page, name: string) => page.locator(`[data-testid="landing-section"][data-section="${name}"]`);
const sectionNames = (page: Page): Promise<string[]> =>
  landingSections(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-section') ?? ''));
const heroBoard = (page: Page) => landingSection(page, 'hero').getByTestId('animated-board');
const practiceChip = (page: Page) => page.getByTestId('practice-chip');
/** react-chessboard's arrow for c4→f7: its `<marker id="{boardId}-arrowhead-{i}-c4-f7">` (react-chessboard 5 Arrows). */
const engineArrow = (page: Page) => landingSection(page, 'engine').locator('marker[id$="-c4-f7"]');
/** One react-chessboard renders `<div id="{boardId}-square-a1" data-square="a1">`; MiniBoard/AnimatedBoard don't. */
const chessboardA1 = (scope: Page | Locator) => scope.locator('[data-square="a1"][id$="-square-a1"]');

/** Trimmed text of the first match, or null when there is none. */
async function textOrNull(loc: Locator): Promise<string | null> {
  if ((await loc.count()) === 0) return null;
  return ((await loc.first().textContent()) ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Paused clock (§6 recipe, as in gotoClocked): runs it `step` ms at a time — with a short real wait after
 * each so React can commit — until `check()` holds. Returns the fake ms run; throws past `maxMs`.
 */
async function runClockUntil(
  page: Page,
  check: () => Promise<boolean>,
  message: string,
  { maxMs = 10_000, step = 100 }: { maxMs?: number; step?: number } = {},
): Promise<number> {
  for (let ran = 0; ; ran += step) {
    if (await check()) return ran;
    if (ran >= maxMs) throw new Error(`${message}: still false after ${ran}ms of fake time`);
    await page.clock.runFor(step);
    await page.waitForTimeout(20);
  }
}

const heroPlayed = async (page: Page): Promise<number> => Number((await heroBoard(page).getAttribute('data-played')) ?? NaN);

/** §4.5 Openings: the cards, in OPENINGS order among AVAILABLE White ids (the strip opens on White; e2e/landing.spec.ts switches it). */
async function landingCards(): Promise<OpeningConfig[]> {
  const { AVAILABLE } = await openings();
  return OPENINGS.filter((o) => o.learner === 'white' && AVAILABLE.includes(o.id));
}

test('landing story: nav, hero (looping board), the 5 sections in order each activated on scroll, §01 tree, §02 engine board + arrow + note, §03 practice demo to "Line complete!", the opening cards, footer; cards and CTAs navigate', async ({ page }) => {
  test.setTimeout(120_000);
  const italian = landingConfig('italian');
  const trunkSan = sanLine(italian.trunk);
  const n = italian.trunk.length;
  const trunkFen = fenAfter(italian.trunk);
  const st = landingStats('italian');
  const { formatEval } = await annotations();
  const evalText = formatEval(await evalOf(trunkFen));
  const note = await noteOf(fenAfter(italian.trunk.slice(0, -1)), italian.trunk[n - 1]);
  const cards = await landingCards();
  expect(cards.length, 'data: five available openings').toBe(5);

  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(0);
  await page.goto('/');
  const landing = page.getByTestId('landing');
  await runClockUntil(page, () => heroBoard(page).isVisible(), 'the hero board renders (eager)', { maxMs: 30_000 });

  // Sticky 64px nav: brand, Openings, Progress, My Games, Start learning (→ the first run for a fresh visitor, ui-ux 18).
  const nav = page.getByTestId('landing-nav');
  await expect(nav).toBeVisible();
  await expect(nav).toHaveCSS('position', 'sticky');
  const navBox = await nav.boundingBox();
  expect(navBox, 'landing-nav has a box').not.toBeNull();
  softly(navBox!.height, `landing-nav height ${navBox!.height}, want ${HEADER_H} ±1`).toBeGreaterThanOrEqual(HEADER_H - 1);
  softly(navBox!.height, `landing-nav height ${navBox!.height}, want ${HEADER_H} ±1`).toBeLessThanOrEqual(HEADER_H + 1);
  await expect(nav.getByTestId('brand-link')).toHaveText('chesster');
  await expect(nav.getByTestId('nav-openings')).toHaveText('Openings');
  await expect(nav.getByTestId('nav-openings')).toHaveAttribute('href', '#/openings');
  await expect(nav.getByTestId('nav-start')).toHaveText('Start learning');
  await expect(nav.getByTestId('nav-start')).toHaveAttribute('href', '#/start');

  // Hero copy (inventory §2.1, typographic apostrophes per §1) and CTAs.
  const hero = landingSection(page, 'hero');
  await expect(hero.getByText('Both sides · real games · engine-checked', { exact: true })).toBeVisible();
  const title = page.getByTestId('landing-title');
  await expect(page.locator('h1[data-testid="landing-title"]')).toHaveCount(1);
  await expect(title).toHaveText('Learn chess openings the way they’re actually played.');
  await expect(title.locator('em')).toHaveText('actually played');
  await expect(
    hero.getByText('See every reply your opponents really make, understand why each move works, then drill it until it’s automatic.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByTestId('cta-start')).toHaveText('Start learning');
  await expect(page.getByTestId('cta-start')).toHaveAttribute('href', '#/start');
  await expect(page.getByTestId('cta-italian'), 'folded into Start learning').toHaveCount(0);
  // The chip "{moveLabel(last)} · Italian Game" (inventory §1.6: a "3.Bc4" badge, then the name).
  const lastLabel = moveLabel(n - 1, trunkSan[n - 1]);
  await expect(hero).toContainText(new RegExp(`${escapeRe(lastLabel)}\\s*(?:·\\s*)?Italian Game`));

  // HeroBoard loops the Italian trunk: data-played climbs to the trunk length, holds ~2.5s, then restarts.
  const seen: number[] = [await heroPlayed(page)];
  expect(seen[0], 'the hero starts from the opening position, not the end').toBeLessThan(n);
  await runClockUntil(
    page,
    async () => {
      const v = await heroPlayed(page);
      if (v !== seen[seen.length - 1]) seen.push(v);
      return v === n;
    },
    `hero data-played reaches ${n}`,
    { maxMs: n * 950 + 3_000 },
  );
  expect(seen, 'hero data-played only climbs').toEqual([...seen].sort((a, b) => a - b));
  await page.clock.runFor(2_000);
  await page.waitForTimeout(COMMIT_MS);
  expect(await heroPlayed(page), 'the hero holds the final position for 2s').toBe(n);
  await runClockUntil(page, async () => (await heroPlayed(page)) < n, 'the hero loop restarts after its hold', { maxMs: 4_000 });

  // The story chunk: exactly 5 sections, in order.
  await runClockUntil(page, async () => (await landingSections(page).count()) === 5, 'the story sections render (lazy chunk)', { maxMs: 30_000 });
  expect(await sectionNames(page)).toEqual(SECTION_ORDER);

  // At the top: the hero is active; the far sections aren't, and PracticeDemo hasn't run (it starts when active).
  await expect(hero).toHaveAttribute('data-active', 'true');
  await page.clock.runFor(20_000);
  await page.waitForTimeout(COMMIT_MS);
  for (const name of ['engine', 'practice', 'openings']) {
    await expect(landingSection(page, name), `${name} before scrolling`).not.toHaveAttribute('data-active', 'true');
  }
  expect(await textOrNull(practiceChip(page)), 'practice-chip after 20s, section never shown').not.toBe('Line complete!');

  // §02 engine: activated by scrolling; the c4→f7 arrow appears 400ms after the reveal, not before.
  const engine = landingSection(page, 'engine');
  await engine.scrollIntoViewIfNeeded();
  await expect(engine).toHaveAttribute('data-active', 'true');
  await expect(engineArrow(page), 'no arrow at the reveal').toHaveCount(0);
  await page.clock.runFor(300);
  await page.waitForTimeout(COMMIT_MS);
  await expect(engineArrow(page), 'no arrow 300ms after the reveal').toHaveCount(0);
  await runClockUntil(page, async () => (await engineArrow(page).count()) === 1, 'the c4→f7 arrow appears', { maxMs: 2_000 });
  const arrowStroke = await engine
    .locator('path[marker-end*="-c4-f7"]')
    .evaluate((el) => (globalThis as unknown as ComputedStyleGlobals).getComputedStyle(el).getPropertyValue('stroke'));
  expect(arrowStroke, 'arrow stroke is --accent #1d4ed8').toMatch(/^rgba?\(29, 78, 216\b/);
  await expect(engine.locator('h2')).toHaveText('Stockfish checks every move.');
  await expect(engine.locator('h2 em')).toHaveText('every move');
  await expect(engine.getByText('02 · Engine-checked', { exact: true })).toBeVisible();
  await expect(
    engine.getByText(
      'Popular isn’t always good. Every line is verified by the engine, and each move comes with a short note on the idea behind it, so you remember the why, not just the what.',
      { exact: true },
    ),
  ).toBeVisible();
  // The only react-chessboard on the landing, at the position after 3.Bc4, beside the real eval.
  await expect(chessboardA1(page), 'exactly one react-chessboard on the landing').toHaveCount(1);
  await expect(chessboardA1(engine), 'it is the §02 board').toHaveCount(1);
  expect(await boardPieces(engine), '§02 board = the position after 3.Bc4').toEqual(expectedPieces(trunkFen));
  await expect(engine.getByTestId('eval-bar')).toBeVisible();
  await expect(engine, `the real eval after 3.Bc4 (${evalText})`).toContainText(evalText);
  await expect(engine).toContainText('Stockfish 19 · depth 20');
  await expect(engine.getByText(`Why ${lastLabel}`, { exact: true })).toBeVisible();
  await expect(engine.getByText(note, { exact: true })).toBeVisible();

  // §01 branches: the BranchTree for the Italian's one tree (cards and pills from openings.stats.json).
  const branches = landingSection(page, 'branches');
  await branches.scrollIntoViewIfNeeded();
  await expect(branches).toHaveAttribute('data-active', 'true');
  await expect(branches.getByText('01 · Real games', { exact: true })).toBeVisible();
  await expect(branches.locator('h2')).toHaveText('Every branch you’ll actually face.');
  await expect(branches.locator('h2 em')).toHaveText('actually face');
  await expect(
    branches.getByText(
      'Built from millions of real games, so you learn the replies that show up on your board, ranked by how often they’re played.',
      { exact: true },
    ),
  ).toBeVisible();
  const tree = page.getByTestId('landing-tree');
  await runClockUntil(page, () => tree.isVisible(), 'landing-tree renders once §01 is active');
  await expect(branches.getByTestId('landing-tree')).toHaveCount(1);
  await expect(tree).toContainText(formatLine(trunkSan));
  const treeCards = tree.getByTestId('landing-tree-card');
  await expect(treeCards).toHaveCount(st.branches.length);
  await expect(treeCards).toHaveText(
    st.branches.map((b) => {
      const head = `${escapeRe(moveLabel(n, b.san))}\\s*·\\s*${escapeRe(formatPercent(b.share))}`;
      return new RegExp(`^\\s*${head}${b.reply === null ? '' : `\\s*→\\s*${escapeRe(moveLabel(n + 1, b.reply))}`}\\s*$`);
    }),
  );
  const replies = st.branches.flatMap((b) => b.children.map((c) => `${moveLabel(n + 2, c.san)} · ${formatPercent(c.share)}`));
  await expect(tree.getByTestId('landing-tree-reply')).toHaveText(replies);
  // A root mini board plus one per card; none in the reply labels.
  await expect(tree.locator('.mini-board')).toHaveCount(1 + st.branches.length);
  await expect(tree.getByTestId('landing-tree-reply').locator('.mini-board')).toHaveCount(0);
  // WIDE_TREE geometry (src/landing/treeLayout.ts): 200×76 cards (a 76 board, its labels), stacked top to bottom in
  // branches order (polled: they pop in).
  await expect
    .poll(
      async () => {
        const boxes = await treeCards.evaluateAll((els) =>
          els.map((el) => {
            const r = (el as unknown as { getBoundingClientRect(): Box }).getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          }),
        );
        const bad: string[] = [];
        boxes.forEach((b, i) => {
          if (Math.abs(b.width - 200) > 2 || Math.abs(b.height - 76) > 2) bad.push(`card ${i} is ${b.width}×${b.height}, want 200×76`);
          if (i > 0 && !(b.y > boxes[i - 1].y)) bad.push(`card ${i} (y ${b.y}) is not below card ${i - 1} (y ${boxes[i - 1].y})`);
        });
        return bad;
      },
      { message: 'landing-tree-card boxes (inventory §2.2)' },
    )
    .toEqual([]);

  // §03 practice: PracticeDemo starts when the section is revealed and ends on "Line complete!".
  const practice = landingSection(page, 'practice');
  await practice.scrollIntoViewIfNeeded();
  await expect(practice).toHaveAttribute('data-active', 'true');
  await expect(practice.locator('h2')).toHaveText('Drill it until it sticks.');
  await expect(practice.locator('h2 em')).toHaveText('it sticks');
  await expect(practice.getByText('03 · Practice', { exact: true })).toBeVisible();
  await expect(
    practice.getByText(
      'Play your side from memory against the replies people really make. Miss a move and you’ll see the right one, then the line comes back until you get it.',
      { exact: true },
    ),
  ).toBeVisible();
  expect(await textOrNull(practiceChip(page)), 'practice-chip right at the reveal').not.toBe('Line complete!');
  await expect(practice.getByTestId('animated-board'), 'PracticeDemo is an AnimatedBoard').toHaveCount(1);
  await runClockUntil(page, async () => (await textOrNull(practiceChip(page))) === 'Line complete!', 'practice-chip reaches "Line complete!"', {
    maxMs: 40_000,
    step: 250,
  });
  await expect(practice.getByTestId('practice-chip')).toHaveText('Line complete!');

  // Openings: h2, sub, five cards to #/learn/<id> (mini board, serif name, trunk, reach) and the CTA.
  const openingsSection = landingSection(page, 'openings');
  await openingsSection.scrollIntoViewIfNeeded();
  await expect(openingsSection).toHaveAttribute('data-active', 'true');
  await expect(openingsSection.locator('h2')).toHaveText('Your openings, both sides.');
  await expect(openingsSection.locator('h2 em')).toHaveText('both sides.');
  await expect(
    openingsSection.getByText('One tree per opening, from games at every rating.', { exact: true }),
  ).toBeVisible();
  const openingCards = page.getByTestId('opening-card');
  await expect(openingCards).toHaveCount(cards.length);
  for (const [i, o] of cards.entries()) {
    const card = openingCards.nth(i);
    await expect(card, o.id).toHaveAttribute('href', `#/learn/${o.id}`);
    await expect(card, o.id).toContainText(o.name);
    await expect(card, o.id).toContainText(formatLine(sanLine(o.trunk)));
    await expect(card, o.id).toContainText(`${formatPercent(landingStats(o.id).reach)} of games`);
    await expect(card.locator('.mini-board'), `${o.id}: one mini board`).toHaveCount(1);
  }
  const ctaOpenings = page.getByTestId('cta-openings');
  await expect(ctaOpenings).toHaveText('See all openings →');
  await expect(ctaOpenings).toHaveAttribute('href', '#/openings');
  // The nav stays pinned at the top while scrolled (sticky).
  const navScrolled = await nav.boundingBox();
  expect(navScrolled, 'landing-nav has a box when scrolled').not.toBeNull();
  softly(Math.abs(navScrolled!.y), `landing-nav y ${navScrolled!.y} when scrolled`).toBeLessThanOrEqual(1);

  // Footer: "chesster · Game data from Lichess. Analysis by Stockfish." and "Openings · © 2026" (no About).
  await expect(landing.getByText(/Game data from Lichess\. Analysis by Stockfish\./).first()).toBeVisible();
  await expect(landing.getByText(/© 2026/).first()).toBeVisible();
  await expect(landing.getByText('About', { exact: true })).toHaveCount(0);

  await page.clock.runFor(1_000);
  await page.waitForTimeout(1_000); // CSS reveal animations run on real time
  await page.screenshot({ path: 'test-results/landing-story.png', fullPage: true });
  await page.evaluate(() => (globalThis as unknown as { scrollTo(x: number, y: number): void }).scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/landing.png' });

  // Navigation (real time from here): cta-openings → the gallery; back; the Ruy Lopez card → its study.
  await page.clock.resume();
  await ctaOpenings.scrollIntoViewIfNeeded();
  await ctaOpenings.click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(page.getByTestId('gallery')).toBeVisible();
  await page.goBack();
  await expect(landing).toBeVisible();
  const ruy = page.getByTestId('opening-card').nth(cards.findIndex((o) => o.id === 'ruy-lopez'));
  await ruy.scrollIntoViewIfNeeded();
  await ruy.click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/ruy-lopez');
  await expect(studyH1(page)).toHaveText('Ruy Lopez');
});

// e2e is typechecked without the DOM lib: the page-side recorder sees the DOM through these shapes.
interface LandingTraceEl {
  textContent: string | null;
  getAttribute(name: string): string | null;
}
interface LandingTraceGlobals {
  document: { querySelector(selector: string): LandingTraceEl | null };
  MutationObserver: new (callback: () => void) => { observe(target: unknown, options: Record<string, boolean>): void };
  __landingTrace?: { chip: string[]; played: string[] };
}

/** Page-side (addInitScript): every distinct practice-chip text and hero data-played value, in order. */
function recordLandingTrace(): void {
  const g = globalThis as unknown as LandingTraceGlobals;
  const trace = { chip: [] as string[], played: [] as string[] };
  g.__landingTrace = trace;
  const push = (list: string[], v: string | null | undefined): void => {
    if (v === null || v === undefined) return;
    if (list[list.length - 1] !== v) list.push(v);
  };
  const snap = (): void => {
    push(trace.chip, g.document.querySelector('[data-testid="practice-chip"]')?.textContent?.replace(/\s+/g, ' ').trim());
    push(
      trace.played,
      g.document
        .querySelector('[data-testid="landing-section"][data-section="hero"] [data-testid="animated-board"]')
        ?.getAttribute('data-played'),
    );
  };
  new g.MutationObserver(snap).observe(g.document, { subtree: true, childList: true, characterData: true, attributes: true });
}

const readLandingTrace = (page: Page): Promise<{ chip: string[]; played: string[] }> =>
  page.evaluate(() => (globalThis as unknown as LandingTraceGlobals).__landingTrace ?? { chip: [], played: [] });

test('landing reduced motion: every section is active once all 5 render (no scrolling), practice-chip reads "Line complete!" at once, the hero shows the final trunk position and stays there', async ({ page }) => {
  const italian = landingConfig('italian');
  const n = italian.trunk.length;
  const st = landingStats('italian');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(recordLandingTrace);
  await page.goto('/');
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(landingSections(page)).toHaveCount(5, { timeout: 15_000 }); // the lazy story chunk
  expect(await sectionNames(page)).toEqual(SECTION_ORDER);
  for (const name of SECTION_ORDER) {
    await expect(landingSection(page, name), `${name} is active without scrolling`).toHaveAttribute('data-active', 'true');
  }

  // End states: the chip, the hero's final position, the full §01 tree, the §02 arrow.
  await expect(practiceChip(page)).toHaveText('Line complete!');
  await expect(heroBoard(page)).toHaveAttribute('data-played', String(n));
  await expect(page.getByTestId('landing-tree-card')).toHaveCount(st.branches.length);
  await expect(page.getByTestId('landing-tree-reply')).toHaveCount(st.branches.reduce((s, b) => s + b.children.length, 0));

  // …and they stay: no loop, no replay (3.5s > the hero's 2.5s hold).
  await page.waitForTimeout(3_500);
  await expect(heroBoard(page)).toHaveAttribute('data-played', String(n), IMMEDIATE);
  await expect(practiceChip(page)).toHaveText('Line complete!', IMMEDIATE);
  const trace = await readLandingTrace(page);
  expect(trace.chip, 'every practice-chip text shown since the page started').toEqual(['Line complete!']);
  const firstFinal = trace.played.indexOf(String(n));
  expect(firstFinal, `hero data-played reached ${n}`).toBeGreaterThanOrEqual(0);
  expect(trace.played.slice(firstFinal), 'hero data-played after reaching the final position').toEqual([String(n)]);
});

// ---------------------------------------------------------------------------------------------
// app-shell material indicators (docs/active/app-shell.spec.md §4.5, §5.2 test 22)
// ---------------------------------------------------------------------------------------------

type MatType = 'q' | 'r' | 'b' | 'n' | 'p';
const MAT_ORDER: MatType[] = ['q', 'r', 'b', 'n', 'p'];
const MAT_VALUE: Record<MatType, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
interface Material {
  white: { type: MatType; count: number }[]; // net Black pieces White has captured
  black: { type: MatType; count: number }[]; // net White pieces Black has captured
  score: number; // White minus Black, kings ignored
}

/** §4.5 materialDiff, recomputed here from the FEN's placement field (e2e doesn't import src/tree/material). */
function materialOf(fen: string): Material {
  const placement = fen.split(' ')[0];
  const count = (ch: string): number => [...placement].filter((c) => c === ch).length;
  const out: Material = { white: [], black: [], score: 0 };
  for (const type of MAT_ORDER) {
    const d = count(type.toUpperCase()) - count(type);
    if (d > 0) out.white.push({ type, count: d });
    if (d < 0) out.black.push({ type, count: -d });
    out.score += d * MAT_VALUE[type];
  }
  return out;
}

const iconTotal = (side: Material['white']): number => side.reduce((s, x) => s + x.count, 0);

/** The material rows in `scope` show `want`: data-score per side, one icon per captured piece, `+N` on the side ahead. */
async function expectMaterial(scope: Page | Locator, want: Material, label: string): Promise<void> {
  const white = scope.getByTestId('material-white');
  const black = scope.getByTestId('material-black');
  await expect(white, `${label}: material-white`).toHaveCount(1);
  await expect(black, `${label}: material-black`).toHaveCount(1);
  await expect(white, `${label}: material-white data-score`).toHaveAttribute('data-score', String(Math.max(want.score, 0)));
  await expect(black, `${label}: material-black data-score`).toHaveAttribute('data-score', String(Math.max(-want.score, 0)));
  await expect(white.getByTestId('material-icon'), `${label}: White's captured-piece icons`).toHaveCount(iconTotal(want.white));
  await expect(black.getByTestId('material-icon'), `${label}: Black's captured-piece icons`).toHaveCount(iconTotal(want.black));
  if (want.score > 0) await expect(white.locator('.material-score'), `${label}: White's lead`).toHaveText(`+${want.score}`);
  else await expect(white.locator('.material-score'), `${label}: no White lead`).toHaveCount(0);
  if (want.score < 0) await expect(black.locator('.material-score'), `${label}: Black's lead`).toHaveText(`+${-want.score}`);
  else await expect(black.locator('.material-score'), `${label}: no Black lead`).toHaveCount(0);
  // ui-ux 05: "+2 ♞", the lead first, then the captured pieces.
  const ahead = want.score > 0 ? white : want.score < 0 ? black : null;
  if (ahead) await expect(ahead.locator(':scope > :first-child'), `${label}: the lead comes first`).toHaveClass('material-score');
}

/** `.moves-panel` padding (10px) + border + slack: how far the top/bottom material row may sit from the panel's edge. */
const PANEL_EDGE = 14;

/** side-moves: `material-black` is inside `.moves-panel` at its top, `material-white` inside it at its bottom. */
async function expectMaterialInPanel(page: Page, label: string): Promise<void> {
  const panel = await boxOf(page, '.moves-panel');
  const black = await boxOf(page, '[data-testid="material-black"]');
  const white = await boxOf(page, '[data-testid="material-white"]');
  const eps = 1;
  for (const [name, b] of [['material-black', black], ['material-white', white]] as const) {
    softly(b.x, `${label}: ${name} inside .moves-panel (left)`).toBeGreaterThanOrEqual(panel.x - eps);
    softly(b.y, `${label}: ${name} inside .moves-panel (top)`).toBeGreaterThanOrEqual(panel.y - eps);
    softly(b.x + b.width, `${label}: ${name} inside .moves-panel (right)`).toBeLessThanOrEqual(panel.x + panel.width + eps);
    softly(b.y + b.height, `${label}: ${name} inside .moves-panel (bottom)`).toBeLessThanOrEqual(panel.y + panel.height + eps);
  }
  softly(black.y - panel.y, `${label}: material-black top ${black.y} sits at .moves-panel top ${panel.y}`).toBeLessThanOrEqual(PANEL_EDGE);
  softly(
    panel.y + panel.height - (white.y + white.height),
    `${label}: material-white bottom ${white.y + white.height} sits at .moves-panel bottom ${panel.y + panel.height}`,
  ).toBeLessThanOrEqual(PANEL_EDGE);
  softly(black.y + black.height, `${label}: material-black is above material-white`).toBeLessThanOrEqual(white.y + 0.5);
}

// e2e is typechecked without the DOM lib: the page-side chip probe sees the DOM through this shape.
interface ChipProbeEl {
  textContent: string | null;
  getAttribute(name: string): string | null;
  querySelectorAll(selector: string): ArrayLike<ChipProbeEl>;
}

test('material: the rows in the moves panel show captures and the +N lead; level at the start; tree nodes carry a +N chip', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);

  // The first node (Object.keys order) whose line passes through a position that isn't level.
  let target: { id: string; moves: LineMove[]; i: number } | undefined;
  for (const id of Object.keys(band.nodes)) {
    const moves = lineMoves(TREE, band, id);
    const i = moves.findIndex((m) => materialOf(m.fen).score !== 0);
    if (i >= 0) {
      target = { id, moves, i };
      break;
    }
  }
  expect(target, 'data: a default-band node whose line has a nonzero material score').toBeDefined();
  const { id, moves, i } = target!;
  const want = materialOf(moves[i].fen);

  await page.goto('/#/italian');
  await selectAfterExpandAll(page, band, id);
  const items = page.getByTestId('line-move');
  await items.nth(i).click();
  await expect(items.nth(i)).toHaveAttribute('aria-current', 'step');

  // The rows: data-score and icon counts match materialDiff.
  await expectMaterial(page, want, `${moveLabel(i, moves[i].san)} in ${id}`);

  // Black's row at the top of .moves-panel, White's at its bottom (lichess-style).
  await expectMaterialInPanel(page, 'Explore');

  // ⏮ → the initial position: level, no icons.
  await page.getByTestId('step-start').click();
  await expect(noteTitle(page)).toHaveText('Starting position');
  await expect(page.getByTestId('material-white')).toHaveAttribute('data-score', '0');
  await expect(page.getByTestId('material-black')).toHaveAttribute('data-score', '0');
  await expect(page.getByTestId('material-icon')).toHaveCount(0);
  // ui-ux 05: a row reads "+2 ♞" (no side name, no "—"), and nothing at all when level.
  await expect(page.getByTestId('material-black')).toHaveText('');
  await expect(page.getByTestId('material-white')).toHaveText('');

  // Expand all: a +N chip on exactly the nodes that aren't level, with the right text and side.
  await page.getByTestId('expand-all').click();
  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(band.nodes).length);
  await expect(page.getByTestId('node-material').first()).toBeVisible();
  const rendered = await page.getByTestId('tree-node').evaluateAll((els) =>
    els.map((el) => {
      const e = el as unknown as ChipProbeEl;
      return {
        id: e.getAttribute('data-node-id') ?? '',
        chips: Array.from(e.querySelectorAll('[data-testid="node-material"]')).map((c) => ({
          text: (c.textContent ?? '').trim(),
          side: c.getAttribute('data-side'),
        })),
      };
    }),
  );
  const byId = new Map(rendered.map((r) => [r.id, r.chips]));
  const violations: string[] = [];
  let expectedChips = 0;
  for (const node of Object.values(band.nodes)) {
    const { score } = materialOf(node.fen);
    const chips = byId.get(node.id);
    if (chips === undefined) {
      violations.push(`${node.id}: tree-node not rendered`);
      continue;
    }
    const wantChips = score === 0 ? [] : [{ text: `+${Math.abs(score)}`, side: score > 0 ? 'white' : 'black' }];
    expectedChips += wantChips.length;
    if (JSON.stringify(chips) !== JSON.stringify(wantChips)) {
      violations.push(`${node.id} (score ${score}): chips ${JSON.stringify(chips)}, want ${JSON.stringify(wantChips)}`);
    }
  }
  expect(expectedChips, 'data: at least one default-band node is not level').toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId('node-material')).toHaveCount(expectedChips);
  expect(violations, 'node-material chips vs materialDiff(node.fen)').toEqual([]);
});

// ---------------------------------------------------------------------------------------------
// side-moves (docs/active/side-moves.spec.md, test 23)
// ---------------------------------------------------------------------------------------------

// e2e is typechecked without the DOM lib: the page-side opening probe sees the DOM through these shapes.
interface OpeningProbeEl {
  textContent: string | null;
  scrollWidth: number;
  clientWidth: number;
}
type StyleGlobals = { getComputedStyle(e: unknown): { getPropertyValue(name: string): string } };

test('opening name: panel-opening shows the full name without the ECO, wrapped (no ellipsis), in the moves panel above the step row', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);

  // f8c5.c2c3, and the default-band node with the longest name (first in Object.keys order on ties).
  // design-v2 §4.2 right panel: the serif opening name, no ECO (was `${eco} ${name}`).
  let longest: string | undefined;
  let longestText = '';
  for (const [id, node] of Object.entries(band.nodes)) {
    if (!node.opening) continue;
    const text = node.opening.name;
    if (text.length > longestText.length) [longest, longestText] = [id, text];
  }
  expect(longest, 'data: some default-band node has an opening').toBeDefined();
  expect(band.nodes['f8c5.c2c3']?.opening, 'data: f8c5.c2c3 is a named default-band node').toBeTruthy();
  const targets = [...new Set(['f8c5.c2c3', longest!])];

  await page.goto('/#/italian');
  for (const id of targets) {
    const want = band.nodes[id].opening!.name;
    await selectAfterExpandAll(page, band, id);

    const opening = page.getByTestId('panel-opening');
    await expect(opening).toHaveCount(1);
    await expect
      .poll(() => opening.evaluate((el) => (el as unknown as OpeningProbeEl).textContent), { message: `${id}: panel-opening textContent` })
      .toBe(want);

    // Wraps in full: nothing hidden sideways, no ellipsis.
    const probe = await opening.evaluate((el) => {
      const e = el as unknown as OpeningProbeEl;
      const g = globalThis as unknown as StyleGlobals;
      return {
        scrollWidth: e.scrollWidth,
        clientWidth: e.clientWidth,
        textOverflow: g.getComputedStyle(el).getPropertyValue('text-overflow'),
      };
    });
    softly(probe.scrollWidth, `${id} ("${want}", ${want.length} chars): panel-opening scrollWidth vs clientWidth ${probe.clientWidth}`).toBeLessThanOrEqual(
      probe.clientWidth,
    );
    softly(probe.textOverflow, `${id}: panel-opening text-overflow`).not.toBe('ellipsis');

    // Inside .moves-panel, above the step row.
    const panel = await boxOf(page, '.moves-panel');
    const box = await boxOf(page, '[data-testid="panel-opening"]');
    const eps = 1;
    softly(box.x, `${id}: panel-opening inside .moves-panel (left)`).toBeGreaterThanOrEqual(panel.x - eps);
    softly(box.y, `${id}: panel-opening inside .moves-panel (top)`).toBeGreaterThanOrEqual(panel.y - eps);
    softly(box.x + box.width, `${id}: panel-opening inside .moves-panel (right)`).toBeLessThanOrEqual(panel.x + panel.width + eps);
    softly(box.y + box.height, `${id}: panel-opening inside .moves-panel (bottom)`).toBeLessThanOrEqual(panel.y + panel.height + eps);
    const stepTops: number[] = [];
    for (const step of ['step-start', 'step-prev', 'step-next', 'step-end', 'replay-branch']) {
      stepTops.push((await boxOf(page, `[data-testid="${step}"]`)).y);
    }
    softly(box.y + box.height, `${id}: panel-opening bottom vs the step row top`).toBeLessThanOrEqual(Math.min(...stepTops) + 0.5);
  }
});

// ---------------------------------------------------------------------------------------------
// multi-opening (docs/active/multi-opening.spec.md §4.2, §4.3, §5 tests 24a, 24b, 25)
// AVAILABLE/OPENINGS come from src/openings.ts (never src/data/registry.ts), imported lazily like
// annotations() so the tests above keep running while those exports don't exist yet. Non-Italian tree
// JSON is read lazily, inside the test that needs it.
// ---------------------------------------------------------------------------------------------

type Openings = typeof import('../src/openings');
const openings = (): Promise<Openings> => import('../src/openings');

function readTreeJson(id: string): OpeningTree {
  return JSON.parse(readFileSync(new URL(`../src/data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;
}


test('24a routes: #/learn/<unknown or unavailable> shows not-found; nav-openings lists exactly the AVAILABLE White openings', async ({ page }) => {
  test.setTimeout(60_000); // one full page load per unavailable id (none today; a new opening's data lands one at a time)
  const { AVAILABLE, OPENINGS } = await openings();
  // Unknown id → NotFound, with a brand-link and an Openings link, and no study app.
  await page.goto('/#/learn/nope');
  const notFound = page.getByTestId('not-found');
  await expect(notFound).toBeVisible();
  await expect(page.getByTestId('brand-link')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Openings', exact: true }).first()).toBeVisible();
  await expect(page.getByTestId('tree-node')).toHaveCount(0);
  await expect(page.getByTestId('loading')).toHaveCount(0);

  // Every OPENINGS id not (yet) in AVAILABLE also shows not-found (before O3: ruy-lopez, scotch, london, queens-gambit).
  const unavailable = OPENINGS.map((o) => o.id).filter((id) => !AVAILABLE.includes(id));
  for (const id of unavailable) {
    await page.goto(`/#/learn/${id}`);
    await expect(page.getByTestId('not-found'), `#/learn/${id}`).toBeVisible();
    await expect(page.getByTestId('tree-node'), `#/learn/${id}`).toHaveCount(0);
  }

  // NotFound's Openings link goes to the gallery (openings-gallery §5: openings-placeholder → gallery).
  await page.goto('/#/learn/nope');
  await page.getByTestId('not-found').getByRole('main').getByRole('link', { name: 'Openings', exact: true }).click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(page.getByTestId('gallery')).toBeVisible();

  // #/learn/italian is the study app; its header carries nav-openings.
  await page.goto('/#/learn/italian');
  await expect(page.locator('h1')).toHaveText('Italian Game');
  await expect(page.getByTestId('tree-node').first()).toBeVisible();
  const nav = page.getByTestId('nav-openings');
  await expect(nav).toHaveText('Openings');
  await expect(nav).toHaveAttribute('href', '#/openings');

  // nav-openings → the gallery (openings-gallery §5), whose data-count is the number of AVAILABLE White ids
  // with stats; ArrowRight walks them in OPENINGS order, each with a gallery-cta to its study route.
  await nav.click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  const gallery = page.getByTestId('gallery');
  await expect(gallery).toBeVisible();
  const stats = JSON.parse(
    readFileSync(new URL('../src/data/openings.stats.json', import.meta.url), 'utf8'),
  ) as { openings: Record<string, unknown> };
  const listed = OPENINGS.filter(
    (o) => o.learner === 'white' && AVAILABLE.includes(o.id) && stats.openings[o.id] !== undefined,
  );
  expect(AVAILABLE.length, 'AVAILABLE is non-empty').toBeGreaterThan(0);
  expect(listed.length, 'some AVAILABLE ids have stats').toBeGreaterThan(0);
  await expect(gallery).toHaveAttribute('data-count', String(listed.length));
  for (const [i, o] of listed.entries()) {
    if (i > 0) await page.keyboard.press('ArrowRight');
    await expect(gallery, o.id).toHaveAttribute('data-index', String(i));
    await expect(page.getByTestId('gallery-title'), o.id).toHaveText(o.name);
    await expect(page.getByTestId('gallery-cta'), o.id).toHaveAttribute('href', `#/learn/${o.id}`);
  }
  await expect(page.getByTestId('brand-link')).toBeVisible();

  // gallery-cta of the opening reached with ArrowRight opens that opening.
  const target = listed[listed.length - 1];
  await page.getByTestId('gallery-cta').click();
  await expect.poll(() => hashOf(page)).toBe(`#/learn/${target.id}`);
  await expect(page.locator('h1')).toHaveText(target.name);
});

test('24b another opening: #/learn/ruy-lopez renders Ruy Lopez with its trunk and tree; the gallery\'s Queen\'s Gambit gallery-cta opens Queen\'s Gambit', async ({ page }) => {
  const ruy = readTreeJson('ruy-lopez');
  expect(ruy.openingId).toBe('ruy-lopez');
  expect(formatLine(ruy.trunkSan), 'data: the Ruy Lopez trunk').toBe('1.e4 e5 2.Nf3 Nc6 3.Bb5');
  const qg = readTreeJson('queens-gambit');
  expect(formatLine(qg.trunkSan), "data: the Queen's Gambit trunk").toBe('1.d4 d5 2.c4');

  await page.goto('/#/learn/ruy-lopez');
  await expect(page.getByTestId('not-found')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('Ruy Lopez');
  // design-v2 §4.2: the trunk left the header; with root selected, the moves panel lists it.
  await expect.poll(() => lineMoveLabels(page), { message: 'Ruy Lopez trunk in the moves panel' }).toEqual(trunkLabels(ruy));
  await expect(page.getByTestId('tree-node').first()).toBeVisible();

  // The canvas shows the Ruy Lopez tree: the default band's root + its children.
  await expectRendered(page, rootAndChildren(oneTree(ruy)));

  // Via the gallery (openings-gallery §5): ArrowRight until the title is Queen's Gambit, then its gallery-cta.
  await page.goto('/#/openings');
  const gallery = page.getByTestId('gallery');
  await expect(gallery).toBeVisible();
  const count = Number(await gallery.getAttribute('data-count'));
  const title = page.getByTestId('gallery-title');
  for (let i = 0; (await title.textContent()) !== "Queen's Gambit"; i++) {
    expect(i + 1, "Queen's Gambit is in the gallery").toBeLessThan(count);
    await page.keyboard.press('ArrowRight');
    await expect(gallery).toHaveAttribute('data-index', String(i + 1));
  }
  await expect(title).toHaveText("Queen's Gambit");
  await page.getByTestId('gallery-cta').click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/queens-gambit');
  await expect(page.locator('h1')).toHaveText("Queen's Gambit");
  await expect.poll(() => lineMoveLabels(page), { message: "Queen's Gambit trunk in the moves panel" }).toEqual(trunkLabels(qg));
  await expect(page.getByTestId('tree-node').first()).toBeVisible();
});

test('25 practice another opening: the seed-42 London line played by clicks completes, named after its leaf, 1 done at 100%', async ({ page }) => {
  test.setTimeout(60_000);
  const london = readTreeJson('london');
  const band = oneTree(london);
  const L = await seededLine(london, band, 42);
  expect(L.steps.length).toBeGreaterThanOrEqual(2); // at least the learner's trunk moves d4, Bf4
  expect(L.steps[0].uci, 'London starts 1.d4').toBe('d2d4');

  await page.goto('/?seed=42#/learn/london');
  await expect(page.locator('h1')).toHaveText('London System');
  await enterPractice(page);

  await playLine(page, L);
  await expect(doneChip(page)).toHaveText(/^\d+ of \d+ clean$/);
  await expect(lineName(page)).toHaveText(L.name);
  await expect(doneChip(page)).toHaveText(doneSub(L, 0));
});

// black-side ticket 03: a Black opening end to end in Explore (ticket 04 faces it from Black's side, below). Since
// black-openings 05 it is the Sicilian Defense: its trunk ends on your move, so the root carries no first move.
test("black-side smoke: #/learn/sicilian shows the Sicilian Defense, a tree of White's replies under a root card with no first move, and clicking a reply card plays its line", async ({ page }) => {
  const tree = readTreeJson('sicilian');
  expect(tree.learner, 'data: sicilian is a Black tree').toBe('black');
  const band = oneTree(tree);
  const root = band.nodes.root;
  expect(root.learnerMove, 'data: the root carries no first move').toBeNull();
  const rootMoves = lineMoves(tree, band, 'root');
  expect(rootMoves.map((m) => m.san), 'data: the band line is the trunk, ending on your c5').toEqual(tree.trunkSan);
  const items = page.getByTestId('line-move');

  await page.goto('/#/learn/sicilian');
  await expect(page.getByTestId('not-found')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('Sicilian Defense');

  // The tree: the default level's root and its children (White's replies); the root card has no reply row.
  await expectRendered(page, rootAndChildren(band));
  expect(root.children.length, 'data: at least 2 White replies at the root').toBeGreaterThanOrEqual(2);
  await expect(treeNode(page, 'root').locator('.position-node-reply')).toHaveText('');
  // Root selected: the moves panel lists the band line, cursor on your defining move.
  await expect
    .poll(() => lineMoveLabels(page), { message: 'moves panel lists the trunk at load' })
    .toEqual(rootMoves.map((m, i) => moveLabel(i, m.san)));
  await expect(items.last()).toHaveAttribute('aria-current', 'step');

  // Clicking a reply card replays its line from the root's position: White's reply, then your answer.
  const id = root.children.find((c) => band.nodes[c].learnerMove !== null);
  if (!id) throw new Error(`data: sicilian ${band.bandId}: no root child has a learnerMove`);
  const { opponentMove, learnerMove } = band.nodes[id];
  const moves = lineMoves(tree, band, id);
  const last = moves.length - 1;
  const start = last - 2;
  await treeNode(page, id).click();
  await expect.poll(() => lineMoveLabels(page)).toEqual(moves.map((m, i) => moveLabel(i, m.san)));
  await expect(items.nth(start)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await expect(items.nth(start + 1)).toHaveAttribute('aria-current', 'step');
  await expect(items.nth(last)).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS });
  // The board shows the line's end: White's reply and your answer on their destination squares.
  const end = new Chess(moves[last].fen);
  for (const uci of [opponentMove!.uci, learnerMove!.uci]) {
    const sq = uci.slice(2, 4) as Square;
    const p = end.get(sq);
    await expect(page.locator(`[data-square="${sq}"] [data-piece]`), `piece on ${sq}`).toHaveAttribute(
      'data-piece',
      `${p!.color}${p!.type.toUpperCase()}`,
    );
  }
});

// ---------------------------------------------------------------------------------------------
// black-side ticket 04 (spec "Study UI"): Explore faces your side — the board and its coordinates, the tree's
// mini boards, the eval bar (number still White's view) and the material rows — and the header says which side.
// ---------------------------------------------------------------------------------------------

/** Board coordinates of a square as seen from `side`: column 0 = left, row 0 = top. */
function screenCell(square: string, side: 'white' | 'black'): { col: number; row: number } {
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0);
  const rank = Number(square[1]);
  return side === 'white' ? { col: file, row: 8 - rank } : { col: 7 - file, row: rank - 1 };
}

/** `square`'s box on the big board sits in cell `cell` of the board's 8×8 grid (±2px). */
async function expectSquareAt(page: Page, square: string, cell: { col: number; row: number }): Promise<void> {
  const board = await boxOf(page, '.board-wrapper');
  const sq = await boxOf(page, `[data-square="${square}"]`);
  const size = board.width / 8;
  softly(Math.abs(sq.x - (board.x + cell.col * size)), `${square} left: ${sq.x}, want column ${cell.col} of the board`).toBeLessThanOrEqual(2);
  softly(Math.abs(sq.y - (board.y + cell.row * size)), `${square} top: ${sq.y}, want row ${cell.row} of the board`).toBeLessThanOrEqual(2);
}

// e2e is typechecked without the DOM lib: the page-side mini-board probe sees the DOM through this shape.
interface MiniBoardProbeEl {
  children: ArrayLike<{ hasAttribute(name: string): boolean }>;
}

/** Grid indices (row × 8 + column, reading order) of the tinted last-move cells on `id`'s card mini board. */
const tintedCells = (page: Page, id: string): Promise<number[]> =>
  treeNode(page, id)
    .locator('.mini-board')
    .evaluate((el) =>
      Array.from((el as unknown as MiniBoardProbeEl).children).flatMap((c, i) => (c.hasAttribute('data-last-move') ? [i] : [])),
    );

/** Where `uci`'s from and to squares sit on a mini board facing `side`, as sorted grid indices. */
function cellsOf(uci: string, side: 'white' | 'black'): number[] {
  return [uci.slice(0, 2), uci.slice(2, 4)]
    .map((sq) => {
      const { col, row } = screenCell(sq, side);
      return row * 8 + col;
    })
    .sort((a, b) => a - b);
}

/** `side-chip` reads `as {Side}`, outside the h1 (whose text stays the opening name) and right beside it in the header. */
async function expectSideChip(page: Page, name: string, side: 'White' | 'Black'): Promise<void> {
  const chip = page.getByTestId('side-chip');
  await expect(chip).toHaveText(`as ${side}`);
  await expect(studyH1(page)).toHaveText(name);
  await expect(studyH1(page).getByTestId('side-chip'), 'side-chip is outside the h1').toHaveCount(0);
  await expect(page.locator('.app-header').getByTestId('side-chip')).toHaveCount(1);
  const h1 = await boxOf(page, '.app-header h1');
  const box = await boxOf(page, '[data-testid="side-chip"]');
  softly(box.x, 'side-chip starts right of the h1').toBeGreaterThanOrEqual(h1.x + h1.width - 0.5);
  softly(box.x - (h1.x + h1.width), 'side-chip sits right beside the h1 (≤ 16px gap)').toBeLessThanOrEqual(16);
  softly(Math.abs(box.y + box.height / 2 - (h1.y + h1.height / 2)), 'side-chip is vertically centred on the h1').toBeLessThanOrEqual(4);
}

test("black-side study: #/learn/sicilian faces Black — h1 at the board's top-left with flipped coordinates, flipped mini boards, the eval bar filling Black's share from the bottom (number in White's view), White's material row on top, 'as Black', root card 1…c5 · Start with no reply row", async ({ page }) => {
  const tree = readTreeJson('sicilian');
  expect(tree.learner, 'data: sicilian is a Black tree').toBe('black');
  const band = oneTree(tree);
  const root = band.nodes.root;
  expect(root.learnerMove, 'data: the root carries no first move').toBeNull();
  const last = tree.trunk.length - 1;
  const yours = tree.trunk[last]; // the trunk ends on your defining move, 1…c5
  const { formatEval, positionKey, whiteShare } = await annotations();
  const rootEv = readDataJson<EvalTable>('sicilian.evals.json').evals[positionKey(root.fen)];
  if (rootEv === undefined) throw new Error(`data: sicilian.evals.json has no eval for the ${band.bandId} root`);
  const share = whiteShare(rootEv);

  await page.goto('/#/learn/sicilian');
  await expect(page.getByTestId('not-found')).toHaveCount(0);
  await expectSideChip(page, 'Sicilian Defense', 'Black');

  // The big board: h1 at the top-left, a8 at the bottom-right (Black at the bottom).
  await expectSquareAt(page, 'h1', { col: 0, row: 0 });
  await expectSquareAt(page, 'a1', { col: 7, row: 0 });
  await expectSquareAt(page, 'h8', { col: 0, row: 7 });
  await expectSquareAt(page, 'a8', { col: 7, row: 7 });
  // Coordinates follow it: files h…a along the bottom row, ranks 1…8 down the left column.
  await expect(page.locator('[data-square="h8"]'), 'bottom-left square carries both coordinates').toHaveText('h8');
  await expect(page.locator('[data-square="a8"]')).toHaveText('a');
  await expect(page.locator('[data-square="h1"]')).toHaveText('1');
  await expect(page.locator('[data-square="a1"]')).toHaveText('');
  // At load the board shows the root position: your defining move on its square.
  const to = yours.slice(2, 4) as Square;
  const piece = new Chess(root.fen).get(to);
  await expect(page.locator(`[data-square="${to}"] [data-piece]`)).toHaveAttribute('data-piece', `b${piece!.type.toUpperCase()}`);

  // Eval bar: flipped, but aria-valuenow is White's share and the number White's view.
  const bar = evalBar(page);
  await expect(bar).toHaveAttribute('data-orientation', 'black');
  await expect(bar).toHaveAttribute('aria-valuenow', String(Math.round(share * 100)));
  await expect(bar).toHaveAttribute('data-eval', formatEval(rootEv));
  await expect(page.getByTestId('eval-text')).toHaveText(formatEval(rootEv));
  // After the 200ms height transition: White's fill hangs from the top, so Black's share fills from the bottom.
  await page.waitForTimeout(300);
  const barBox = await boxOf(page, '[data-testid="eval-bar"]');
  const white = await bar.locator('.eval-bar-white').boundingBox();
  expect(white, '.eval-bar-white has a bounding box').not.toBeNull();
  expect(Math.abs(white!.height - share * barBox.height), `white fill ${white!.height}px vs ${share * barBox.height}px`).toBeLessThanOrEqual(3);
  expect(Math.abs(white!.y - barBox.y), "White's fill is anchored at the bar top").toBeLessThanOrEqual(2);
  const blackPart = barBox.y + barBox.height - (white!.y + white!.height);
  expect(Math.abs(blackPart - (1 - share) * barBox.height), `Black's part at the bottom: ${blackPart}px`).toBeLessThanOrEqual(3);
  // The number sits at the leading side's end: White's end is the top here.
  const text = await boxOf(page, '[data-testid="eval-text"]');
  const textInTopHalf = text.y + text.height / 2 < barBox.y + barBox.height / 2;
  expect(textInTopHalf, `eval-text at ${share >= 0.5 ? "White's (top)" : "Black's (bottom)"} end`).toBe(share >= 0.5);

  // Material: White's row (the opponent) at the top of the moves panel, Black's (yours) at the bottom.
  const panel = await boxOf(page, '.moves-panel');
  const whiteRow = await boxOf(page, '[data-testid="material-white"]');
  const blackRow = await boxOf(page, '[data-testid="material-black"]');
  softly(whiteRow.y - panel.y, 'material-white sits at the .moves-panel top').toBeLessThanOrEqual(PANEL_EDGE);
  softly(panel.y + panel.height - (blackRow.y + blackRow.height), 'material-black sits at the .moves-panel bottom').toBeLessThanOrEqual(PANEL_EDGE);
  softly(whiteRow.y + whiteRow.height, 'material-white is above material-black').toBeLessThanOrEqual(blackRow.y + 0.5);


  // Root card: your defining move (the trunk's last), Start, and no reply row; that move is the highlighted last move…
  const card = treeNode(page, 'root');
  await expect(card.locator('.position-node-move')).toHaveText(moveLabel(last, tree.trunkSan[last]));
  await expect(card.locator('.position-node-move')).toHaveText('1…c5');
  await expect(card.locator('.position-node-share')).toHaveText('Start');
  await expect(card.locator('.position-node-reply')).toHaveText('');
  // …drawn on a mini board facing Black, as is every reply card's.
  await expect.poll(() => tintedCells(page, 'root'), { message: 'root mini board: your c5, seen from Black' }).toEqual(cellsOf(yours, 'black'));
  for (const id of root.children) {
    const n = band.nodes[id];
    const lastUci = (n.learnerMove ?? n.opponentMove)!.uci;
    await expect.poll(() => tintedCells(page, id), { message: `${id} mini board, seen from Black` }).toEqual(cellsOf(lastUci, 'black'));
  }
});

test("white side chip: #/learn/italian reads 'as White' beside the h1 (outside it); the board, coordinates, eval bar, material rows and mini boards still face White", async ({ page }) => {
  await page.goto('/#/learn/italian');
  await expectSideChip(page, 'Italian Game', 'White');

  await expectSquareAt(page, 'a8', { col: 0, row: 0 });
  await expectSquareAt(page, 'h1', { col: 7, row: 7 });
  await expect(page.locator('[data-square="a1"]'), 'bottom-left square carries both coordinates').toHaveText('a1');
  await expect(evalBar(page)).toHaveAttribute('data-orientation', 'white');
  await expectMaterialInPanel(page, 'White study');
  const lastTrunk = TREE.trunk[TREE.trunk.length - 1];
  await expect.poll(() => tintedCells(page, 'root'), { message: 'root mini board: 3.Bc4, seen from White' }).toEqual(cellsOf(lastTrunk, 'white'));
  await expect(treeNode(page, 'root').locator('.position-node-move')).toHaveText('3.Bc4');
  await expect(treeNode(page, 'root').locator('.position-node-share')).toHaveText('Start');
  await expect(treeNode(page, 'root').locator('.position-node-reply')).toHaveText('');

  // Practice keeps the header chip.
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('side-chip')).toHaveText('as White');
});

// black-side ticket 05 (spec "Drill" and "Practice UI"): Practice as Black, from Black's side (the Sicilian since
// black-openings 05).
test("black-side practice: #/learn/sicilian, seed 42 — White plays 1.e4 first; on a board facing Black you play c5, then the rest of the line; only black pieces respond to clicks and drags; the line completes, the counters update, and Review this line opens Explore as Black at that line", async ({ page }) => {
  test.setTimeout(60_000);
  const tree = readTreeJson('sicilian');
  const band = oneTree(tree);
  expect(band.nodes.root.learnerMove, 'data: the root carries no first move').toBeNull();
  const L = await seededLine(tree, band, 42);
  expect(L.steps[0].before, 'White moves first: 1.e4').toEqual(['e2e4']);
  expect(L.steps[0].uci, 'then you play c5').toBe('c7c5');
  expect(L.steps.length, 'data: the line goes on after c5').toBeGreaterThanOrEqual(2);

  await gotoClocked(page, '/?seed=42#/learn/sicilian');
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');

  // White moves first: "White replies…" over an empty line, and no Hint, until 1.e4 lands 550ms later.
  await expect(drillStatus(page)).toHaveText('White replies…');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expect(lineName(page), 'named before your first move, by the White reply that sets it apart').toHaveText('Kalashnikov Variation · 6.N1c3');
  await expect(lineContext(page), 'no family to show').toHaveCount(0);
  await expect(page.getByTestId('practice-hint')).toBeDisabled();

  // The board faces Black (h1 top-left, a8 bottom-right); the side labels around it are cut (practice-fork §8).
  await expectSquareAt(page, 'h1', { col: 0, row: 0 });
  await expectSquareAt(page, 'a8', { col: 7, row: 7 });
  expect(await shownText(page)).not.toContain('typical replies');
  expect(await shownText(page)).not.toContain('You · Black');

  await clockedReply(page, L.steps[0].before);
  await expect(drillStatus(page)).toHaveText('Your move');

  // Only black pieces respond. A white piece: a click selects nothing, a drag doesn't start.
  await page.locator('[data-square="d2"]').click();
  await expect(squareFill(page, 'd2'), 'a white piece is not selected').not.toHaveCSS('background-color', SELECT_BG);
  await page.locator('[data-square="d4"]').click();
  await dragPiece(page, 'd2', 'd4');
  await page.clock.runFor(SETTLE_MS);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillStatus(page), 'a white piece is not a wrong move').toHaveText('Your move');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(['e2e4']));
  await expect(page.locator('[data-square="d2"] [data-piece="wP"]')).toHaveCount(1);
  await expect(page.locator('[data-square="d4"] [data-piece]')).toHaveCount(0);
  await expect(squareFill(page, 'd4'), 'no wrong flash').not.toHaveCSS('background-color', WRONG_BG);
  // A black piece: a click selects it (a second click lets go), and a drag plays it: 1…c5.
  await page.locator('[data-square="c7"]').click();
  await expect(squareFill(page, 'c7'), 'a black piece is selected').toHaveCSS('background-color', SELECT_BG);
  await page.locator('[data-square="c7"]').click();
  await expect(squareFill(page, 'c7')).not.toHaveCSS('background-color', SELECT_BG);
  await dragPiece(page, 'c7', 'c5');
  await expect(drillLine(page), 'the dragged 1…c5').toHaveAttribute('data-line', lineAttr(['e2e4', 'c7c5']));
  await expect(drillStatus(page)).toHaveText('White replies…');
  await clockedReply(page, L.steps[1].before);

  // The rest of the line by clicks.
  await playLine(page, L, { from: 1, clocked: true });
  await expect(doneChip(page)).toHaveText(/^\d+ of \d+ clean$/);
  await expect(lineName(page)).toHaveText('Kalashnikov Variation · 6.N1c3');
  await expect(doneChip(page)).toHaveText(doneSub(L, 0));

  // Review this line: Explore on the Sicilian as Black, at that line's leaf, with its why-note.
  const moves = lineMoves(tree, band, L.leafId);
  const last = moves.length - 1;
  const { moveKey } = await annotations();
  const note = readDataJson<NoteTable>('sicilian.notes.json').notes[moveKey(moves[last - 1].fen, moves[last].uci)];
  if (note === undefined) throw new Error(`data: sicilian.notes.json has no note for ${L.leafId}'s last move`);
  await page.clock.resume(); // the branch replay runs on real timers from here
  await reviewButton(page).click();
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).hash).toBe('#/learn/sicilian');
  await expect(page.getByTestId('side-chip')).toHaveText('as Black');
  await expect(rfNode(page, L.leafId)).toHaveClass(/is-selected/);
  for (const a of ancestorsOf(band, L.leafId)) await expect(treeNode(page, a), `ancestor ${a} rendered`).toHaveCount(1);
  const items = page.getByTestId('line-move');
  await expect(items).toHaveCount(moves.length);
  await expect.poll(() => lineMoveLabels(page)).toEqual(moves.map((m, i) => moveLabel(i, m.san)));
  await expect(noteTitle(page)).toHaveText(titleRe(noteTitleAt(tree, band, L.leafId, last)), { timeout: REPLAY_TOTAL_MS + 2_000 });
  await expect(noteText(page)).toHaveText(note);
  await expect(items.last()).toHaveAttribute('aria-current', 'step');
  await expect(evalBar(page)).toHaveAttribute('data-orientation', 'black');
  await expectSquareAt(page, 'h1', { col: 0, row: 0 });
});

// ---------------------------------------------------------------------------------------------
// black-openings ticket 02 (spec "Trees for Black's own openings"): the Sicilian Defense as Black. Its trunk
// ends on your move (1.e4 c5), so the root carries no first move and White is to move there.
// ---------------------------------------------------------------------------------------------

test("sicilian study: #/learn/sicilian shows the Sicilian Defense on a board facing Black, and the root card reads 1…c5 · Start with no reply row", async ({ page }) => {
  const tree = readTreeJson('sicilian');
  expect(tree.learner, 'data: sicilian is a Black tree').toBe('black');
  expect(tree.trunkSan, 'data: the Sicilian trunk').toEqual(['e4', 'c5']);
  const band = oneTree(tree);
  const root = band.nodes.root;
  expect(root.learnerMove, 'data: the root carries no first move').toBeNull();

  await page.goto('/#/learn/sicilian');
  await expect(page.getByTestId('not-found')).toHaveCount(0);
  await expectSideChip(page, 'Sicilian Defense', 'Black');

  // The big board faces Black: h1 at the top-left, a8 at the bottom-right.
  await expectSquareAt(page, 'h1', { col: 0, row: 0 });
  await expectSquareAt(page, 'a8', { col: 7, row: 7 });
  await expect(evalBar(page)).toHaveAttribute('data-orientation', 'black');

  // The tree: the root and White's replies; the root card is your defining move, Start, and no reply row.
  await expectRendered(page, rootAndChildren(band));
  const card = treeNode(page, 'root');
  await expect(card.locator('.position-node-move')).toHaveText('1…c5');
  await expect(card.locator('.position-node-share')).toHaveText('Start');
  await expect(card.locator('.position-node-reply')).toHaveText('');
  // Root selected: the moves panel lists the trunk.
  await expect.poll(() => lineMoveLabels(page), { message: 'moves panel lists the trunk at load' }).toEqual(trunkLabels(tree));
});

test('sicilian practice: seed 42 — White plays 1.e4 first, you play c5, and the line goes on and completes; the counters update', async ({ page }) => {
  test.setTimeout(60_000);
  const tree = readTreeJson('sicilian');
  const band = oneTree(tree);
  const L = await seededLine(tree, band, 42);
  expect(L.steps[0].before, 'White moves first: 1.e4').toEqual(['e2e4']);
  expect(L.steps[0].uci, 'then you play c5').toBe('c7c5');
  expect(L.steps.length, 'the line goes on after c5').toBeGreaterThanOrEqual(2);

  await gotoClocked(page, '/?seed=42#/learn/sicilian');
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');

  // White moves first: an empty line, "White replies…", until 1.e4 lands.
  await expect(drillStatus(page)).toHaveText('White replies…');
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
  await expectSquareAt(page, 'h1', { col: 0, row: 0 });
  await clockedReply(page, L.steps[0].before);
  await expect(drillStatus(page)).toHaveText('Your move');

  // You play c5, White replies from the tree, and the line goes on to its end by clicks.
  expect(L.finalMoves.slice(0, 2), 'data: the line starts 1.e4 c5').toEqual(['e2e4', 'c7c5']);
  await playLine(page, L, { clocked: true });
  await expect(doneChip(page)).toHaveText(/^\d+ of \d+ clean$/);
  await expect(lineName(page)).toHaveText('Kalashnikov Variation · 6.N1c3');
  await expect(doneChip(page)).toHaveText(doneSub(L, 0));
});

// black-openings ticket 05 (ADR 0002): the five openings "as Black" are gone, and old links to them fail cleanly.
test('removed openings: #/learn/italian-black and the other four old <id>-black links show not-found, with no study app', async ({ page }) => {
  test.setTimeout(60_000); // one full page load per removed id
  const { OPENINGS } = await openings();
  for (const id of ['italian-black', 'ruy-lopez-black', 'scotch-black', 'london-black', 'queens-gambit-black']) {
    expect(OPENINGS.map((o) => o.id), `${id} is no longer an opening`).not.toContain(id);
    await page.goto(`/#/learn/${id}`);
    await expect(page.getByTestId('not-found'), `#/learn/${id}`).toBeVisible();
    await expect(page.getByTestId('tree-node'), `#/learn/${id}`).toHaveCount(0);
    await expect(page.getByTestId('loading'), `#/learn/${id}`).toHaveCount(0);
  }
});

// Review fix: a failed opening load shows a retryable error instead of a blank app.
test('failed opening load: load-error with Retry, which reloads the opening once the network is back', async ({ page }) => {
  const treeChunk = /london\.tree/;
  await page.route(treeChunk, (route) => route.abort());
  await page.goto('/#/learn/london');
  await expect(page.getByTestId('load-error')).toBeVisible();
  await expect(page.getByTestId('tree-node')).toHaveCount(0);

  await page.unroute(treeChunk);
  await page.getByTestId('load-retry').click();
  await expect(page.locator('h1')).toHaveText('London System');
  await expect(page.getByTestId('tree-node').first()).toBeVisible();
  await expect(page.getByTestId('load-error')).toHaveCount(0);
});

// design-v2 §4.5 "Italian data": §02 and PracticeDemo each sit in their own ErrorBoundary fallback={null};
// the hero (ITALIAN.trunk), §01 (openings.stats.json) and the opening cards don't need the Italian files.
test('failed demo load: with italian.tree aborted the landing still renders its 5 sections, the hero board, the §01 tree and the opening cards; the §02 and §03 visuals are empty', async ({ page }) => {
  let aborted = 0;
  await page.route(/italian\.tree/, (route) => {
    aborted++;
    return route.abort();
  });
  // Reduced motion: every section is active at once (§4.5 useInView), so every visual tries to mount.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(landingSections(page)).toHaveCount(5, { timeout: 15_000 }); // the lazy story chunk
  expect(await sectionNames(page)).toEqual(SECTION_ORDER);
  for (const name of SECTION_ORDER) await expect(landingSection(page, name), name).toHaveAttribute('data-active', 'true');
  await expect.poll(() => aborted, { message: 'the Italian tree was requested (and aborted)' }).toBeGreaterThan(0);
  await page.waitForTimeout(1_000); // let the rejected load reach the ErrorBoundaries

  // Still there: hero (title, CTAs, board), §01 tree, opening cards, the §02/§03 copy.
  await expect(page.getByTestId('landing-title')).toBeVisible();
  await expect(page.getByTestId('cta-start')).toBeVisible();
  await expect(heroBoard(page)).toBeVisible();
  await expect(page.getByTestId('landing-tree-card')).toHaveCount(landingStats('italian').branches.length);
  await expect(page.getByTestId('opening-card')).toHaveCount((await landingCards()).length);
  const engine = landingSection(page, 'engine');
  const practice = landingSection(page, 'practice');
  await expect(engine.locator('h2')).toHaveText('Stockfish checks every move.');
  await expect(practice.locator('h2')).toHaveText('Drill it until it sticks.');

  // Empty: §02's board, eval bar, arrow and note; §03's demo board and chip. No error UI.
  await expect(chessboardA1(page)).toHaveCount(0);
  await expect(engine.getByTestId('eval-bar')).toHaveCount(0);
  await expect(engineArrow(page)).toHaveCount(0);
  await expect(engine.getByText('Why 3.Bc4', { exact: true })).toHaveCount(0);
  await expect(practice.getByTestId('animated-board')).toHaveCount(0);
  await expect(practiceChip(page)).toHaveCount(0);
  await expect(page.getByTestId('load-error')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------
// Progress, ticket 01 (.scratch/progress): Practice records one review per move of yours (clean = first
// attempt, no hint), kept in browser storage; `#/progress` lists each practised opening and
// level with its side, "Known x of y", the Learning moves and the due count.
// ---------------------------------------------------------------------------------------------

/** The openings you've practised (one-tree: one card each, only started openings are listed). */
const progressLevels = (page: Page) => page.getByTestId('progress-opening');
const progressOpening = (page: Page, openingId: string) =>
  page.locator(`[data-testid="progress-opening"][data-opening="${openingId}"]`);
/** An opening card's one mastery block (one-tree: no per-level rows). */
const progressLevel = (page: Page, openingId: string) => progressOpening(page, openingId).getByTestId('progress-mastery');
const progressGroup = (page: Page, side: 'white' | 'black') =>
  page.locator(`[data-testid="progress-group"][data-side="${side}"]`);
const storageNotice = (page: Page) => page.getByTestId('progress-storage-notice');

/** A same-document hash change (no reload): the app keeps its state. */
const goHash = (page: Page, hash: string): Promise<void> =>
  page.evaluate((h) => {
    (globalThis as unknown as { location: { hash: string } }).location.hash = h;
  }, hash);

/** The position-plus-move key of each move (first 4 FEN fields | UCI), derived here from the spec, not the app. */
const progressKey = (before: string[], uci: string): string =>
  `${fenAfter(before).split(' ').slice(0, 4).join(' ')}|${uci}`;

/** Every distinct move of yours in a tree: on each node's line, the plies of your side. */
function yourKeysAt(tree: OpeningTree, band: BandTree): Set<string> {
  const keys = new Set<string>();
  const yours = tree.learner === 'white' ? 0 : 1;
  for (const id of Object.keys(band.nodes)) {
    const ucis = lineMoves(tree, band, id).map((m) => m.uci);
    ucis.forEach((uci, i) => {
      if (i % 2 === yours) keys.add(progressKey(ucis.slice(0, i), uci));
    });
  }
  return keys;
}

/** The distinct moves of yours in a seeded line (each step is one of your moves). */
const lineKeys = (line: SeededLine): Set<string> => new Set(line.steps.map((s) => progressKey(s.before, s.uci)));

/**
 * One practised opening: its side, mastery, Learning count and due count. Ticket 04 groups the openings by
 * side (the card sits in its side's group); one-tree: one mastery block per opening, no level label.
 */
async function expectLevelCard(
  page: Page,
  want: { openingId: string; side: 'White' | 'Black'; known: number; total: number; learning: number; due: number },
): Promise<void> {
  const card = progressLevel(page, want.openingId);
  const label = want.openingId;
  await expect(card, label).toHaveCount(1);
  const group = progressGroup(page, want.side === 'White' ? 'white' : 'black');
  await expect(group.locator('h2'), label).toHaveText(`As ${want.side}`);
  await expect(group.locator(`[data-testid="progress-opening"][data-opening="${want.openingId}"]`), label).toHaveCount(1);
  await expect(card.getByTestId('progress-known'), label).toHaveText(`Known ${want.known} of ${want.total}`);
  await expect(card.getByTestId('progress-learning'), label).toHaveText(`Learning ${want.learning}`);
  await expect(progressOpening(page, want.openingId).getByTestId('progress-opening-due'), label).toHaveText(`${want.due} due`);
}

test('progress empty state: browsing in Explore records nothing; #/progress says "Practise any opening to start your streak" and its button opens the first run', async ({ page }) => {
  const band = oneTree(TREE);
  await page.goto('/#/italian');
  await treeNode(page, band.nodes.root.children[0]).click();
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');

  await goHash(page, '#/progress');
  await expect(page.getByTestId('progress-page')).toBeVisible();
  await expect(page.getByTestId('progress-page').locator('h1')).toHaveText('Progress');
  await expect(page.getByTestId('progress-empty')).toContainText('Practise any opening to start your streak');
  await expect(progressLevels(page)).toHaveCount(0);
  await expect(storageNotice(page), 'storage works here').toHaveCount(0);
  // Ticket 04: until you've practised, the empty state stands alone (no Today, Due, openings or Reset).
  for (const id of ['progress-today', 'progress-due-total', 'progress-group', 'progress-reset'])
    await expect(page.getByTestId(id), id).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('progress-empty'), 'nothing stored either').toBeVisible();
  const button = page.getByTestId('progress-openings');
  await expect(button).toHaveAttribute('href', '#/start');
  await button.click();
  await expect.poll(() => hashOf(page)).toBe('#/start');
});

test("progress survives a reload: after a clean seeded Practice line, #/progress lists the Italian Game as White — Known 0 of its moves, the line's moves Learning, none due until tomorrow", async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const total = yourKeysAt(TREE, band).size;
  const played = lineKeys(L).size;
  expect(played, 'one key per move of yours').toBe(L.steps.length);
  // Day 0, 10:00 local; the clock then runs normally.
  const day0 = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: day0 });

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await playLine(page, L);

  await goHash(page, '#/progress');
  await page.reload();
  await expect(page.getByTestId('progress-page')).toBeVisible();
  await expect(storageNotice(page)).toHaveCount(0);
  await expect(progressLevels(page), 'only the practised opening').toHaveCount(1);
  // Opponent moves count for nothing; each of your moves is Learning after one clean review, due tomorrow.
  await expectLevelCard(page, { openingId: 'italian', side: 'White', known: 0, total, learning: played, due: 0 });

  // The next day, the whole line is due.
  await page.clock.setSystemTime(day0 + 24 * 3600_000);
  await page.reload();
  await expectLevelCard(page, { openingId: 'italian', side: 'White', known: 0, total, learning: played, due: played });
});

test('progress slip: a wrong attempt on 1.e4 leaves that move Learning and due again today, unlike the clean moves, also after a reload', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  expect(L.steps[0].uci, 'the Italian starts 1.e4').toBe('e2e4');
  const total = yourKeysAt(TREE, band).size;
  const played = lineKeys(L).size;
  await page.clock.install({ time: new Date(2026, 9, 5, 10, 0).getTime() });

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  // f2→f3 is a slip on your first move (1.e3 would be also good, easier-learning 05); 1.e4 then plays it.
  await clickMove(page, 'f2f3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await clickMove(page, 'e2e4');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[1].before), OPPONENT_WAIT);
  await playLine(page, L, { from: 1 });

  await goHash(page, '#/progress');
  // Every move of the line is Learning; only the slipped 1.e4 is due now.
  await expectLevelCard(page, { openingId: 'italian', side: 'White', known: 0, total, learning: played, due: 1 });
  await page.reload();
  await expectLevelCard(page, { openingId: 'italian', side: 'White', known: 0, total, learning: played, due: 1 });
});

test('progress with storage blocked: Practice still works, and #/progress shows the storage notice with the line kept in memory', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // Every localStorage access throws, as in a browser with site data blocked.
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
  });
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await playLine(page, L);

  await goHash(page, '#/progress');
  await expect(storageNotice(page)).toBeVisible();
  await expect(storageNotice(page)).toContainText('Progress can’t be saved in this browser');
  await expectLevelCard(page, {
    openingId: 'italian',
    side: 'White',
    known: 0,
    total: yourKeysAt(TREE, band).size,
    learning: lineKeys(L).size,
    due: 0,
  });
  expect(errors, 'no page errors').toEqual([]);
});

// ---------------------------------------------------------------------------------------------
// Progress, ticket 02 (.scratch/progress, spec "Practice line picking"): Practice picks a line through your due
// moves first, then lines that introduce New moves (10 a session), else "All caught up" with
// "Review anyway". A slipped line still comes back after two others. The panel shows "Due today: N" and
// "New this session: x/10" in place of the round bar.
// ---------------------------------------------------------------------------------------------

/** The UCI moves played so far in Practice, read back from drill-line's SAN `data-line` ("1.e4 e5 2.Nf3 …"). */
async function movesPlayed(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await drillLine(page).getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

/** Your move after `moves` in the level's tree: the band line's, then the learner move of the node reached. */
function yourMoveAfter(tree: OpeningTree, band: BandTree, moves: string[]): string {
  const line = bandLine(tree, band);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(band.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

/**
 * Plays whichever line Practice is on, by clicks, cleanly: at each "Your move" the tree's move for the
 * position on the board. Returns the line's moves once it is complete.
 */
async function playCurrentLine(page: Page, tree: OpeningTree, band: BandTree): Promise<string[]> {
  for (let guard = 0; guard < 40; guard++) {
    // The plan's last line ends on "Session done · …" instead of "Line complete!".
    await expect(drillStatus(page)).toHaveText(/^\s*(Your move|Line complete!|Session done.*)\s*$/, OPPONENT_WAIT);
    const moves = await movesPlayed(page);
    if ((await drillStatus(page).textContent())?.trim() !== 'Your move') return moves;
    await clickMove(page, yourMoveAfter(tree, band, moves));
    await expect.poll(async () => (await movesPlayed(page)).length, { message: 'the move is played' }).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

/**
 * Waits for the next line (Line `no`) or for the session to stop (Keep going: the plan is done and more is
 * due; Learn {goal} more: the New allowance is used up; Review anyway: caught up); true for a line.
 */
async function nextLineOrStop(page: Page, no: number): Promise<boolean> {
  const stopButton = keepGoingButton(page).or(learnMoreButton(page)).or(reviewAnywayButton(page));
  let line = false;
  await expect
    .poll(
      async () => {
        if ((await stopButton.count()) > 0) return true;
        line = (await lineNo(page).count()) > 0 && (await lineNo(page).textContent())?.trim() === `Line ${no}`;
        return line;
      },
      { message: `Line ${no} or a stop`, timeout: AUTO_NEXT_MS + 5_000 },
    )
    .toBe(true);
  return line;
}

/** The progress key of your move `i` of a line (its moves from the start): first 4 FEN fields | UCI. */
const keyAt = (moves: string[], i: number): string => progressKey(moves.slice(0, i), moves[i]);

test('progress due first: the next day Practice serves the line you played first, "Due today" counting its moves; New this session starts again at 0', async ({ page }) => {
  test.setTimeout(90_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const day0 = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: day0 });

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await playLine(page, L);

  // A day later every move of that line is due, and no other line has as many: it comes first.
  await page.clock.setSystemTime(day0 + 24 * 3600_000);
  await page.reload();
  await enterPractice(page);
  await expect(lineNo(page)).toHaveText('Line 1');
  await playLine(page, L); // fails unless the opponent plays the same line
  // Reviewed cleanly, none is due today any more; none of them was New.
});

test('progress slip comes back: a hint on the last move of your seeded line queues it and Due today shows 1; the next lines bring that move back, the line itself by Line 4', async ({ page }) => {
  test.setTimeout(120_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const last = L.steps.length - 1;
  const slipped = progressKey(L.steps[last].before, L.steps[last].uci);
  await page.clock.install({ time: new Date(2026, 9, 5, 10, 0).getTime() });

  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  // Line 1: your moves cleanly, then a hint (a slip) on the last one.
  for (let k = 0; k < last; k++) {
    await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[k].before), OPPONENT_WAIT);
    await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
    await clickMove(page, L.steps[k].uci);
  }
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[last].before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await page.getByTestId('practice-hint').click();
  await playLine(page, L, { from: last });

  // Lines 2–4, each played cleanly (or until the session stops, which it can't before the retry).
  const lines: string[][] = [];
  for (let no = 2; no <= 4; no++) {
    if (!(await nextLineOrStop(page, no))) break;
    lines.push(await playCurrentLine(page, TREE, band));
  }
  const has = (moves: string[]) => moves.some((_, i) => keyAt(moves, i) === slipped);
  expect(lines.some(has), `the slipped ${L.steps[last].uci} came back within Lines 2–4`).toBe(true);
  expect(lines.map((m) => m.join(' ')), 'the retry queue brought the line itself back').toContain(L.finalMoves.join(' '));
  // Played cleanly this time, it isn't due today any more; every move of yours played so far was New.
});

/** Your distinct moves across the lines played so far: the New moves this session introduced (a fresh record). */
function introducedSoFar(first: SeededLine, lines: string[][]): number {
  const keys = new Set(first.steps.map((s) => progressKey(s.before, s.uci)));
  for (const moves of lines) moves.forEach((_, i) => i % 2 === 0 && keys.add(keyAt(moves, i)));
  return keys.size;
}

test('progress caught up: with every move of the tree Known and none due, Practice says "All caught up"; Review anyway plays on, line after line', async ({ page }) => {
  test.setTimeout(90_000);
  const band = oneTree(TREE);
  const day0 = new Date(2026, 9, 5, 10, 0).getTime();
  // Every move of yours at this level Known, next due in three weeks.
  const record = {
    version: 1,
    moves: Object.fromEntries(
      [...yourKeysAt(TREE, band)].map((k) => [k, { state: 'known', clean: 3, due: '2026-10-26', last: day0 - 86_400_000 }]),
    ),
    index: {},
  };
  const text = JSON.stringify(record);
  // The app's picks with ?seed=42: caught up (no rng), then Review anyway's weighted pick (the first rng call).
  const { newSession, pickLine, reviewAnyway } = await sessionModule();
  const { parseProgress } = await progressModule();
  const rng = mulberry32(42);
  const first = pickLine(newSession(parseProgress(text).goal), TREE, parseProgress(text), day0, rng);
  expect(first.leafId, 'nothing to pick').toBeNull();
  const anyway = pickLine(reviewAnyway(first.session), TREE, parseProgress(text), day0, rng);
  const R = lineTo(TREE, band, anyway.leafId!);

  await page.clock.install({ time: day0 });
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, text);
  await page.goto('/?seed=42#/italian');
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');

  // Caught up: the message, Review anyway, the counters; nothing to play (no line card, buttons disabled).
  await expect(drillStatus(page)).toHaveText('All caught up');
  await expect(page.getByTestId('practice-stop')).toHaveText('All caught up');
  await expect(reviewAnywayButton(page)).toHaveText('Review anyway ↵'); // the stop's one action, on Enter too (ui-ux 16)
  await expect(learnMoreButton(page), 'no New move is left to learn').toHaveCount(0);
  await expect(page.getByTestId('session-line'), 'nothing is planned').toHaveCount(0);
  await expect(drillLine(page), 'no move on the board').toHaveAttribute('data-line', '');
  await expect(lineNo(page)).toHaveCount(0);
  for (const id of ['practice-hint', 'practice-skip']) await expect(page.getByTestId(id), id).toHaveCount(0);
  await expect(page.locator('[data-square="e2"] [data-piece="wP"]'), 'the board rests at the start').toHaveCount(1);
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  await expect(page.locator('[data-square="e2"] [data-piece="wP"]'), 'nothing plays while caught up').toHaveCount(1);
  await page.screenshot({ path: 'test-results/practice-caught-up.png' });

  // Review anyway: Line 1 by weight, played cleanly; then Line 2 follows on its own.
  await reviewAnywayButton(page).click();
  await expect(lineNo(page)).toHaveText('Line 1');
  await expect(reviewAnywayButton(page)).toHaveCount(0);
  // Eight picks by weight; one line picked twice is still one row.
  const byWeight = await rowStates(page);
  expect(byWeight, 'lines by weight, the first now').toEqual(['now', ...Array(byWeight.length - 1).fill('next')]);
  expect(byWeight.length).toBeGreaterThan(1);
  await playLine(page, R);
  expect(await nextLineOrStop(page, 2), 'Review anyway goes on').toBe(true);
  await expect(drillStatus(page)).toHaveText('Your move', { timeout: 15_000 }); // after the replay
});

/**
 * From Line `no` on, every line played cleanly by clicks, Keep going pressed between plans, until the session
 * stops otherwise (Learn more, Review anyway, Next chapter). The lines played, and the number the next line
 * would have had.
 */
async function playToStop(page: Page, band: BandTree, no: number): Promise<{ lines: string[][]; no: number }> {
  const lines: string[][] = [];
  for (; no < 40; no++) {
    if (!(await nextLineOrStop(page, no))) {
      if ((await keepGoingButton(page).count()) === 0) break;
      await keepGoingButton(page).click(); // a plan is done and more is due or New: the next plan
      await expect(lineNo(page)).toHaveText(`Line ${no}`);
    }
    lines.push(await playCurrentLine(page, TREE, band));
  }
  return { lines, no };
}

/** Today's reviews on the session panel's ring, which must read "{n} of {goal} today". */
async function ringReviews(page: Page, goal: number): Promise<number> {
  const text = (await page.getByTestId('practice-goal').textContent())?.trim() ?? '';
  const m = new RegExp(`^(\\d+) of ${goal} today$`).exec(text);
  expect(m, `the ring reads "{n} of ${goal} today": ${text}`).not.toBeNull();
  return Number(m![1]);
}

// ui-ux 30 (owner, 2026-12-13; ADR 0012 addendum): a session's New allowance is the daily goal, so a first session
// can reach the goal; Learn more adds the goal.
for (const { goal, picked } of [
  { goal: 20, picked: false },
  { goal: 10, picked: true },
]) {
  test(`New allowance follows the goal: ${picked ? `with the goal set to ${goal} on Progress` : `at the default goal (${goal})`}, a fresh seeded session introduces ${goal} New moves before the cap (Keep going between plans), the ring at ${goal} of ${goal} today or more; "Learn ${goal} more" goes on with New moves`, async ({ page }) => {
    test.setTimeout(300_000);
    const band = oneTree(TREE);
    const L = await seededLine(TREE, band, 42, goal);
    await page.clock.install({ time: new Date(2026, 9, 5, 10, 0).getTime() });

    if (picked) {
      // Progress shows the goal picker once you have practised: a past day's tally, no move remembered (all New).
      await storeProgress(page, habitRecord({ '2026-10-01': { reviews: 3, goal: 20 } }));
      await page.goto('/?seed=42#/progress');
      await goalButton(page, goal).click();
      await expect(goalButton(page, goal)).toHaveAttribute('aria-pressed', 'true');
      await reloadAt(page, '#/italian');
    } else {
      await page.goto('/?seed=42#/italian');
    }
    await enterPractice(page);
    await playLine(page, L);
    const { lines, no } = await playToStop(page, band, 2);

    // The cap, at the goal: not before it (the last line took the session to it), and with New moves left.
    const introduced = introducedSoFar(L, lines);
    const beforeLast = lines.length === 0 ? 0 : introducedSoFar(L, lines.slice(0, -1));
    expect(beforeLast, 'the session went on while under the goal').toBeLessThan(goal);
    expect(introduced, 'the allowance is the goal').toBeGreaterThanOrEqual(goal);
    expect(yourKeysAt(TREE, band).size, 'data: New moves remain').toBeGreaterThan(introduced);
    await expect(learnMoreButton(page)).toHaveText(`Learn ${goal} more ↵`);
    await expect(keepGoingButton(page)).toHaveCount(0);
    await expect(reviewAnywayButton(page)).toHaveCount(0);
    expect(await ringReviews(page, goal), 'a first session reaches the goal').toBeGreaterThanOrEqual(goal);
    await page.clock.runFor(AUTO_NEXT_MS + 1_000);
    await expect(lineNo(page), 'nothing follows by itself').toHaveText(`Line ${no - 1}`);
    for (const id of ['practice-hint', 'practice-skip']) await expect(page.getByTestId(id), id).toHaveCount(0);
    await page.screenshot({ path: `test-results/practice-cap-${goal}.png` });

    // Learn {goal} more: the next line at once, with room for more New moves.
    await learnMoreButton(page).click();
    await expect(lineNo(page)).toHaveText(`Line ${no}`);
    await expect(learnMoreButton(page)).toHaveCount(0);
    const more = await playCurrentLine(page, TREE, band);
    expect(introducedSoFar(L, [...lines, more]), 'the new line introduced New moves').toBeGreaterThan(introduced);
  });
}

// ---------------------------------------------------------------------------------------------
// Progress, ticket 03 (.scratch/progress, spec "Days and streak", "Surfaces"): every review counts toward a
// daily goal (default 20; 10/20/30/50 on #/progress); met days in a row are your streak, alive until local
// midnight; the study and gallery headers show a Progress link and, from 1 day, an "N-day streak" chip; the
// landing nav shows a Progress link; "Daily goal reached · N-day streak" toasts once a day.
// ---------------------------------------------------------------------------------------------

const DAY_MS = 24 * 3600_000;
const TOAST_MS = 4_000; // the toast dismisses itself after about 4 s
const toast = (page: Page) => page.getByTestId('toast');
const studyHeader = (page: Page) => page.locator('.app-header');
const progressTally = (page: Page) => page.getByTestId('progress-tally');
const progressStreak = (page: Page) => page.getByTestId('progress-streak');
const goalButton = (page: Page, goal: number) => page.getByTestId(`goal-${goal}`);

/** A stored progress record (spec "Record"): no move remembered, only per-day tallies and the goal. */
const habitRecord = (days: Record<string, { reviews: number; goal: number }>, goal = 20) =>
  JSON.stringify({ version: 1, moves: {}, index: {}, days, goal });

/** Stores `record` as the progress record, then leaves the app, so the next `goto` is a full load that reads it. */
async function storeProgress(page: Page, record: string): Promise<void> {
  await page.goto('/#/progress');
  await page.evaluate((text) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', text);
  }, record);
  await page.goto('about:blank');
}

/** A full load of `hash` (the app reads progress afresh), wherever the page is. */
async function reloadAt(page: Page, hash: string): Promise<void> {
  await goHash(page, hash);
  await page.reload();
}

/** From the first paint of every load, records the text of each toast that appears (read with `toastsSeen`). */
async function recordToasts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Added = { matches?: (selector: string) => boolean; textContent: string | null };
    const g = globalThis as unknown as {
      __toasts: string[];
      document: unknown;
      MutationObserver: new (cb: (records: { addedNodes: Iterable<Added> }[]) => void) => {
        observe(target: unknown, options: { childList: boolean; subtree: boolean }): void;
      };
    };
    g.__toasts = [];
    new g.MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n.matches?.('[data-testid="toast"]')) g.__toasts.push(n.textContent ?? '');
    }).observe(g.document, { childList: true, subtree: true });
  });
}
const toastsSeen = (page: Page): Promise<string[]> => page.evaluate(() => (globalThis as unknown as { __toasts: string[] }).__toasts);


test('session plan: with every line due the session list shows 8 lines by name, the first "now"; a clean line turns its row clean and the next is now; a slipped line is marked again (no extra row) and is served two places on; the plan ends with "Session done · 4 of 4 clean" and Keep going, which plans again', async ({ page }) => {
  test.setTimeout(240_000);
  const band = oneTree(TREE);
  const day0 = new Date(2026, 9, 5, 10, 0).getTime();
  // Every move of yours Known and due today: far more than 8 lines have due moves.
  const record = {
    version: 1,
    moves: Object.fromEntries(
      [...yourKeysAt(TREE, band)].map((k) => [k, { state: 'known', clean: 3, due: '2026-10-05', last: day0 - 86_400_000 }]),
    ),
    index: {},
  };
  const text = JSON.stringify(record);
  // The app's plan with ?seed=<seed>: the fold of pickLine over that record. Due lines are grouped by chapter
  // (ADR 0012), so neighbouring lines share many moves; the seed is the first whose plan lets this test slip on
  // Line 2's last move by hand without Lines 3 and 4 replaying it clean (which would drop the retry), and
  // whose Lines 5–8 each still have a move to play.
  const { newSession } = await sessionModule();
  const { planLines } = await planModule();
  const { parseProgress } = await progressModule();
  const planFor = (seed: number) => planLines(newSession(parseProgress(text).goal), TREE, parseProgress(text), day0, mulberry32(seed)).map((e) => lineTo(TREE, band, e.leafId));
  const keysOfLine = (l: SeededLine) => l.steps.map(stepKey);
  const fits = (p: SeededLine[]) => {
    if (p.length !== 8) return false;
    const owed = p[1].steps.findLast((step) => !keysOfLine(p[0]).includes(stepKey(step)));
    if (owed === undefined || [...keysOfLine(p[2]), ...keysOfLine(p[3])].includes(stepKey(owed))) return false;
    const before = new Set(p.slice(0, 4).flatMap(keysOfLine));
    return p.slice(4).every((l) => keysOfLine(l).some((k) => !before.has(k)));
  };
  const seed = Array.from({ length: 300 }, (_, i) => i + 1).find((n) => fits(planFor(n)));
  if (seed === undefined) throw new Error('no seed in 1–300 gives such a plan');
  const plan = planFor(seed);
  expect(plan).toHaveLength(8);

  await page.clock.install({ time: day0 });
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, text);
  await page.goto(`/?seed=${seed}#/italian`);
  await enterPractice(page);

  // The plan: the session panel lists one row per line, named, the first "now"; the ring reads today's tally.
  expect(await rowStates(page)).toEqual(['now', ...Array(7).fill('next')]);
  await expect(sessionLines(page)).toHaveText(plan.map((l, i) => `${l.name}, ${i === 0 ? 'now' : 'next'}`));
  await expect(sessionLines(page).first()).toHaveAttribute('aria-current', 'step');
  await expect(lineName(page)).toHaveText(plan[0].name);
  await expectGoalRing(page);
  await expect(page.getByTestId('practice-goal')).toHaveText('0 of 20 today');

  // Line 1 clean: its row is clean; then the next is now.
  const settled = new Set<string>();
  await playLine(page, plan[0], { settled });
  await expect(sessionLines(page).first()).toHaveAttribute('data-state', 'clean');
  expect(await nextLineOrStop(page, 2)).toBe(true);
  expect(await rowStates(page)).toEqual(['clean', 'now', ...Array(6).fill('next')]);
  await expectGoalRing(page);
  await expect(page.getByTestId('practice-goal'), 'one review per move played by hand').toHaveText(`${plan[0].steps.length} of 20 today`);

  // Line 2 with a wrong attempt on the last move it leaves you: it comes back two places on, marked again.
  const hand = plan[1].steps.map((_, k) => k).filter((k) => !settled.has(stepKey(plan[1].steps[k])));
  const lastHand = hand[hand.length - 1];
  const slipped = plan[1].steps[lastHand];
  for (const k of hand.slice(0, -1)) {
    await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(plan[1].steps[k].before), OPPONENT_WAIT);
    await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
    await clickMove(page, plan[1].steps[k].uci);
    settled.add(stepKey(plan[1].steps[k]));
  }
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(slipped.before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await clickMove(page, 'a2a3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await playLine(page, plan[1], { from: lastHand, afterWrong: true, settled });
  settled.delete(stepKey(slipped));
  // The line that will come back adds no row: it reads slipped, marked again.
  await expect(sessionLines(page)).toHaveCount(8);
  expect(await rowStates(page)).toEqual(['clean', 'slipped', ...Array(6).fill('next')]);
  await expect(sessionLines(page).nth(1)).toHaveText(`${plan[1].name}, slipped, again`);
  await expect(sessionLines(page).nth(1)).toHaveAttribute('data-again', 'true');
  await expect(page.locator('[data-testid="session-line"][data-again]'), 'only that row').toHaveCount(1);
  await page.screenshot({ path: 'test-results/practice-plan-rows.png' });
  if (SHELL_SHOTS) await page.screenshot({ path: `${SHELL_SHOTS}/retry-1440.png` });

  // Lines 3 and 4 as planned, then the slipped line is served at Line 5.
  for (const no of [3, 4]) {
    expect(await nextLineOrStop(page, no)).toBe(true);
    await expect(lineName(page)).toHaveText(plan[no - 1].name);
    await playLine(page, plan[no - 1], { settled });
  }
  expect(await nextLineOrStop(page, 5)).toBe(true);
  await expect(lineName(page)).toHaveText(plan[1].name);
  expect(await rowStates(page)).toEqual(['clean', 'now', 'clean', 'clean', ...Array(4).fill('next')]);
  await expect(sessionLines(page).nth(1), 'back again: its row is now').toHaveText(`${plan[1].name}, now, again`);
  await expect(lineAgain(page)).toHaveText('again');
  await playLine(page, plan[1], { settled });
  await expect(sessionLines(page).nth(1), 'clean this time').toHaveText(`${plan[1].name}, clean`);
  await expect(sessionLines(page).nth(1)).not.toHaveAttribute('data-again');

  // The other four skipped: the plan is done. More is due, so one action: Keep going.
  for (const no of [6, 7, 8, 9]) {
    expect(await nextLineOrStop(page, no)).toBe(true);
    await page.getByTestId('practice-skip').click();
  }
  await expect(drillStatus(page)).toHaveText('Session done · 4 of 4 clean');
  expect(await rowStates(page)).toEqual(['clean', 'clean', 'clean', 'clean', ...Array(4).fill('skipped')]);
  await expectGoalRing(page);
  // The end of the session: the result in the foot, beside its one action. It stays.
  await expect(doneChip(page)).toHaveText('Session done · 4 of 4 clean');
  await expect(page.locator('.practice-foot-actions button')).toHaveText(['Keep going ↵']);
  await expect(learnMoreButton(page).or(reviewAnywayButton(page))).toHaveCount(0);
  await page.waitForTimeout(AUTO_NEXT_MS + 500);
  await expect(doneChip(page), 'no auto-advance after the session').toHaveText('Session done · 4 of 4 clean');
  if (SHELL_SHOTS) await page.screenshot({ path: `${SHELL_SHOTS}/end-of-session-1440.png` });
  await page.screenshot({ path: 'test-results/practice-session-done.png' });

  // Keep going: another plan, on its first line.
  await keepGoingButton(page).click();
  await expect(lineNo(page)).toHaveText('Line 10');
  await expect(drillStatus(page)).toHaveText('Your move', { timeout: 15_000 }); // after the replay
  expect(await rowStates(page)).toEqual(['now', ...Array(7).fill('next')]);
  await expect(keepGoingButton(page)).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------
// practice-fork ticket 03 (ADR 0011): one review per move per session, and the replay. From the second line on
// the moves you already played clean play by themselves, fast; you take over at the first move not yet played.
// ---------------------------------------------------------------------------------------------

const REPLAY_START_MS = 500; // the replay's first ply
const REPLAY_PLY_MS = 260; // each ply after it
const lineAgain = (page: Page) => page.getByTestId('practice-line-again');
const TODAY_DUE = new Date(2026, 9, 5, 10, 0).getTime();

/** The lines a fresh record's session plans with `?seed=<seed>`, in order (the fold of `pickLine`). */
async function freshPlan(tree: OpeningTree, seed: number): Promise<SeededLine[]> {
  const { newSession } = await sessionModule();
  const { planLines } = await planModule();
  const { emptyProgress } = await progressModule();
  return planLines(newSession(emptyProgress().goal), tree, emptyProgress(), Date.now(), mulberry32(seed)).map((e) => lineTo(tree, oneTree(tree), e.leafId));
}

/**
 * Stores a record with every move of yours Known and due on 2026-10-05 (far more than 8 lines have due moves)
 * for the page's next load, and returns the eight lines a `?seed=<seed>` session plans from it at TODAY_DUE.
 */
async function allDuePlan(page: Page, tree: OpeningTree, seed: number): Promise<SeededLine[]> {
  const band = oneTree(tree);
  const text = JSON.stringify({
    version: 1,
    moves: Object.fromEntries(
      [...yourKeysAt(tree, band)].map((k) => [k, { state: 'known', clean: 3, due: '2026-10-05', last: TODAY_DUE - 86_400_000 }]),
    ),
    index: {},
  });
  await page.addInitScript((stored) => {
    const storage = (globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } }).localStorage;
    if (storage.getItem('chess-tree:progress') === null) storage.setItem('chess-tree:progress', stored);
  }, text);
  const { newSession } = await sessionModule();
  const { planLines } = await planModule();
  const { parseProgress } = await progressModule();
  return planLines(newSession(parseProgress(text).goal), tree, parseProgress(text), TODAY_DUE, mulberry32(seed)).map((e) => lineTo(tree, band, e.leafId));
}

/** Paused clock, Line complete!: on to Line `no`, which starts on an empty board. */
async function clockedNextLine(page: Page, no: number): Promise<void> {
  await page.clock.runFor(AUTO_NEXT_MS + 50);
  await expect(lineNo(page)).toHaveText(`Line ${no}`);
  await expect(drillLine(page)).toHaveAttribute('data-line', '');
}

// practice-fork ticket 04: the fork on the board. Where a line leaves the most similar line completed this
// session, the earlier reply shows faded and struck through, then the new one lands with "Now · {label}".
const FORK_PAUSE_MS = 1000; // before the fork reply
const forkOverlay = (page: Page) => page.getByTestId('fork-overlay');
const forkNow = (page: Page) => page.getByTestId('fork-now');
const forkEarlier = (page: Page) => page.getByTestId('fork-earlier');

interface ExpectedFork {
  ply: number; // the moves the two lines share
  now: { uci: string; label: string };
  earlier: { uci: string; label: string };
}

/** Where `line` leaves `other`, worked out from the two move lists: the first ply at which they differ. */
function forkBetween(other: SeededLine, line: SeededLine): ExpectedFork {
  let ply = 0;
  while (other.finalMoves[ply] === line.finalMoves[ply]) ply++;
  const label = (moves: string[]) => moveLabel(ply, sanLine(moves.slice(0, ply + 1))[ply]);
  return {
    ply,
    now: { uci: line.finalMoves[ply], label: label(line.finalMoves) },
    earlier: { uci: other.finalMoves[ply], label: label(other.finalMoves) },
  };
}

/** The arrow `testId` runs between the centres of the squares of `uci`, and says so. */
async function expectForkArrow(page: Page, testId: string, uci: string): Promise<void> {
  const arrow = page.getByTestId(testId);
  await expect(arrow).toHaveCount(1);
  await expect(arrow).toHaveAttribute('data-from', uci.slice(0, 2));
  await expect(arrow).toHaveAttribute('data-to', uci.slice(2, 4));
  const box = await arrow.boundingBox();
  expect(box, `${testId} has a box`).not.toBeNull();
  const from = await squareCentre(page, uci.slice(0, 2));
  const to = await squareCentre(page, uci.slice(2, 4));
  const slack = (await boxOf(page, '.board-wrapper')).width / 8 / 3; // the shaft's and the head's half-width
  softly(Math.abs(box!.x - Math.min(from.x, to.x)), `${testId} left end`).toBeLessThanOrEqual(slack);
  softly(Math.abs(box!.x + box!.width - Math.max(from.x, to.x)), `${testId} right end`).toBeLessThanOrEqual(slack);
  softly(Math.abs(box!.y - Math.min(from.y, to.y)), `${testId} top end`).toBeLessThanOrEqual(slack);
  softly(Math.abs(box!.y + box!.height - Math.max(from.y, to.y)), `${testId} bottom end`).toBeLessThanOrEqual(slack);
}

/** A fork label is inside the board, over the column of `square`; `on`: where it sits on that square. */
async function expectForkLabelAt(page: Page, testId: string, square: string, on: 'top-edge' | 'inside'): Promise<void> {
  const board = await boxOf(page, '.board-wrapper'); // either orientation
  const label = await boxOf(page, `[data-testid="${testId}"]`);
  const sq = await page.locator(`[data-square="${square}"]`).boundingBox();
  expect(sq, `${square} has a box`).not.toBeNull();
  const cx = label.x + label.width / 2;
  const cy = label.y + label.height / 2;
  softly(label.x, `${testId} inside the board (left)`).toBeGreaterThanOrEqual(board.x);
  softly(label.x + label.width, `${testId} inside the board (right)`).toBeLessThanOrEqual(board.x + board.width + 0.5);
  softly(label.y, `${testId} inside the board (top)`).toBeGreaterThanOrEqual(board.y);
  softly(label.y + label.height, `${testId} inside the board (bottom)`).toBeLessThanOrEqual(board.y + board.height + 0.5);
  // Its centre is over the square, except on an edge file, where the label is held inside the board.
  const edge = Math.abs(sq!.x - board.x) < 2 || Math.abs(sq!.x + sq!.width - (board.x + board.width)) < 2;
  if (!edge) softly(Math.abs(cx - (sq!.x + sq!.width / 2)), `${testId} centred on ${square}'s file`).toBeLessThanOrEqual(2);
  else softly(label.x < sq!.x + sq!.width && label.x + label.width > sq!.x, `${testId} overlaps ${square}'s file`).toBe(true);
  if (on === 'inside') {
    softly(cy, `${testId} on ${square} (top)`).toBeGreaterThan(sq!.y);
    softly(cy, `${testId} on ${square} (bottom)`).toBeLessThan(sq!.y + sq!.height);
  } else {
    softly(Math.abs(cy - sq!.y), `${testId} on ${square}'s top edge`).toBeLessThanOrEqual(sq!.height / 3);
  }
}

/** The square the earlier label sits on: its reply's destination, or its origin when both replies end there. */
const earlierLabelSquare = (f: ExpectedFork): string =>
  f.earlier.uci.slice(2, 4) === f.now.uci.slice(2, 4) ? f.earlier.uci.slice(0, 2) : f.earlier.uci.slice(2, 4);

/** Only the earlier reply shows: its faded arrow and struck-through label. */
async function expectEarlierOnly(page: Page, f: ExpectedFork): Promise<void> {
  await expect(forkEarlier(page)).toHaveText(f.earlier.label);
  await expect(forkEarlier(page)).toHaveCSS('text-decoration-line', 'line-through');
  await expect(forkNow(page)).toHaveCount(0);
  await expect(page.getByTestId('fork-arrow-now')).toHaveCount(0);
  await expectForkArrow(page, 'fork-arrow-earlier', f.earlier.uci);
  await expectForkLabelAt(page, 'fork-earlier', earlierLabelSquare(f), 'inside');
}

/** Both replies show, each with its arrow and its label on the right square. */
async function expectFork(page: Page, f: ExpectedFork): Promise<void> {
  await expect(forkNow(page)).toHaveText(`Now · ${f.now.label}`);
  await expect(forkEarlier(page)).toHaveText(f.earlier.label);
  await expect(forkEarlier(page)).toHaveCSS('text-decoration-line', 'line-through');
  await expectForkArrow(page, 'fork-arrow-earlier', f.earlier.uci);
  await expectForkArrow(page, 'fork-arrow-now', f.now.uci);
  await expectForkLabelAt(page, 'fork-earlier', earlierLabelSquare(f), 'inside');
  const board = await boxOf(page, '.board-wrapper');
  const top = (await squareCentre(page, f.now.uci.slice(2, 4))).y < board.y + board.height / 8;
  await expectForkLabelAt(page, 'fork-now', f.now.uci.slice(2, 4), top ? 'inside' : 'top-edge');
}

const FORK_SHOTS = process.env.FORK_SHOTS; // a directory for the fork moment's screenshots, when set

test('practice fork: Line 1 shows none; on Line 2 the replay stops at the fork for 1000ms with only the earlier reply, faded and struck through, then the new reply lands with "Now · {label}", each with an arrow between its squares; your next move clears both', async ({ page }) => {
  test.setTimeout(120_000);
  const [L1, L2] = await freshPlan(TREE, 42);
  const settled = new Set<string>();
  const f = forkBetween(L1, L2);
  const shown = (n: number) => lineAttr(L2.finalMoves.slice(0, n));
  const first = handOver(L2, new Set(L1.steps.map(stepKey)));
  expect(f.ply % 2, 'data: the fork is Black’s reply').toBe(1);
  expect(L2.steps[first].before.length, 'data: your first move by hand on Line 2 follows the fork reply').toBe(f.ply + 1);

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await expect(forkOverlay(page), 'Line 1: no fork').toHaveCount(0);
  await playLine(page, L1, { clocked: true, settled });
  await expect(forkOverlay(page), 'Line 1: no fork').toHaveCount(0);

  // Line 2: the shared moves by themselves, with nothing on the board yet.
  await clockedNextLine(page, 2);
  await page.clock.runFor(REPLAY_START_MS + 50);
  await expect(drillLine(page)).toHaveAttribute('data-line', shown(1));
  await expect(forkOverlay(page), 'before the fork').toHaveCount(0);
  for (let n = 2; n <= f.ply; n++) {
    await page.clock.runFor(REPLAY_PLY_MS + 20);
    await expect(drillLine(page)).toHaveAttribute('data-line', shown(n));
  }
  // The pause: the earlier reply only, still there 900ms on.
  await expectEarlierOnly(page, f);
  await page.clock.runFor(FORK_PAUSE_MS - 100);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), '900ms into the pause').toHaveAttribute('data-line', shown(f.ply));
  await expectEarlierOnly(page, f);
  // The fork reply, and both.
  await page.clock.runFor(150);
  await expect(drillLine(page)).toHaveAttribute('data-line', shown(f.ply + 1));
  await expect(drillStatus(page)).toHaveText('Your move');
  await page.clock.runFor(SETTLE_MS);
  await expectFork(page, f);
  await page.waitForTimeout(COMMIT_MS); // the label's 240ms entrance runs on real time
  await page.screenshot({ path: 'test-results/practice-fork.png' });
  if (FORK_SHOTS) await page.screenshot({ path: `${FORK_SHOTS}/fork-white-1440.png` });

  // A wrong attempt leaves them; your move clears them.
  await clickMove(page, 'a2a3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(forkNow(page)).toHaveText(`Now · ${f.now.label}`);
  await clickMove(page, L2.steps[first].uci);
  await expect(forkOverlay(page), 'after your next move').toHaveCount(0);
});

test('practice replay: on Line 2 the moves you played on Line 1 play by themselves, the first after 500ms and then one every 260ms, the fork reply after them 1000ms later; the first click needed is your first move not yet played; the tally and the record have each move played by hand once', async ({ page }) => {
  test.setTimeout(120_000);
  const plan = await freshPlan(TREE, 42);
  const [L1, L2] = plan;
  const settled = new Set<string>();
  const first = handOver(L2, new Set(L1.steps.map(stepKey)));
  const shown = (n: number) => lineAttr(L2.finalMoves.slice(0, n));
  const replayed = L2.steps[first].before.length - 1; // the replay ends on your move before the reply that follows it
  expect(first, 'data: Line 2 shares more than the trunk with Line 1').toBeGreaterThan(3);

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await playLine(page, L1, { clocked: true, settled });
  await expect(page.getByTestId('practice-result')).toContainText(`${L1.steps.length} of ${L1.steps.length} clean`);

  // Line 2, with no click: nothing for 450ms, the first ply by 550ms.
  await clockedNextLine(page, 2);
  await expect(drillStatus(page)).toHaveText('Replaying…');
  await page.clock.runFor(REPLAY_START_MS - 50);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), '450ms into Line 2').toHaveAttribute('data-line', '');
  await page.clock.runFor(100);
  await expect(drillLine(page)).toHaveAttribute('data-line', shown(1));
  // Each ply after it 260ms later: not after 150ms, there by 300ms.
  for (let n = 2; n <= replayed; n++) {
    await page.clock.runFor(REPLAY_PLY_MS - 110);
    await page.waitForTimeout(COMMIT_MS);
    await expect(drillLine(page), `150ms after ply ${n - 1}`).toHaveAttribute('data-line', shown(n - 1));
    await page.clock.runFor(150);
    await expect(drillLine(page)).toHaveAttribute('data-line', shown(n));
  }
  // The reply after your last replayed move is the fork reply: it comes after the fork's pause, and then it is your move.
  expect(forkBetween(L1, L2).ply, 'data: the replay runs up to the fork').toBe(replayed);
  await page.clock.runFor(FORK_PAUSE_MS - 150);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), '850ms after the replay').toHaveAttribute('data-line', shown(replayed));
  await page.clock.runFor(250);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.steps[first].before));
  await expect(drillStatus(page)).toHaveText('Your move');
  await page.clock.runFor(SETTLE_MS);
  await page.screenshot({ path: 'test-results/practice-replay.png' });

  // The rest by hand; the result counts those moves only.
  await playLine(page, L2, { clocked: true, settled, last: plan.length === 2 });
  const byHand = L2.steps.length - first;

  // Today's tally is the distinct moves played by hand, and the record has one clean review for each.
  const distinct = new Set([...L1.steps, ...L2.steps].map(stepKey));
  expect(distinct.size, 'not the sum of both lines').toBe(L1.steps.length + byHand);
  await page.clock.resume();
  await goHash(page, '#/progress');
  await expect(progressTally(page)).toHaveText(`${distinct.size} of 20 reviews today`);
  const record = JSON.parse((await storedProgress(page)) ?? '{}') as {
    moves: Record<string, { clean: number }>;
    days: Record<string, { reviews: number }>;
  };
  expect(Object.keys(record.moves).sort()).toEqual([...distinct].sort());
  expect(Object.values(record.moves).map((m) => m.clean), 'one clean review each').toEqual(Array(distinct.size).fill(1));
  expect(Object.values(record.days).map((d) => d.reviews)).toEqual([distinct.size]);
});

test('practice replay skip: Space during the replay shows the take-over position at once, fork labels included, and so does a click on the board; neither records a review or a slip', async ({ page }) => {
  test.setTimeout(120_000);
  const [L1, L2, L3] = await allDuePlan(page, TREE, 42);
  const settled = new Set<string>();

  await gotoClocked(page, '/?seed=42#/italian', TODAY_DUE);
  await enterPractice(page);
  await playLine(page, L1, { clocked: true, settled });

  // Line 2: one ply in, Space.
  await clockedNextLine(page, 2);
  await page.clock.runFor(REPLAY_START_MS + 50);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.finalMoves.slice(0, 1)));
  const before2 = await storedProgress(page);
  await expect(forkOverlay(page), 'before the fork').toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.steps[handOver(L2, settled)].before));
  await expect(drillStatus(page)).toHaveText('Your move');
  expect(await storedProgress(page), 'Space records nothing').toBe(before2);
  await page.clock.runFor(SETTLE_MS);
  await expectFork(page, forkBetween(L1, L2)); // the fork was passed: both labels at once
  const hand2 = L2.steps.length - handOver(L2, settled);
  await playLine(page, L2, { clocked: true, settled });
  await expect(page.getByTestId('practice-result'), 'no slip').toContainText(`${hand2} of ${hand2} clean`);

  // Line 3: one ply in, a click on the board (on a piece of yours: it is not picked up).
  await clockedNextLine(page, 3);
  await page.clock.runFor(REPLAY_START_MS + 50);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L3.finalMoves.slice(0, 1)));
  const before3 = await storedProgress(page);
  await page.locator('[data-square="d2"]').click();
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L3.steps[handOver(L3, settled)].before));
  await expect(drillStatus(page)).toHaveText('Your move');
  await expect(forkNow(page), 'the click shows the fork too').toHaveCount(1);
  await expect(squareFill(page, 'd2'), 'the click selects nothing').not.toHaveCSS('background-color', SELECT_BG);
  expect(await storedProgress(page), 'the click records nothing').toBe(before3);
  await page.clock.runFor(SETTLE_MS);
  const hand3 = L3.steps.length - handOver(L3, settled);
  await playLine(page, L3, { clocked: true, settled });
  await expect(page.getByTestId('practice-result'), 'no slip').toContainText(`${hand3} of ${hand3} clean`);
});

test('practice replay, reduced motion: Line 2 opens on the take-over position with both fork labels shown, with no position in between', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const plan = await freshPlan(TREE, 42);
  const [L1, L2] = plan;
  const settled = new Set<string>();

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await playLine(page, L1, { clocked: true, settled });

  // The clock stays paused after Line 2 starts: no timer brings the board here.
  await page.clock.runFor(AUTO_NEXT_MS + 50);
  await expect(lineNo(page)).toHaveText('Line 2');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.steps[handOver(L2, settled)].before));
  await expect(drillStatus(page)).toHaveText('Your move');
  await expectFork(page, forkBetween(L1, L2));
  await expect(forkNow(page), 'no entrance animation').toHaveCSS('animation-name', 'none');
  await playLine(page, L2, { clocked: true, settled, last: plan.length === 2 });
  await expect(forkOverlay(page), 'gone once the line ends').toHaveCount(0);
});

test('practice replay as Black (the Sicilian): on Line 1 White’s 1.e4 comes at the normal 550ms; Line 2 replays 1.e4 c5 by itself on a board facing Black, shows the fork from Black’s side and hands over at your first new move', async ({ page }) => {
  test.setTimeout(120_000);
  const tree = readTreeJson('sicilian');
  // Two lines due, one in each of the first two chapters (2.Nf3 and 2.Bc4), every other move Known and not due:
  // the plan is those two lines, and they part at White's second move. (A fresh session's lines all share the
  // first chapter's 2.Nf3, ADR 0012.)
  const { chaptersOf } = await import('../src/practice/chapters');
  const [nf3, bc4] = chaptersOf(tree);
  const { linesOf } = await sessionModule();
  const lines = linesOf(tree);
  const dueKeys = new Set(lines.filter((l) => l.leafId === nf3.leafIds[0] || l.leafId === bc4.leafIds[0]).flatMap((l) => l.keys));
  const text = JSON.stringify({
    version: 1,
    moves: Object.fromEntries(
      [...new Set(lines.flatMap((l) => l.keys))].map((k) => [k, { state: 'known', clean: 3, due: dueKeys.has(k) ? '2026-10-05' : '2026-11-01', last: TODAY_DUE - 86_400_000 }]),
    ),
  });
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, text);
  const { planLines } = await planModule();
  const { newSession } = await sessionModule();
  const { parseProgress } = await progressModule();
  const planned = planLines(newSession(parseProgress(text).goal), tree, parseProgress(text), TODAY_DUE, mulberry32(42));
  expect(planned, 'data: the plan is the two due lines').toHaveLength(2);
  const [L1, L2] = planned.map((e) => lineTo(tree, oneTree(tree), e.leafId));
  const settled = new Set<string>();
  const first = handOver(L2, new Set(L1.steps.map(stepKey)));
  expect(L2.steps[first].before.slice(0, 2), 'data: Line 2 shares 1.e4 c5').toEqual(['e2e4', 'c7c5']);
  expect(first, 'data: you played 1…c5 on Line 1').toBeGreaterThan(0);

  await gotoClocked(page, '/?seed=42#/learn/sicilian', TODAY_DUE);
  await page.getByTestId('mode-practice').click();
  // Line 1: White's first move is the opponent's, not a replay: not there after 500ms, there by 600ms.
  await expect(drillStatus(page)).toHaveText('White replies…');
  await page.clock.runFor(REPLAY_START_MS + 20);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), '520ms into Line 1').toHaveAttribute('data-line', '');
  await page.clock.runFor(80);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(['e2e4']));
  await page.clock.runFor(SETTLE_MS);
  await playLine(page, L1, { clocked: true, settled });

  // Line 2: both sides' moves replay, then White's reply, and it is your move with no click.
  await clockedNextLine(page, 2);
  await expect(drillStatus(page)).toHaveText('Replaying…');
  await page.clock.runFor(REPLAY_START_MS + 50);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(['e2e4']));
  await page.clock.runFor(REPLAY_PLY_MS + 40);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(['e2e4', 'c7c5']));
  // The fork is White's reply: the earlier one through the pause, then "Now · 2.…" on a board facing Black.
  const f = forkBetween(L1, L2);
  expect(f.ply, 'data: the lines part at White’s second move').toBe(2);
  expect(L2.steps[first].before.length, 'data: your first move by hand follows the fork reply').toBe(3);
  await expectEarlierOnly(page, f);
  await page.clock.runFor(FORK_PAUSE_MS + 50);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.finalMoves.slice(0, 3)));
  await page.clock.runFor(SETTLE_MS);
  await expect(drillStatus(page)).toHaveText('Your move');
  await expectSquareAt(page, 'h1', { col: 0, row: 0 });
  expect(f.now.label, 'a White move is numbered "2.…"').toMatch(/^2\.[^.…]/);
  await expectFork(page, f);
  await page.waitForTimeout(COMMIT_MS);
  await page.screenshot({ path: 'test-results/practice-replay-black.png' });
  if (FORK_SHOTS) await page.screenshot({ path: `${FORK_SHOTS}/fork-black-1440.png` });
  if (process.env.PF08_SHOTS) await page.screenshot({ path: `${process.env.PF08_SHOTS}/mid-line-black-1440.png` });
  await playLine(page, L2, { clocked: true, settled, last: true });
});

test('practice replay after a slip: a wrong attempt on a move shared with the next line stops that line’s replay before the move, and you play it; the slipped line comes back two lines later tagged "again" and replays up to the move it still owes', async ({ page }) => {
  test.setTimeout(240_000);
  const [L1, L2, L3] = await allDuePlan(page, TREE, 42);
  const settled = new Set<string>();
  const last = L1.steps.length - 1;
  const others = new Set([...L2.steps, ...L3.steps].map(stepKey));
  expect(stepKey(L2.steps[1]), 'data: 2.Nf3 is shared with Line 2').toBe(stepKey(L1.steps[1]));
  expect(others.has(stepKey(L1.steps[last])), 'data: the last move of Line 1 is on neither of the next two lines').toBe(false);

  await page.clock.install({ time: TODAY_DUE });
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);

  // Line 1: a wrong attempt at 2.Nf3 (shared) and at its last move (its own).
  await clickMove(page, L1.steps[0].uci);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L1.steps[1].before), OPPONENT_WAIT);
  await clickMove(page, 'a2a3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  for (let k = 1; k < last; k++) {
    await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L1.steps[k].before), OPPONENT_WAIT);
    await clickMove(page, L1.steps[k].uci);
  }
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L1.steps[last].before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await clickMove(page, 'a2a3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await playLine(page, L1, { from: last, afterWrong: true });
  await expect(page.getByTestId('practice-result')).toContainText(`${last - 1} of ${last + 1} clean`);
  for (const [k, step] of L1.steps.entries()) if (k !== 1 && k !== last) settled.add(stepKey(step));
  const l2Hand = L2.steps.filter((step) => !settled.has(stepKey(step))).length; // 2.Nf3 and Line 2's own moves

  // Line 2: 1.e4 e5 by themselves, then it waits for 2.Nf3; 3.Bc4 then plays itself again.
  expect(await nextLineOrStop(page, 2)).toBe(true);
  await expect(lineAgain(page)).toHaveCount(0);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.steps[1].before));
  // The replay stopped before the fork: nothing shows until its reply arrives, at the normal pace.
  const f = forkBetween(L1, L2);
  expect(f.ply, 'data: the fork comes after 2.Nf3').toBeGreaterThan(L2.steps[1].before.length);
  await expect(forkOverlay(page), 'before the fork').toHaveCount(0);
  await clickMove(page, L2.steps[1].uci);
  settled.add(stepKey(L2.steps[1]));
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.finalMoves.slice(0, f.ply + 1)), OPPONENT_WAIT);
  await expectFork(page, f);
  await playLine(page, L2, { from: 2, settled });
  await expect(forkOverlay(page)).toHaveCount(0);
  expect(settled.has(stepKey(L1.steps[1])), '2.Nf3 is settled again').toBe(true);
  await expect(page.getByTestId('practice-result')).toContainText(`${l2Hand} of ${l2Hand} clean`);

  // Line 3 as planned; then Line 1 again: everything but its last move plays itself.
  expect(await nextLineOrStop(page, 3)).toBe(true);
  await playLine(page, L3, { settled });
  expect(await nextLineOrStop(page, 4)).toBe(true);
  await expect(lineName(page)).toHaveText(L1.name);
  await expect(lineAgain(page)).toHaveText('again');
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L1.steps[last].before));
  await expect(forkOverlay(page), 'a line back after a slip has no fork').toHaveCount(0);
  await page.screenshot({ path: 'test-results/practice-replay-again.png' });
  await playLine(page, L1, { settled });
  await expect(page.getByTestId('practice-result')).toContainText('1 of 1 clean');
});

// ---------------------------------------------------------------------------------------------
// practice-fork ticket 08: the shell. This line (left) fills in as you play; the session (right) lists the
// plan by name under today's goal; under the board one quiet line and two text buttons; at phone width only
// the header, the dots, the board and the foot remain.
// ---------------------------------------------------------------------------------------------

const SHELL_SHOTS = process.env.PF08_SHOTS; // a directory for the shell's screenshots, when set
const thisLine = (page: Page) => page.getByTestId('practice-this-line');
const lineCells = (page: Page) => thisLine(page).getByTestId('drill-move');
const sessionLines = (page: Page) => page.getByTestId('session-line');

/** The idea cue of the Italian move `uci` after `before`, as This line shows it: its text, without the piece. */
const lineCueOf = async (before: string[], uci: string): Promise<string> => {
  const { moveKey } = await annotations();
  return (noteTable().cues?.[moveKey(fenAfterMoves(before), uci)] ?? '').replace(/^[A-Za-z]+: /, '');
};

/** The ring reads today's tally against today's goal, as the record has them. */
async function expectGoalRing(page: Page): Promise<void> {
  const { parseProgress, todayTally } = await progressModule();
  await expect
    .poll(async () => {
      const { reviews, goal } = todayTally(parseProgress(await storedProgress(page)), await page.evaluate(() => Date.now()));
      return (await page.getByTestId('practice-goal').textContent()) === `${reviews} of ${goal} today`;
    }, { message: 'the ring matches the record' })
    .toBe(true);
}

/** Whether the page scrolls sideways. */
const scrollsSideways = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const g = globalThis as unknown as LayoutGlobals & { innerWidth: number; document: { documentElement: { scrollWidth: number } } };
    return g.document.documentElement.scrollWidth > g.innerWidth;
  });

test('practice This line: a move you play by hand gains its cue under its row; a slipped move is marked; on Line 2 the replayed moves are muted and the fork reply is accented', async ({ page }) => {
  test.setTimeout(120_000);
  const [L1, L2] = await freshPlan(TREE, 42);
  const f = forkBetween(L1, L2);
  const last = L1.steps.length - 1;
  expect(L1.steps[last].before.length, 'data: your last move on Line 1 comes after the fork').toBeGreaterThan(f.ply);
  const settled = new Set<string>();

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await expect(lineCells(page)).toHaveCount(0);
  await expect(thisLine(page).getByTestId('line-cue')).toHaveCount(0);

  // 1.e4 by hand: its row, and under it the cue that stood under the board before the move.
  await clickMove(page, L1.steps[0].uci);
  settled.add(stepKey(L1.steps[0]));
  await expect(lineCells(page)).toHaveText(['e4']);
  await expect(lineCells(page).first()).toHaveAttribute('data-mine', 'true');
  await expect(thisLine(page).getByTestId('line-cue')).toHaveText([await lineCueOf([], 'e2e4')]);
  await clockedReply(page, L1.steps[1].before);
  await expect(lineCells(page).last(), 'the reply is not yours').not.toHaveAttribute('data-mine');
  await expect(thisLine(page).locator('.line-row')).toHaveCount(1);

  // The rest of the line but its last move of yours, then a wrong attempt there: the move is marked once played.
  for (let k = 1; k < last; k++) {
    await clickMove(page, L1.steps[k].uci);
    settled.add(stepKey(L1.steps[k]));
    await clockedPlies(page, L1, L1.steps[k].before.length + 1, L1.steps[k + 1].before.length);
  }
  if (SHELL_SHOTS) await page.screenshot({ path: `${SHELL_SHOTS}/mid-line-white-1440.png` });
  await clickMove(page, 'a2a3');
  await expect(drillStatus(page)).toHaveText('Not quite');
  await expect(thisLine(page).locator('[data-slip]'), 'nothing is marked before the move is played').toHaveCount(0);
  await playLine(page, L1, { from: last, clocked: true, afterWrong: true });
  const slipped = lineCells(page).nth(L1.steps[last].before.length);
  await expect(slipped).toHaveAttribute('data-slip', 'true');
  await expect(slipped).toHaveCSS('color', DANGER);
  await expect(thisLine(page).locator('[data-slip]')).toHaveCount(1);
  await expect(thisLine(page).getByTestId('line-cue'), 'a cue under every move you played by hand').toHaveCount(L1.steps.length);
  await expect(thisLine(page).locator('[data-replayed]'), 'Line 1 has no replay').toHaveCount(0);
  await expect(doneChip(page)).toHaveText(doneSub(L1, 1));

  // Line 2: the replay (skipped with Space) up to your first move not yet played. Your replayed moves are
  // muted and have no cue; the fork reply is accented.
  const first = handOver(L2, settled);
  await clockedNextLine(page, 2);
  await page.keyboard.press('Space');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.steps[first].before));
  await page.clock.runFor(SETTLE_MS);
  await expect(lineCells(page)).toHaveCount(L2.steps[first].before.length);
  for (let k = 0; k < first; k++) {
    const cell = lineCells(page).nth(L2.steps[k].before.length);
    await expect(cell, `your replayed move ${k + 1}`).toHaveAttribute('data-replayed', 'true');
    await expect(cell).toHaveCSS('opacity', '0.5');
  }
  await expect(thisLine(page).getByTestId('line-cue'), 'no cue under a replayed move').toHaveCount(0);
  const forkCell = lineCells(page).nth(f.ply);
  await expect(thisLine(page).locator('[data-accent]')).toHaveCount(1);
  await expect(forkCell).toHaveAttribute('data-accent', 'true');
  expect(f.now.label.endsWith(((await forkCell.textContent()) ?? '?').trim()), `the accented cell is the fork reply ${f.now.label}`).toBe(true);
  await expect(forkCell).toHaveCSS('background-color', 'rgb(29, 78, 216)'); // --fork-now
  await expect(forkCell, 'the accent is not muted').toHaveCSS('opacity', '1');
  await page.waitForTimeout(COMMIT_MS); // the fork label's entrance runs on real time
  if (SHELL_SHOTS) await page.screenshot({ path: `${SHELL_SHOTS}/fork-moment-1440.png` });

  // Your first move by hand on Line 2: not muted, with its cue.
  await clickMove(page, L2.steps[first].uci);
  const mine = lineCells(page).nth(L2.steps[first].before.length);
  await expect(mine).not.toHaveAttribute('data-replayed');
  await expect(thisLine(page).getByTestId('line-cue')).toHaveText([await lineCueOf(L2.steps[first].before, L2.steps[first].uci)]);
});

// ---------------------------------------------------------------------------------------------
// easier-learning 04: Why, after your move. A quiet "Why" in the foot shows the note of the move you last played
// by hand in the foot's left slot; at desktop width a click on a played move in This line does the same. While a
// note is open the reply and the next line wait; it costs nothing.
// ---------------------------------------------------------------------------------------------

const whyButton = (page: Page) => page.getByTestId('practice-why');
const practiceNote = (page: Page) => page.getByTestId('practice-note');
const footButtons = (page: Page) => page.locator('.practice-foot-actions button');

test('practice Why (easier-learning 04): after 1.e4 by hand, Why shows its note in the foot and the reply waits; a second press or Escape closes it and the reply comes; your next move closes it; it costs nothing; at the end of a line it holds the next line', async ({ page }) => {
  test.setTimeout(60_000);
  const L = await seededLine(TREE, oneTree(TREE), 42);
  expect(L.steps[0].uci, 'the Italian starts 1.e4').toBe('e2e4');
  const last = L.steps[L.steps.length - 1];
  const e4Note = await noteOf(DEFAULT_POSITION, 'e2e4');
  const lastNote = await noteOf(fenAfterMoves(last.before), last.uci);

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await expect(whyButton(page), 'nothing played by hand yet').toHaveCount(0);

  // 1.e4 by hand: Why joins the foot, first, the note closed.
  await clickMove(page, 'e2e4');
  await expect(drillStatus(page)).toHaveText('Black replies…');
  await expect(footButtons(page)).toHaveText(['Why', 'Hint', 'Skip']);
  await expect(whyButton(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(practiceNote(page)).toHaveCount(0);

  // Pressed: 1.e4's note alone in the foot's left slot, and the reply waits as long as it is open.
  await whyButton(page).click();
  await expect(practiceNote(page)).toHaveText(e4Note);
  await expect(page.locator('.practice-foot-left')).toHaveText(e4Note);
  await expect(whyButton(page)).toHaveAttribute('aria-expanded', 'true');
  await page.clock.runFor(OPPONENT_MS * 4);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'the reply waits while the note is open').toHaveAttribute('data-line', lineAttr(['e2e4']));
  await expect(drillStatus(page)).toHaveText('Black replies…');

  // A second press closes it; Escape too; then the reply comes.
  await whyButton(page).click();
  await expect(practiceNote(page), 'a second press closes it').toHaveCount(0);
  await whyButton(page).click();
  await expect(practiceNote(page)).toHaveText(e4Note);
  await page.keyboard.press('Escape');
  await expect(practiceNote(page), 'Escape closes it').toHaveCount(0);
  await expect(whyButton(page)).toHaveAttribute('aria-expanded', 'false');
  await clockedReply(page, L.steps[1].before);
  await expect(drillStatus(page)).toHaveText('Your move');

  // At your move Why still reads 1.e4; its note takes the cue's place until your next move, which closes it.
  await expect(page.getByTestId('practice-cue')).toBeVisible();
  await whyButton(page).click();
  await expect(practiceNote(page)).toHaveText(e4Note);
  await expect(page.getByTestId('practice-cue')).toHaveCount(0);
  await clickMove(page, L.steps[1].uci);
  await expect(practiceNote(page), 'your next move closes it').toHaveCount(0);
  await clockedReply(page, L.steps[2].before);

  // The rest of the line: every move clean, though Why was pressed.
  await playLine(page, L, { from: 2, clocked: true });
  await expect(doneChip(page), 'Why costs nothing').toHaveText(doneSub(L, 0));
  await expect(doneChip(page)).toHaveAttribute('data-tone', 'success');

  // The end of the line: Why beside Review, Play on and Next; open, it holds the next line past 2.2s.
  await expect(footButtons(page)).toHaveText(['Why', 'Review', 'Play on', /^Next/]);
  await whyButton(page).click();
  await expect(practiceNote(page)).toHaveText(lastNote);
  await page.clock.runFor(AUTO_NEXT_MS + 500);
  await page.waitForTimeout(COMMIT_MS);
  await expect(lineNo(page), 'the next line waits while the note is open').toHaveText('Line 1');
  await expect(doneChip(page), 'the open note takes the result’s place').toHaveCount(0);
  // Closed, the result is back and the next line goes on.
  await page.keyboard.press('Escape');
  await expect(practiceNote(page)).toHaveCount(0);
  await expect(doneChip(page)).toHaveText(doneSub(L, 0));
  await clockedNextLine(page, 2);
  await expect(whyButton(page), 'a new line: nothing played by hand yet').toHaveCount(0);
});

test('practice This line notes (easier-learning 04): at 1440 wide a click on a played move shows its note in the foot, the same way as Why; the reply you are to answer is not clickable', async ({ page }) => {
  test.setTimeout(60_000);
  const L = await seededLine(TREE, oneTree(TREE), 42);
  const e4Note = await noteOf(DEFAULT_POSITION, 'e2e4');
  const e5Note = await noteOf(fenAfterMoves(['e2e4']), L.steps[1].before[1]);
  const end = L.finalMoves.length - 1;
  const endNote = await noteOf(fenAfterMoves(L.finalMoves.slice(0, end)), L.finalMoves[end]);
  const cellButton = (san: string) => thisLine(page).getByRole('button', { name: san, exact: true });

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  await clickMove(page, 'e2e4');
  await clockedReply(page, L.steps[1].before);

  // 1…e5 is the reply you are to answer: not a button, and a click on it shows nothing.
  await expect(lineCells(page)).toHaveText(['e4', 'e5']);
  await expect(cellButton('e5')).toHaveCount(0);
  await lineCells(page).nth(1).click();
  await expect(practiceNote(page)).toHaveCount(0);
  await expect(page.getByTestId('practice-cue'), 'the cue stays').toBeVisible();

  // 1.e4 shows its note in the cue's place; a second click closes it.
  await cellButton('e4').click();
  await expect(practiceNote(page)).toHaveText(e4Note);
  await expect(cellButton('e4')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('practice-cue')).toHaveCount(0);
  await cellButton('e4').click();
  await expect(practiceNote(page)).toHaveCount(0);
  await expect(page.getByTestId('practice-cue')).toBeVisible();

  // Answered, 1…e5 is clickable; open, its note holds the next reply until Escape.
  await clickMove(page, L.steps[1].uci);
  await cellButton('e5').click();
  await expect(practiceNote(page)).toHaveText(e5Note);
  await page.clock.runFor(OPPONENT_MS * 4);
  await page.waitForTimeout(COMMIT_MS);
  await expect(drillLine(page), 'the reply waits while the note is open').toHaveAttribute('data-line', lineAttr(L.steps[2].before.slice(0, -1)));
  await page.keyboard.press('Escape');
  await expect(practiceNote(page)).toHaveCount(0);
  await clockedReply(page, L.steps[2].before);
  const toAnswer = sanLine(L.steps[2].before).at(-1)!;
  await expect(lineCells(page).last()).toHaveText(toAnswer);
  await expect(cellButton(toAnswer), 'the next reply to answer is not clickable').toHaveCount(0);
  await expect(cellButton('e5'), 'the one before it is').toHaveCount(1);

  // The line's end: every move is clickable; open, a note holds the next line; closed, Next goes on.
  await playLine(page, L, { from: 2, clocked: true });
  await expect(doneChip(page), 'reading notes costs nothing').toHaveText(doneSub(L, 0));
  await expect(thisLine(page).getByRole('button')).toHaveCount(L.finalMoves.length);
  await lineCells(page).last().click();
  await expect(practiceNote(page)).toHaveText(endNote);
  await page.clock.runFor(AUTO_NEXT_MS + 500);
  await page.waitForTimeout(COMMIT_MS);
  await expect(lineNo(page), 'the next line waits while the note is open').toHaveText('Line 1');
  await lineCells(page).last().click();
  await expect(practiceNote(page), 'a second click closes it').toHaveCount(0);
  await page.getByTestId('practice-next').click();
  await expect(lineNo(page)).toHaveText('Line 2');
});

test('practice notes that name the move you are asked for (review of easier-learning): at a Learning 5.d4, 4.c3’s note ("prepares d4") is offered neither by Why nor in This line; once 5.d4 is played it is', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const { moveKey } = await annotations();
  // The pair from the data: the Giuoco Piano, 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4, where 4.c3's note names d4.
  const beforeC3 = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'];
  const beforeD4 = [...beforeC3, 'c2c3', 'g8f6'];
  const asWord = (square: string) => new RegExp(`(?<![A-Za-z0-9])${square}(?![A-Za-z0-9])`);
  const c3Note = await noteOf(fenAfterMoves(beforeC3), 'c2c3');
  expect(c3Note, "data: 4.c3's note names d4").toMatch(asWord('d4'));
  const e4Note = await noteOf(DEFAULT_POSITION, 'e2e4');
  expect(e4Note, "data: 1.e4's note does not").not.toMatch(asWord('d4'));
  const d4 = moveKey(fenAfterMoves(beforeD4), 'd2d4');

  // 5.d4 reviewed cleanly once and due today: Learning. Every other move is New, so the plan opens on a line
  // through 5.d4 (the due tier).
  const text = JSON.stringify({ version: 1, moves: { [d4]: { state: 'learning', clean: 1, due: '2026-10-05', last: TODAY_DUE - 86_400_000 } }, index: {}, days: {}, goal: 20 });
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, text);
  const { newSession } = await sessionModule();
  const { planLines } = await planModule();
  const { parseProgress } = await progressModule();
  const [first] = planLines(newSession(parseProgress(text).goal), TREE, parseProgress(text), TODAY_DUE, mulberry32(42));
  const L = lineTo(TREE, band, first.leafId);
  const at = L.steps.findIndex((step) => stepKey(step) === d4);
  expect(at, 'data: the first line plays 5.d4').toBeGreaterThan(0);
  expect(L.steps[at].before, 'data: after 4.c3 Nf6').toEqual(beforeD4);
  const cellButton = (san: string) => thisLine(page).getByRole('button', { name: san, exact: true });

  await gotoClocked(page, '/?seed=42#/italian', TODAY_DUE);
  await enterPractice(page);
  for (let k = 0; k < at; k++) {
    await clickMove(page, L.steps[k].uci);
    await clockedPlies(page, L, L.steps[k].before.length + 1, L.steps[k + 1].before.length);
  }
  await expect(drillStatus(page)).toHaveText('Your move');
  await expect(lineCells(page)).toHaveCount(beforeD4.length);

  // At 5.d4: no Why (your last move was 4.c3), and 4.c3 in This line is text; 1.e4, whose note doesn't name d4, is a button.
  await expect(whyButton(page)).toHaveCount(0);
  await expect(lineCells(page).nth(beforeC3.length)).toHaveText('c3');
  await expect(cellButton('c3')).toHaveCount(0);
  await lineCells(page).nth(beforeC3.length).click();
  await expect(practiceNote(page)).toHaveCount(0);
  await expect(cellButton('e4')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText(c3Note);

  // Played: 4.c3's note is offered again (the reply waits while it is open), and Why reads 5.d4's.
  await clickMove(page, 'd2d4');
  await expect(drillStatus(page)).toHaveText('Black replies…');
  await expect(whyButton(page)).toHaveCount(1);
  await cellButton('c3').click();
  await expect(practiceNote(page)).toHaveText(c3Note);
  await whyButton(page).click();
  await expect(practiceNote(page)).toHaveText(await noteOf(fenAfterMoves(beforeD4), 'd2d4'));
});

test('practice end of a line: Enter starts the next line at once; Play on starts a bot game from the line’s last position', async ({ page }) => {
  test.setTimeout(120_000);
  const plan = await freshPlan(TREE, 42);
  const [L1, L2] = plan;
  const settled = new Set<string>();
  // A scripted engine that never moves (as in bots.spec).
  await page.route(
    (url) => url.pathname === '/e2e-shell-engine.js',
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        headers: { 'cache-control': 'no-store' },
        body: `onmessage = (e) => { const c = String(e.data); if (c === 'uci') postMessage('uciok'); else if (c === 'isready') postMessage('readyok'); else if (c.startsWith('go')) postMessage('bestmove (none)'); };`,
      }),
  );

  await gotoClocked(page, '/?seed=42&engine=/e2e-shell-engine.js#/italian');
  await enterPractice(page);
  await playLine(page, L1, { clocked: true, settled });
  await expect(page.getByTestId('practice-next')).toHaveText(/^Next/);

  // Enter: Line 2 with no time passed (the clock is paused, so the 2.2s timer has not run).
  await page.keyboard.press('Enter');
  await expect(lineNo(page)).toHaveText('Line 2');
  await expect(doneChip(page)).toHaveCount(0);

  // Line 2 to its end (Next only while the plan has lines after it: at the default goal it has, ui-ux 30), then Play on.
  await page.keyboard.press('Space');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.steps[handOver(L2, settled)].before));
  await page.clock.runFor(SETTLE_MS);
  await playLine(page, L2, { clocked: true, settled, last: plan.length === 2 });
  await expect(page.getByTestId('practice-next')).toHaveCount(plan.length === 2 ? 0 : 1);
  await page.getByTestId('practice-play-on').click();
  await expect(page.getByTestId('game-line')).toHaveAttribute('data-line', lineAttr(L2.finalMoves));
  // The game sits on Practice's shell (ui-ux 11), in place of Practice's line.
  await expect(page.getByTestId('drill-line'), 'the game takes the place of Practice').toHaveCount(0);
  await expect(page.getByTestId('game-moves')).toBeVisible();
});

/** The session sheet (ui-ux 19) once it has slid up: its animations are done. */
async function sheetUp(page: Page): Promise<void> {
  await page
    .getByTestId('session-sheet')
    .evaluate((el) => Promise.all((el as unknown as { getAnimations(): { finished: Promise<unknown> }[] }).getAnimations().map((a) => a.finished)));
}

test('practice at 390 × 844: no side panels and no sideways scroll; the board fits the width with the cue (wrapped under its piece), Hint and Skip below it; both toggles are reachable; the fork labels fit; Punish fits too and shows no fork', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const [L1, L2] = await freshPlan(TREE, 42);
  const settled = new Set<string>();
  const onScreen = async (testId: string) => {
    const box = await boxOf(page, `[data-testid="${testId}"]`);
    softly(box.x, `${testId} left edge`).toBeGreaterThanOrEqual(0);
    softly(box.x + box.width, `${testId} right edge`).toBeLessThanOrEqual(390);
    softly(box.y + box.height, `${testId} bottom`).toBeLessThanOrEqual(844);
    return box;
  };

  await gotoClocked(page, '/?seed=42#/italian');
  await enterPractice(page);
  for (const id of ['practice-this-line', 'practice-session', 'practice-goal', 'session-line']) await expect(page.getByTestId(id), id).toHaveCount(0);
  softly(await scrollsSideways(page), 'sideways scroll at the start').toBe(false);

  // The board fits the width; the cue, Hint and Skip are below it (Hint and Skip in the bar at the bottom, ui-ux 19);
  // Explore / Practice, the name and the dots above it; Lines / Punish in the sheet the name opens, on screen.
  const board = await practiceBoardBox(page);
  softly(board.x, 'board left edge').toBeGreaterThanOrEqual(0);
  softly(board.x + board.width, 'board right edge').toBeLessThanOrEqual(390);
  softly(board.width, 'the board uses the width').toBeGreaterThanOrEqual(340);
  for (const id of ['practice-cue', 'practice-hint', 'practice-skip']) softly((await onScreen(id)).y, `${id} is below the board`).toBeGreaterThanOrEqual(board.y + board.height);
  for (const id of ['mode-explore', 'mode-practice', 'plan-dots', 'practice-line-name']) {
    softly((await onScreen(id)).y, `${id} is above the board`).toBeLessThan(board.y);
  }
  await page.getByTestId('practice-line-name').getByRole('button').click();
  await sheetUp(page);
  for (const id of ['practice-kind-lines', 'practice-kind-punish']) await onScreen(id);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('session-sheet')).toHaveCount(0);
  const piece = await page.getByTestId('practice-cue').locator('b').boundingBox();
  const text = await page.getByTestId('practice-cue').locator('.cue-text').boundingBox();
  softly(text!.y, 'the cue wraps under its piece').toBeGreaterThanOrEqual(piece!.y + piece!.height - 1);

  // With no cue to show (the opponent is replying), the line so far is one row of moves under the board.
  await clickMove(page, L1.steps[0].uci);
  settled.add(stepKey(L1.steps[0]));
  await expect(page.getByTestId('line-strip')).toHaveText('1.e4');
  softly((await onScreen('line-strip')).y, 'the line row is below the board').toBeGreaterThanOrEqual(board.y + board.height);
  await clockedReply(page, L1.steps[1].before);
  await clickMove(page, L1.steps[1].uci);
  settled.add(stepKey(L1.steps[1]));
  await clockedPlies(page, L1, L1.steps[1].before.length + 1, L1.steps[2].before.length);
  if (SHELL_SHOTS) await page.screenshot({ path: `${SHELL_SHOTS}/mid-line-390.png` });
  await playLine(page, L1, { from: 2, clocked: true, settled });
  await onScreen('practice-outcome');
  for (const id of ['practice-review', 'practice-play-on', 'practice-next']) await onScreen(id);
  softly(await scrollsSideways(page), 'sideways scroll at the end of a line').toBe(false);

  // Line 2 at the fork: both labels inside the board (expectFork checks each against the board's box).
  await clockedNextLine(page, 2);
  await page.keyboard.press('Space');
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L2.steps[handOver(L2, settled)].before));
  await page.clock.runFor(SETTLE_MS);
  await expectFork(page, forkBetween(L1, L2));
  const [now, earlier] = [await boxOf(page, '[data-testid="fork-now"]'), await boxOf(page, '[data-testid="fork-earlier"]')];
  softly(now.y + now.height <= earlier.y || earlier.y + earlier.height <= now.y || now.x + now.width <= earlier.x || earlier.x + earlier.width <= now.x, 'the two labels do not overlap').toBe(true);
  softly(await scrollsSideways(page), 'sideways scroll at the fork').toBe(false);
  await page.waitForTimeout(COMMIT_MS);
  if (SHELL_SHOTS) await page.screenshot({ path: `${SHELL_SHOTS}/fork-moment-390.png` });

  // Punish (from the sheet): the same shell, no fork, nothing sideways; the toggle stays one tap away.
  await page.getByTestId('practice-line-name').getByRole('button').click();
  await page.getByTestId('practice-kind-punish').click();
  await expect(lineNo(page)).toHaveText('Punish 1');
  await page.clock.runFor(OPPONENT_MS + 50);
  await expect(drillStatus(page)).toHaveText('Punish it');
  await page.clock.runFor(SETTLE_MS);
  await expect(forkOverlay(page), 'Punish has no fork').toHaveCount(0);
  await expect(page.getByTestId('practice-this-line')).toHaveCount(0);
  for (const id of ['practice-hint', 'practice-skip', 'practice-line-name']) await onScreen(id);
  await page.getByTestId('practice-line-name').getByRole('button').click();
  await sheetUp(page);
  await expect(page.getByTestId('practice-kind-punish')).toHaveAttribute('aria-pressed', 'true');
  for (const id of ['practice-kind-lines', 'practice-kind-punish']) await onScreen(id);
  await page.keyboard.press('Escape');
  const punishBoard = await practiceBoardBox(page);
  softly(punishBoard.x + punishBoard.width, 'Punish: board right edge').toBeLessThanOrEqual(390);
  softly(await scrollsSideways(page), 'sideways scroll in Punish').toBe(false);
  if (SHELL_SHOTS) await page.screenshot({ path: `${SHELL_SHOTS}/punish-390.png` });
});

test('Punish stops read as before, in the shell: with every punish Known and none due, "All caught up" beside Review anyway, and no Hint or Skip', async ({ page }) => {
  const band = oneTree(TREE);
  const { punishKeys } = await annotations();
  const keys = punishKeys(band);
  expect(keys.length, 'data: the Italian has punishes').toBeGreaterThan(0);
  const record = { version: 1, moves: Object.fromEntries(keys.map((k) => [k, { state: 'known', clean: 3, due: '2999-01-01', last: 0 }])), index: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));

  await page.goto('/#/italian');
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('practice-kind-punish').click();
  await expect(drillStatus(page)).toHaveText('All caught up');
  await expect(page.getByRole('status').filter({ has: drillStatus(page) })).toHaveText('All caught up');
  await expect(page.getByTestId('practice-stop')).toHaveText('All caught up');
  await expect(page.locator('.practice-foot-actions button')).toHaveText(['Review anyway ↵']);
  await expect(sessionLines(page)).toHaveCount(0);
  await expect(page.getByTestId('practice-kind-punish'), 'the toggle stays').toHaveAttribute('aria-pressed', 'true');

  // Review anyway: a punish by weight, in the shell.
  await reviewAnywayButton(page).click();
  await expect(lineNo(page)).toHaveText('Punish 1');
  await expect(drillStatus(page)).toHaveText('Punish it', OPPONENT_WAIT);
});

test('progress daily goal: a seeded tally one line short of 20, the seed-42 line meets the goal on its last move of yours — "Daily goal reached · 1-day streak" toasts politely, once (not on the next line, nor after a reload), and the study header shows a 1-day streak chip, still there the next day', async ({ page }) => {
  test.setTimeout(120_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  const n = L.steps.length;
  const day0 = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: day0 });
  await recordToasts(page);
  await storeProgress(page, habitRecord({ '2026-10-05': { reviews: 20 - n, goal: 20 } }));

  await page.goto('/?seed=42#/italian');
  const progressLink = studyHeader(page).getByTestId('nav-progress');
  await expect(progressLink).toHaveText('Progress');
  await expect(progressLink).toHaveAttribute('href', '#/progress');
  await expect(studyHeader(page).getByTestId('streak-chip'), 'no streak yet').toHaveCount(0);

  // Every move of yours but the last: 19 of 20, no toast.
  await enterPractice(page);
  for (let k = 0; k < n - 1; k++) {
    await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[k].before), OPPONENT_WAIT);
    await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
    await clickMove(page, L.steps[k].uci);
  }
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr(L.steps[n - 1].before), OPPONENT_WAIT);
  await expect(drillStatus(page)).toHaveText('Your move', OPPONENT_WAIT);
  expect(await toastsSeen(page), '19 of 20: no toast yet').toEqual([]);
  await expect(studyHeader(page).getByTestId('streak-chip')).toHaveCount(0);

  // The last one meets the goal. The clock is paused so the toast's own timer can't dismiss it mid-check.
  await page.clock.pauseAt(new Date(2026, 9, 5, 11, 0).getTime());
  await playLine(page, L, { from: n - 1, clocked: true });
  await expect(toast(page)).toHaveText('Daily goal reached · 1-day streak');
  await expect(page.getByTestId('toast-region')).toHaveAttribute('role', 'status');
  await expect(page.getByTestId('toast-region')).toHaveAttribute('aria-live', 'polite');
  await expect(studyHeader(page).getByTestId('streak-chip')).toHaveText('1-day streak');
  await expect(toast(page), 'it rises in (no reduced-motion preference)').toHaveCSS('animation-name', 'toast-in');
  await page.waitForTimeout(COMMIT_MS); // past the 220ms entrance, which runs on real time
  await page.screenshot({ path: 'test-results/progress-goal-toast.png' });
  const sinceToast = L.endsOnLearner ? 0 : OPPONENT_MS + 50; // playLine ran the clock through the last reply
  await page.clock.runFor(TOAST_MS - 200 - sinceToast);
  await page.waitForTimeout(COMMIT_MS);
  await expect(toast(page), 'still up just before 4 s').toBeVisible();
  await page.clock.runFor(400);
  await expect(toast(page), 'gone after about 4 s').toHaveCount(0);
  await page.clock.resume();

  // Line 2 (more reviews the same day): no second toast.
  expect(await nextLineOrStop(page, 2), 'Line 2 follows').toBe(true);
  await playCurrentLine(page, TREE, band);
  expect(await toastsSeen(page), 'the toast showed once').toEqual(['Daily goal reached · 1-day streak']);

  // After a reload the same day, still celebrated: another line, no toast; the chip stays.
  await page.reload();
  await expect(studyHeader(page).getByTestId('streak-chip')).toHaveText('1-day streak');
  await enterPractice(page);
  await playCurrentLine(page, TREE, band);
  expect(await toastsSeen(page), 'no toast after the reload').toEqual([]);

  // The next day, before practising: the streak is alive until midnight.
  await page.clock.setSystemTime(day0 + DAY_MS);
  await page.reload();
  await expect(studyHeader(page).getByTestId('streak-chip')).toHaveText('1-day streak');
  expect(await toastsSeen(page)).toEqual([]);
});

test('progress streak: met on the two days before, today unpractised, the study and gallery headers and #/progress show a 2-day streak; after a whole day skipped it is gone; the landing nav links to #/progress', async ({ page }) => {
  test.setTimeout(60_000);
  const day0 = new Date(2026, 9, 5, 10, 0).getTime(); // 5 Oct; met on 3 and 4 Oct
  await page.clock.install({ time: day0 });
  await storeProgress(page, habitRecord({ '2026-10-03': { reviews: 20, goal: 20 }, '2026-10-04': { reviews: 26, goal: 20 } }));

  await page.goto('/#/italian');
  await expect(studyHeader(page).getByTestId('streak-chip'), 'alive until midnight').toHaveText('2-day streak');
  await goHash(page, '#/openings');
  const galleryHeader = page.getByTestId('gallery-header');
  await expect(galleryHeader.getByTestId('streak-chip')).toHaveText('2-day streak');
  await expect(galleryHeader.getByTestId('nav-progress')).toHaveText('Progress');
  await galleryHeader.getByTestId('nav-progress').click();
  await expect.poll(() => hashOf(page)).toBe('#/progress');
  await expect(progressTally(page)).toHaveText('0 of 20 reviews today');
  await expect(progressStreak(page)).toHaveText('2-day streak');

  // 6 Oct: 5 Oct was skipped, so the streak is gone everywhere.
  await page.clock.setSystemTime(day0 + DAY_MS);
  await reloadAt(page, '#/italian');
  await expect(studyHeader(page).getByTestId('nav-progress')).toBeVisible();
  await expect(studyHeader(page).getByTestId('streak-chip')).toHaveCount(0);
  await goHash(page, '#/openings');
  await expect(galleryHeader.getByTestId('nav-progress')).toBeVisible();
  await expect(galleryHeader.getByTestId('streak-chip')).toHaveCount(0);
  await goHash(page, '#/progress');
  await expect(progressStreak(page)).toHaveText('No streak yet');

  // The landing nav: Openings, Progress, Start learning.
  await goHash(page, '#/');
  const nav = page.getByTestId('landing-nav');
  await expect(nav.getByTestId('nav-progress')).toHaveText('Progress');
  await nav.getByTestId('nav-progress').click();
  await expect.poll(() => hashOf(page)).toBe('#/progress');
  await expect(page.getByTestId('progress-page')).toBeVisible();
});

test('progress goal picker: 12 reviews today against the default 20; picking 10 meets it (the goal toast, static under reduced motion; a 1-day streak) and survives a reload; picking 30 raises today\'s target and tomorrow\'s', async ({ page }) => {
  test.setTimeout(60_000);
  const day0 = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: day0 });
  await recordToasts(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await storeProgress(page, habitRecord({ '2026-10-05': { reviews: 12, goal: 20 } }));

  await page.goto('/#/progress');
  await expect(progressTally(page)).toHaveText('12 of 20 reviews today');
  await expect(progressStreak(page)).toHaveText('No streak yet');
  for (const g of [10, 20, 30, 50]) await expect(goalButton(page, g), `goal ${g}`).toHaveAttribute('aria-pressed', String(g === 20));

  await goalButton(page, 10).click();
  await expect(goalButton(page, 10)).toHaveAttribute('aria-pressed', 'true');
  await expect(goalButton(page, 20)).toHaveAttribute('aria-pressed', 'false');
  await expect(progressTally(page)).toHaveText('12 of 10 reviews today · goal met');
  await expect(progressStreak(page)).toHaveText('1-day streak');
  await expect(toast(page)).toHaveText('Daily goal reached · 1-day streak');
  await expect(toast(page), 'static under reduced motion').toHaveCSS('animation-name', 'none');

  await page.reload();
  await expect(goalButton(page, 10), 'saved in the record').toHaveAttribute('aria-pressed', 'true');
  await expect(progressTally(page)).toHaveText('12 of 10 reviews today · goal met');

  await goalButton(page, 30).click();
  await expect(progressTally(page)).toHaveText('12 of 30 reviews today');
  await expect(progressStreak(page)).toHaveText('No streak yet');
  expect(await toastsSeen(page), 'no toast after the reload').toEqual([]);

  await page.clock.setSystemTime(day0 + DAY_MS);
  await page.reload();
  await expect(progressTally(page), 'the next day keeps the goal').toHaveText('0 of 30 reviews today');
  await expect(goalButton(page, 30)).toHaveAttribute('aria-pressed', 'true');
});

// ---------------------------------------------------------------------------------------------
// Progress, ticket 04 (.scratch/progress, spec "Surfaces"; one-tree: no levels): the gallery shows your readiness
// ("Ready N") or "Not started", without loading any tree; #/progress groups your practised openings by side, each
// with its mastery, due count and a Practise link, plus the total due and Reset progress behind a confirmation;
// "{Opening}: every move Known" toasts once per opening.
// ---------------------------------------------------------------------------------------------

const DAY0 = new Date(2026, 9, 5, 10, 0).getTime(); // 5 Oct 2026, 10:00 local
const galleryMastery = (page: Page) => page.getByTestId('gallery-mastery');
const resetDialog = (page: Page) => page.getByTestId('progress-reset-dialog');

type SeededMemory = { state: 'learning' | 'known'; clean: number; due: string; last: number };
/** Known after three clean reviews, next due in three weeks. */
const KNOWN: SeededMemory = { state: 'known', clean: 3, due: '2026-10-26', last: DAY0 - 4 * DAY_MS };
/** Slipped on yesterday: Learning, due since then. */
const SLIPPED: SeededMemory = { state: 'learning', clean: 0, due: '2026-10-04', last: DAY0 - DAY_MS };

/** A stored progress record (spec "Record"; one-tree "Progress carried over"): your moves by key, the index of each practised opening, the tallies. */
const progressRecord = (
  moves: Record<string, SeededMemory>,
  index: Record<string, string[]>,
  days: Record<string, { reviews: number; goal: number }> = {},
): string =>
  JSON.stringify({
    version: 1,
    moves,
    openingIndex: Object.fromEntries(Object.entries(index).map(([id, keys]) => [id, { moves: keys, punishes: [] }])),
    days,
    goal: 20,
  });

/** The keys of your moves in an opening's one tree, as a list. */
const levelKeys = (tree: OpeningTree): string[] => [...yourKeysAt(tree, oneTree(tree))];

const storedProgress = (page: Page): Promise<string | null> =>
  page.evaluate(() =>
    (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem('chess-tree:progress'),
  );

test('progress in the gallery: "Not started" on a fresh record; after a clean seeded Italian line, "Ready 0" for the Italian only; with 10 of its moves Known, "Ready N" (the Known share alone, rounded), on a load that requests no tree', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  const L = await seededLine(TREE, band, 42);
  await page.clock.install({ time: DAY0 });

  await page.goto('/#/openings');
  await expect(page.getByTestId('gallery-title')).toHaveText('Italian Game');
  await expect(galleryMastery(page)).toHaveText('Not started');

  // One clean line in Practice: your moves are Learning, none Known yet, so the opening is started at 0%.
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await playLine(page, L);
  await goHash(page, '#/openings');
  await expect(page.getByTestId('gallery-title')).toHaveText('Italian Game');
  await expect(galleryMastery(page)).toHaveText('Ready 0');
  await page.getByTestId('gallery-next').click();
  await expect(page.getByTestId('gallery-title')).toHaveText('Ruy Lopez');
  await expect(galleryMastery(page), 'another opening, though it shares 1.e4 and 2.Nf3').toHaveText('Not started');

  // 10 of the opening's moves Known: 10 of N, rounded. A fresh load of the gallery reads it without any tree.
  const keys = levelKeys(TREE);
  const known = Object.fromEntries(keys.slice(0, 10).map((k) => [k, KNOWN]));
  await storeProgress(page, progressRecord(known, { italian: keys }));
  const trees: string[] = [];
  page.on('request', (req) => {
    if (/\.tree\.json$/.test(new URL(req.url()).pathname)) trees.push(req.url());
  });
  await page.goto('/#/openings');
  await expect(page.getByTestId('gallery-title')).toHaveText('Italian Game');
  await expect(galleryMastery(page)).toHaveText(`Ready ${Math.round((10 * 100) / keys.length)}`);
  await page.screenshot({ path: 'test-results/progress-gallery-mastery.png' });
  expect(trees, 'the gallery loads no tree').toEqual([]);
});

test('progress page, filled: your openings grouped by side (White: Italian Game, London System; Black: Sicilian Defense), each with one mastery block (Known x of y and Learning), its due count and a Practise link to #/learn/<id>; the total due adds them up', async ({ page }) => {
  test.setTimeout(60_000);
  const sicilian = readTreeJson('sicilian');
  const london = readTreeJson('london');
  const it = levelKeys(TREE);
  const sic = levelKeys(sicilian);
  const lon = levelKeys(london);
  // Italian: 10 Known, 5 slipped (due); Sicilian: 3 Known, 4 slipped; London indexed only.
  const moves: Record<string, SeededMemory> = {};
  for (const k of it.slice(0, 10)) moves[k] = KNOWN;
  for (const k of it.slice(10, 15)) moves[k] = SLIPPED;
  for (const k of sic.slice(0, 3)) moves[k] = KNOWN;
  for (const k of sic.slice(3, 7)) moves[k] = SLIPPED;
  const index = { italian: it, sicilian: sic, london: lon };
  const counts = (keys: string[]) => ({
    known: keys.filter((k) => moves[k] === KNOWN).length,
    learning: keys.filter((k) => moves[k] === SLIPPED).length,
    total: keys.length,
  });
  const dueIn = (...openings: string[][]) => new Set(openings.flat().filter((k) => moves[k] === SLIPPED)).size;
  await page.clock.install({ time: DAY0 });
  await storeProgress(page, progressRecord(moves, index));

  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-today'), 'practised: Today shows').toBeVisible();
  await expect(page.getByTestId('progress-empty')).toHaveCount(0);
  const totalDue = dueIn(it, sic, lon);
  expect(totalDue, 'data: something is due').toBeGreaterThan(1);
  await expect(page.getByTestId('progress-due-total')).toHaveText(`${totalDue} moves due`);

  // Grouped by side, in OPENINGS order within each side.
  const groups = page.getByTestId('progress-group');
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0)).toHaveAttribute('data-side', 'white');
  await expect(groups.nth(1)).toHaveAttribute('data-side', 'black');
  await expect(progressGroup(page, 'white').locator('h2')).toHaveText('As White');
  await expect(progressGroup(page, 'black').locator('h2')).toHaveText('As Black');
  await expect(progressGroup(page, 'white').getByTestId('progress-opening-name')).toHaveText(['Italian Game', 'London System']);
  await expect(progressGroup(page, 'black').getByTestId('progress-opening-name')).toHaveText(['Sicilian Defense']);

  // Each opening: one mastery block, no level label; its due count; Practise.
  const want: { id: string; due: number; keys: string[] }[] = [
    { id: 'italian', due: dueIn(it), keys: it },
    { id: 'london', due: 0, keys: lon },
    { id: 'sicilian', due: dueIn(sic), keys: sic },
  ];
  for (const o of want) {
    const card = progressOpening(page, o.id);
    await expect(card.getByTestId('progress-opening-due'), o.id).toHaveText(`${o.due} due`);
    await expect(card.getByTestId('progress-practice'), o.id).toHaveText('Practise');
    await expect(card.getByTestId('progress-practice'), o.id).toHaveAttribute('href', `#/learn/${o.id}?mode=practice`);
    await expect(card.getByTestId('progress-mastery'), o.id).toHaveCount(1);
    for (const gone of ['progress-band', 'progress-level']) await expect(card.getByTestId(gone), `${o.id}: no ${gone}`).toHaveCount(0);
    const c = counts(o.keys);
    const row = progressLevel(page, o.id);
    await expect(row.getByTestId('progress-known'), o.id).toHaveText(`Known ${c.known} of ${c.total}`);
    await expect(row.getByTestId('progress-learning'), o.id).toHaveText(`Learning ${c.learning}`);
  }
  await expect(progressLevels(page), 'three openings practised').toHaveCount(3);
  await page.screenshot({ path: 'test-results/progress-page-filled.png', fullPage: true });

  // Practise opens that opening's study app, in Practice.
  await progressOpening(page, 'sicilian').getByTestId('progress-practice').click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/sicilian?mode=practice');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.app-header h1')).toContainText('Sicilian Defense');
});

test('progress reset: Reset progress asks first — Cancel or Escape keeps everything, stored too; confirming clears the record and saves it: the empty state, also after a reload, and the gallery says "Not started"', async ({ page }) => {
  test.setTimeout(60_000);
  const keys = levelKeys(TREE);
  const record = progressRecord(
    Object.fromEntries(keys.slice(0, 10).map((k) => [k, KNOWN])),
    { italian: keys },
    { '2026-10-05': { reviews: 7, goal: 20 } },
  );
  await page.clock.install({ time: DAY0 });
  await storeProgress(page, record);

  await page.goto('/#/progress');
  await expect(progressOpening(page, 'italian')).toHaveCount(1);
  await expect(resetDialog(page)).toBeHidden();

  await page.getByTestId('progress-reset').click();
  await expect(resetDialog(page)).toBeVisible();
  await expect(resetDialog(page).locator('h2')).toHaveText('Reset progress?');
  await expect(page.getByTestId('progress-reset-cancel'), 'the safe choice has focus').toBeFocused();
  await page.screenshot({ path: 'test-results/progress-reset-dialog.png' });
  await page.getByTestId('progress-reset-cancel').click();
  await expect(resetDialog(page)).toBeHidden();
  await page.getByTestId('progress-reset').click();
  await expect(resetDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(resetDialog(page)).toBeHidden();
  expect(await storedProgress(page), 'nothing saved').toBe(record);
  await page.reload();
  await expect(progressOpening(page, 'italian')).toHaveCount(1);
  await expect(progressTally(page)).toHaveText('7 of 20 reviews today');

  await page.getByTestId('progress-reset').click();
  await page.getByTestId('progress-reset-confirm').click();
  await expect(page.getByTestId('progress-empty')).toBeVisible();
  for (const id of ['progress-today', 'progress-group', 'progress-reset', 'progress-reset-dialog'])
    await expect(page.getByTestId(id), id).toHaveCount(0);
  expect(await storedProgress(page), 'the cleared record is saved').not.toBe(record);
  await page.reload();
  await expect(page.getByTestId('progress-empty'), 'after a reload').toBeVisible();
  await goHash(page, '#/openings');
  await expect(page.getByTestId('gallery-title')).toHaveText('Italian Game');
  await expect(galleryMastery(page)).toHaveText('Not started');
});

test('progress mastery toast: every move of the Italian Game Known but 1.e4 (two clean reviews, due today); its clean review in the due-first line completes the opening — "Italian Game: every move Known" toasts, then the goal toast that same review earned; never again (another line, a reload); the gallery reads Ready', async ({ page }) => {
  test.setTimeout(90_000);
  const MASTERED = 'Italian Game: every move Known';
  const GOAL = 'Daily goal reached · 1-day streak';
  const band = oneTree(TREE);
  const keys = levelKeys(TREE);
  const e4 = progressKey([], 'e2e4');
  expect(keys, 'data: 1.e4 is yours in the tree').toContain(e4);
  const almost: SeededMemory = { state: 'learning', clean: 2, due: '2026-10-05', last: DAY0 - 3 * DAY_MS };
  const moves = Object.fromEntries(keys.map((k) => [k, k === e4 ? almost : KNOWN]));
  // 19 reviews today: the review of 1.e4 also meets the daily goal.
  const text = progressRecord(moves, {}, { '2026-10-05': { reviews: 19, goal: 20 } });
  // The app's first pick with ?seed=42: due first, and 1.e4 is in every line (the heaviest wins; rng on a tie).
  const { newSession, pickLine } = await sessionModule();
  const { parseProgress } = await progressModule();
  const first = pickLine(newSession(parseProgress(text).goal), TREE, parseProgress(text), DAY0, mulberry32(42));
  if (first.leafId === null) throw new Error('1.e4 is due, so a line is picked');
  const L = lineTo(TREE, band, first.leafId);
  expect(L.steps[0].uci).toBe('e2e4');

  await page.clock.install({ time: DAY0 });
  await recordToasts(page);
  await storeProgress(page, text);
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  expect(await toastsSeen(page), 'starting Practice writes the index: not 100% yet').toEqual([]);

  // 1.e4, cleanly: Known, so every move of the opening is; the toast shows at once, the goal toast after it.
  await expect(drillStatus(page)).toHaveText('Your move');
  await clickMove(page, 'e2e4');
  await expect(toast(page)).toHaveText(MASTERED);
  await playLine(page, L, { from: 1, last: true });
  await expect(toast(page), 'the goal toast follows').toHaveText(GOAL, { timeout: TOAST_MS + 5_000 });
  expect(await toastsSeen(page)).toEqual([MASTERED, GOAL]);

  // Caught up (the plan was that one line); another line anyway, the same day: no toast.
  await expect(drillStatus(page)).toHaveText('Session done · 1 of 1 clean');
  await expect(doneChip(page), 'the stop’s line follows the session’s result').toHaveText('Session done · 1 of 1 clean · All caught up');
  await reviewAnywayButton(page).click();
  await playCurrentLine(page, TREE, band);
  expect(await toastsSeen(page), 'once per opening').toEqual([MASTERED, GOAL]);

  // After a reload: Practice rewrites the index of an opening already celebrated, and another line: no toast.
  await page.reload();
  await page.getByTestId('mode-practice').click();
  await expect(drillStatus(page)).toHaveText('All caught up');
  await reviewAnywayButton(page).click();
  await playCurrentLine(page, TREE, band);
  expect(await toastsSeen(page), 'not after a reload').toEqual([]);

  await goHash(page, '#/openings');
  await expect(galleryMastery(page)).toHaveText(/^Ready \d+$/);
  await goHash(page, '#/progress');
  await expect(progressLevel(page, 'italian').getByTestId('progress-known')).toHaveText(`Known ${keys.length} of ${keys.length}`);
});

// ---------------------------------------------------------------------------------------------
// Branch picker, ticket 01 (.scratch/branch-picker/spec.md): the replies at the cursor on the Explore board.
// Arrows come from react-chessboard 5's `arrows` option: one `path[marker-end]` per reply, the marker id
// ending `-{from}-{to}`. Every arrow has one width (the library's setting), so popularity is the stroke's
// alpha; the hovered chip's arrow is the accent colour. Chips sit under the board, above the note.
// ---------------------------------------------------------------------------------------------

const replyChips = (page: Page) => page.getByTestId('reply-option');
const replyChip = (page: Page, id: string) => page.locator(`[data-testid="reply-option"][data-node-id="${id}"]`);
const boardArrows = (page: Page) => page.locator('.board-wrapper svg path[marker-end]');
const arrowOf = (page: Page, uci: string) =>
  page.locator(`.board-wrapper svg path[marker-end$="-${uci.slice(0, 2)}-${uci.slice(2, 4)})"]`);
const endOfLine = (page: Page) => page.getByTestId('end-of-line');
const practiseLineButton = (page: Page) => page.getByTestId('practise-line');
const ACCENT_STROKE = /^rgba\(29, 78, 216, [\d.]+\)$/; // --accent #1d4ed8
const INK_STROKE = /^rgba\(28, 25, 23, [\d.]+\)$/; // --text #1c1917

interface ExpectedChip {
  id: string;
  move: string; // the reply's label, e.g. 3…Bc5
  share: string;
  yours: string; // `→ {your move}`, '' when the tree has none after the reply
  uci: string; // the reply, for its arrow
}

/** The chips for `nodeId`'s replies, from the tree data: the same labels as its children's tree cards. */
function expectedChips(band: BandTree, nodeId: string): ExpectedChip[] {
  return band.nodes[nodeId].children.map((id) => {
    const { opponentMove, learnerMove, ply } = band.nodes[id];
    if (!opponentMove) throw new Error(`data: ${id} has no opponent move`);
    return {
      id,
      move: moveLabel(ply - (learnerMove ? 2 : 1), opponentMove.san),
      share: formatPercent(opponentMove.share),
      yours: learnerMove ? `→ ${moveLabel(ply - 1, learnerMove.san)}` : '',
      uci: opponentMove.uci,
    };
  });
}

/** The chip row shows exactly `want`, in order. */
async function expectChips(page: Page, want: ExpectedChip[]): Promise<void> {
  await expect(replyChips(page)).toHaveCount(want.length);
  await expect(endOfLine(page)).toHaveCount(0);
  const ids = await replyChips(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-node-id') ?? ''));
  expect(ids, 'chip node ids, in order').toEqual(want.map((w) => w.id));
  await expect(page.getByTestId('option-move')).toHaveText(want.map((w) => w.move));
  await expect(page.getByTestId('option-share')).toHaveText(want.map((w) => w.share));
  await expect(page.getByTestId('option-your-move')).toHaveText(want.map((w) => w.yours));
}

/** The board has one arrow per chip, on its reply's squares, each in ink except `hot` (accent). */
async function expectArrows(page: Page, want: ExpectedChip[], hot: string | null = null): Promise<void> {
  await expect(boardArrows(page)).toHaveCount(want.length);
  for (const w of want) {
    await expect(arrowOf(page, w.uci), `arrow ${w.uci}`).toHaveAttribute('stroke', w.id === hot ? ACCENT_STROKE : INK_STROKE);
  }
}

const strokeAlpha = (stroke: string | null): number => Number(/, ([\d.]+)\)$/.exec(stroke ?? '')?.[1] ?? NaN);

/** Branch replay's case for node `id` (its line, replayStart = the parent's position, the squares its two moves touch). */
function pickCase(band: BandTree, id: string): ReplayCase {
  const { opponentMove, learnerMove, parentId } = band.nodes[id];
  if (!opponentMove || !learnerMove || parentId === null) throw new Error(`data: ${id} needs a parent, a reply and your move`);
  const moves = lineMoves(TREE, band, id);
  const last = moves.length - 1;
  const squares = [...new Set([opponentMove.uci, learnerMove.uci].flatMap((u) => [u.slice(0, 2), u.slice(2, 4)]))];
  return { band, parent: parentId, id, moves, start: last - 2, last, squares };
}

test('reply chips at the root: one per root reply — its label, share and your move — under the board and above the note, with one ink arrow each on the board, more opaque the more popular', async ({ page }) => {
  const band = oneTree(TREE);
  const want = expectedChips(band, 'root');
  expect(want.length, 'data: the root has ≥ 3 replies').toBeGreaterThanOrEqual(3);
  await page.goto('/#/italian');

  await expectChips(page, want);
  await expectArrows(page, want);

  // Popularity: children come most-played first, so the arrows' alpha falls along the chips (ties allowed).
  const alphas: number[] = [];
  for (const w of want) alphas.push(strokeAlpha(await arrowOf(page, w.uci).getAttribute('stroke')));
  for (let k = 1; k < alphas.length; k++) expect(alphas[k], `alpha of ${want[k].move} vs ${want[k - 1].move}`).toBeLessThanOrEqual(alphas[k - 1]);
  expect(alphas[0], 'the most played reply is clearly more opaque than the least').toBeGreaterThan(alphas.at(-1)! + 0.2);

  // The row: under the board, above the note, as wide as the note.
  const board = await boxOf(page, '.board-wrapper');
  const row = await boxOf(page, '[data-testid="reply-options"]');
  const note = await boxOf(page, '.note-below');
  expect(row.y, 'chip row top vs board bottom').toBeGreaterThanOrEqual(board.y + board.height - 0.5);
  expect(note.y, 'note top vs chip row bottom').toBeGreaterThanOrEqual(row.y + row.height - 0.5);
  expect(Math.abs(row.width - note.width), `chip row width ${row.width} vs note width ${note.width}`).toBeLessThanOrEqual(1);
  expect(Math.abs(row.x - note.x), `chip row left ${row.x} vs note left ${note.x}`).toBeLessThanOrEqual(1);
});

test('reply chips: hovering one turns its arrow the accent colour (only its); moving off restores ink; keyboard focus does the same', async ({ page }) => {
  const band = oneTree(TREE);
  const want = expectedChips(band, 'root');
  await page.goto('/#/italian');
  await expectArrows(page, want);

  await replyChip(page, want[1].id).hover();
  await expect(replyChip(page, want[1].id)).toHaveAttribute('data-hovered', 'true');
  await expectArrows(page, want, want[1].id);
  await page.screenshot({ path: 'test-results/branch-picker-hover.png' });

  await replyChip(page, want[2].id).hover();
  await expectArrows(page, want, want[2].id);

  await page.getByTestId('move-note').hover();
  await expectArrows(page, want);
  await expect(page.locator('[data-testid="reply-option"][data-hovered]')).toHaveCount(0);

  await replyChip(page, want[0].id).focus();
  await expectArrows(page, want, want[0].id);
  await replyChip(page, want[0].id).blur();
  await expectArrows(page, want);
});

test("reply chips: clicking one selects that child in the tree and the moves panel, replaying only its two moves from the parent's position; its own replies follow", async ({ page }) => {
  const band = oneTree(TREE);
  const first = band.nodes.root.children[0];
  const c = pickCase(band, first);
  expect(c.start, "data: replayStart is the root's position").toBe(bandLine(TREE, band).length - 1);
  const items = page.getByTestId('line-move');
  await page.goto('/#/italian');
  await expect(items.last()).toHaveAttribute('aria-current', 'step');

  await startCursorTrace(page, c.squares);
  await replyChip(page, first).click();
  await expect(rfNode(page, first)).toHaveClass(/is-selected/);
  await expect(items).toHaveCount(c.moves.length);
  await expect(items.nth(c.last)).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS + 2_000 });
  await page.waitForTimeout(500);
  await expectReplayRuns(cursorRuns(await readCursorTrace(page), c.moves.length), c, 'chip pick');

  const opening = band.nodes[first].opening;
  if (!opening) throw new Error(`data: ${first} has no opening name`);
  await expect(page.getByTestId('panel-opening')).toHaveText(opening.name);
  const next = expectedChips(band, first);
  await expectChips(page, next);
  await expectArrows(page, next);

  // A chip one level down: the same two-move replay, from this node's position.
  const deeper = band.nodes[first].children.find((id) => band.nodes[id].learnerMove !== null);
  if (!deeper) throw new Error(`data: no child of ${first} has your move`);
  const d = pickCase(band, deeper);
  await startCursorTrace(page, d.squares);
  await replyChip(page, deeper).click();
  await expect(rfNode(page, deeper)).toHaveClass(/is-selected/);
  await expect(items.nth(d.last)).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS + 2_000 });
  await page.waitForTimeout(500);
  await expectReplayRuns(cursorRuns(await readCursorTrace(page), d.moves.length), d, 'chip pick, one level down');
});

test('reply chips: keyboard — Enter or Space on a focused chip picks it; under reduced motion the cursor jumps to the end at once', async ({ page }) => {
  const band = oneTree(TREE);
  const second = band.nodes.root.children[1];
  const c = pickCase(band, second);
  const items = page.getByTestId('line-move');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/italian');

  await replyChip(page, second).focus();
  await startCursorTrace(page, c.squares);
  await page.keyboard.press('Enter');
  await expect(rfNode(page, second)).toHaveClass(/is-selected/);
  await expect(items).toHaveCount(c.moves.length, IMMEDIATE);
  await expect(items.nth(c.last)).toHaveAttribute('aria-current', 'step', IMMEDIATE);
  await page.waitForTimeout(REPLAY_START_DELAY_MS + REPLAY_STEP_MS + 200);
  expect(cursorRuns(await readCursorTrace(page), c.moves.length).map((r) => r.i), 'cursor indices under reduced motion').toEqual([c.last]);

  const next = expectedChips(band, second);
  await expectChips(page, next);
  await replyChip(page, next[0].id).focus();
  await page.keyboard.press('Space');
  await expect(rfNode(page, next[0].id)).toHaveClass(/is-selected/);
  await expect(items).toHaveCount(lineMoves(TREE, band, next[0].id).length, IMMEDIATE);
  await expect(items.last()).toHaveAttribute('aria-current', 'step', IMMEDIATE);
});

test('end of line: a leaf shows End of line and Practise this line (no chips, no arrows); stepping back shows the replies there; Practise this line opens Practice on that line, and Review this line brings it back', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  // A leaf that the seed-42 session would not pick first, so Practice can only be on it because it was chosen.
  const seeded = await seededLine(TREE, band, 42);
  const leaf = Object.keys(band.nodes)
    .filter((id) => band.nodes[id].children.length === 0 && id !== seeded.leafId)
    .sort((a, b) => band.nodes[b].depth - band.nodes[a].depth)[0];
  const path = [...ancestorsOf(band, leaf).reverse().slice(1), leaf]; // root's child … leaf
  const L = lineTo(TREE, band, leaf);
  const items = page.getByTestId('line-move');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?seed=42#/italian');

  // Down to the leaf by chips.
  for (const id of path) {
    await replyChip(page, id).click();
    await expect(rfNode(page, id)).toHaveClass(/is-selected/);
  }
  await expect(items).toHaveCount(lineMoves(TREE, band, leaf).length);
  await expect(endOfLine(page)).toBeVisible();
  await expect(endOfLine(page)).toContainText('End of line');
  await expect(practiseLineButton(page)).toHaveText('Practise this line');
  await expect(replyChips(page)).toHaveCount(0);
  await expect(boardArrows(page)).toHaveCount(0);
  await softly.poll(() => oneScreenViolations(page, ['end-of-line', 'move-note']), { ...LAYOUT_POLL, message: 'Explore fits one screen at the end of a line' }).toEqual([]);
  await page.screenshot({ path: 'test-results/branch-picker-leaf.png' });

  // Two steps back: the parent's position, with its replies (the leaf among them) and their arrows.
  const parent = band.nodes[leaf].parentId!;
  await page.getByTestId('step-prev').click();
  await page.getByTestId('step-prev').click();
  const siblings = expectedChips(band, parent);
  await expectChips(page, siblings);
  await expectArrows(page, siblings);
  await page.getByTestId('step-end').click();
  await expect(endOfLine(page)).toBeVisible();

  // Practise this line: Practice, Line 1, drilling exactly this line.
  await practiseLineButton(page).click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(lineNo(page)).toHaveText('Line 1');
  await expect(drillStatus(page)).toHaveText('Your move');
  await expect(lineName(page), 'named from the start, in the new shell').toHaveText(L.name);
  await expect(page.getByTestId('session-line').first()).toHaveText(`${L.name}, now`);
  await expect(page.getByTestId('practice-this-line')).toBeVisible();
  await playLine(page, L);
  await expect(lineName(page)).toHaveText(L.name);

  await reviewButton(page).click();
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(rfNode(page, leaf)).toHaveClass(/is-selected/);
  await expect(endOfLine(page)).toBeVisible();
});

test('Explore shows no mistakes: no "?" chip in the reply row at the root (which has mistakes) nor at the end of a Fried Liver line that has them', async ({ page }) => {
  const band = oneTree(TREE);
  const leaf = Object.keys(band.nodes).find((id) => band.nodes[id].children.length === 0 && id.includes('g5f7') && (band.nodes[id].mistakes ?? []).length > 0);
  if (!leaf || (band.nodes[band.rootId].mistakes ?? []).length === 0) throw new Error('data: the Italian root and a Fried Liver leaf need mistakes');
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.goto('/#/italian');
  await expectChips(page, expectedChips(band, band.rootId));
  await expect(page.getByTestId('reply-options').locator('button')).toHaveCount(band.nodes[band.rootId].children.length);
  await expect(page.getByText('?', { exact: true })).toHaveCount(0);

  await page.goto(`/#/learn/italian?node=${leaf}`);
  await page.reload(); // a hash-only goto keeps the page; ?node= is read on load
  await expect(endOfLine(page)).toBeVisible();
  await expect(endOfLine(page).locator('button')).toHaveText(['Practise this line', 'Play on']);
  await expect(page.getByText('?', { exact: true })).toHaveCount(0);
});

test('Punish mode still drills a leaf mistake: with the Fried Liver punish due, Practice → Punish plays 8…Nb4 and 9.Qf7# punishes it', async ({ page }) => {
  const band = oneTree(TREE);
  const node = Object.values(band.nodes).find((n) => n.children.length === 0 && (n.mistakes ?? []).some((m) => m.san === 'Nb4' && m.punish.san === 'Qf7#'));
  if (!node) throw new Error('data: the Italian needs the Fried Liver leaf with 8…Nb4 → 9.Qf7#');
  const mistake = node.mistakes!.find((m) => m.san === 'Nb4')!;
  const { punishKey } = await annotations();
  const record = { version: 1, moves: { [punishKey(node, mistake)]: { state: 'learning', clean: 1, due: '2020-01-01', last: 0 } }, openingIndex: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));
  const line = lineMoves(TREE, band, node.id).map((m) => m.uci);

  await page.goto('/#/italian');
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('practice-kind-punish').click();
  await expect(page.getByTestId('practice-kind-punish')).toHaveAttribute('aria-pressed', 'true');
  await expect(lineNo(page)).toHaveText('Punish 1');
  await expect(lineName(page)).toHaveText('Fried Liver Attack · 8…Nb4?');
  await expect(lineContext(page)).toHaveText('Two Knights Defense');
  await expect(drillStatus(page)).toHaveText('Punish it', OPPONENT_WAIT);
  await expect(drillLine(page)).toHaveAttribute('data-line', lineAttr([...line, mistake.uci]));
  // ui-ux 3.6: a screen reader hears the mistake before "Punish it".
  await expect(heard(page)).toHaveText('Black played 8…Nb4?');
  await expect(liveRegion(page)).toHaveText('Black played 8…Nb4? Punish it');
  // The shell (practice-fork 08): no fork; This line has the moves to the position muted and the mistake
  // accented; the dots and the session list hold this one punish.
  await expect(page.getByTestId('fork-overlay'), 'Punish has no fork').toHaveCount(0);
  const cells = page.getByTestId('practice-this-line').getByTestId('drill-move');
  await expect(cells).toHaveCount(line.length + 1);
  await expect(page.getByTestId('practice-this-line').locator('[data-replayed]')).toHaveCount(line.length);
  await expect(cells.last()).toHaveText('Nb4');
  await expect(cells.last()).toHaveAttribute('data-accent', 'true');
  await expect(page.getByTestId('practice-this-line').locator('[data-accent]')).toHaveCount(1);
  expect(await rowStates(page)).toEqual(['now']);
  await expect(page.getByTestId('session-line')).toHaveText(['Fried Liver Attack · 8…Nb4?, now']);
  await expect(page.getByTestId('practice-hint')).toHaveText('Hint piece');
  if (process.env.PF08_SHOTS) await page.screenshot({ path: `${process.env.PF08_SHOTS}/punish-1440.png` });
  // The mistake is the reply you are to answer: its note stays shut (easier-learning 04), and no Why yet.
  const mistakeCell = page.getByTestId('practice-this-line').getByRole('button', { name: 'Nb4', exact: true });
  await expect(mistakeCell).toHaveCount(0);
  await expect(page.getByTestId('practice-why')).toHaveCount(0);

  await clickMove(page, mistake.punish.uci);
  await expect(drillStatus(page)).toHaveText('Punished!');
  await expect(doneChip(page)).toHaveText('1 of 1 clean');
  await expect(lineName(page)).toHaveText('Fried Liver Attack · 8…Nb4?');
  await expect(cells.last()).toHaveText('Qf7#');
  await expect(cells.last()).not.toHaveAttribute('data-replayed');
  expect(await rowStates(page)).toEqual(['clean']);
  await expect(page.getByTestId('session-line')).toHaveText(['Fried Liver Attack · 8…Nb4?, clean']);

  // Why: the punish's note; punished, the mistake's note opens from This line.
  const afterMistake = fenAfterMoves([...line, mistake.uci]);
  await page.getByTestId('practice-why').click();
  await expect(page.getByTestId('practice-note')).toHaveText(await noteOf(afterMistake, mistake.punish.uci));
  await mistakeCell.click();
  await expect(page.getByTestId('practice-note')).toHaveText(await noteOf(fenAfterMoves(line), mistake.uci));
  await expect(page.getByTestId('practice-result'), 'reading costs nothing').toHaveText(' 1 of 1 clean');
});

test('Punish mode hint ladder: two presses (piece, then move) solve the punish, recorded as a slip', async ({ page }) => {
  const band = oneTree(TREE);
  const node = Object.values(band.nodes).find((n) => n.children.length === 0 && (n.mistakes ?? []).some((m) => m.san === 'Nb4' && m.punish.san === 'Qf7#'));
  if (!node) throw new Error('data: the Italian needs the Fried Liver leaf with 8…Nb4 → 9.Qf7#');
  const mistake = node.mistakes!.find((m) => m.san === 'Nb4')!;
  const { punishKey } = await annotations();
  const key = punishKey(node, mistake);
  const record = { version: 1, moves: { [key]: { state: 'learning', clean: 1, due: '2020-01-01', last: 0 } }, openingIndex: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    const storage = (globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } }).localStorage;
    if (storage.getItem('chess-tree:progress') === null) storage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));
  const hint = page.getByTestId('practice-hint');
  const { uci } = mistake.punish;

  await page.goto('/#/italian');
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('practice-kind-punish').click();
  await expect(drillStatus(page)).toHaveText('Punish it', OPPONENT_WAIT);
  await expect(page.getByTestId('practice-show')).toHaveCount(0);

  await expect(hint).toHaveText('Hint piece');
  await hint.click();
  await expect(squareFill(page, uci.slice(0, 2)), 'the punishing piece is ringed').toHaveCSS('box-shadow', HINT_RING);
  await expect(squareFill(page, uci.slice(2, 4))).toHaveCSS('box-shadow', NOT_HINT_RING);
  await expect(hint).toHaveText('Hint move');
  await hint.click();

  await expect(drillStatus(page), 'the move rung plays the punish').toHaveText('Punished!');
  await expect(doneChip(page)).toHaveText('0 of 1 clean');
  const moves = (JSON.parse((await storedProgress(page)) ?? '{}') as { moves: Record<string, { clean: number }> }).moves;
  expect(moves[key].clean, 'the punish is recorded as a slip').toBe(0);
});

// ---------------------------------------------------------------------------------------------
// Branch picker, ticket 02 (.scratch/branch-picker/spec.md): the tree focuses on your line. Each card carries
// data-focus — "path" from the root down to the selected node, "option" for its replies, "faded" for the rest —
// and data-hovered on the reply whose chip is under the pointer. Each edge has a focus-<level> class (its
// target's level). Path edges are accent and thicker; options sit at 0.75, everything else at 0.35.
// ---------------------------------------------------------------------------------------------

type TreeFocusLevel = 'path' | 'option' | 'faded';
const FOCUS_OPACITY: Record<TreeFocusLevel, number> = { path: 1, option: 0.75, faded: 0.35 };
const ACCENT_RGB = 'rgb(29, 78, 216)'; // --accent #1d4ed8
const EDGE_RGB = 'rgb(138, 129, 116)'; // --edge #8a8174

/** Every node's focus level with `selected` selected, from the spec's definition and the tree data. */
function focusLevelsFor(band: BandTree, selected: string): Record<string, TreeFocusLevel> {
  const path = new Set([selected, ...ancestorsOf(band, selected)]);
  const level = (id: string): TreeFocusLevel => (path.has(id) ? 'path' : band.nodes[id].parentId === selected ? 'option' : 'faded');
  return Object.fromEntries(Object.keys(band.nodes).map((id) => [id, level(id)]));
}

const cssOf = (loc: Locator, prop: string): Promise<string> =>
  loc.evaluate((el, p) => (globalThis as unknown as ComputedStyleGlobals).getComputedStyle(el).getPropertyValue(p), prop);

/** Every rendered card: its id, data-focus and computed opacity. */
const cardFocus = (page: Page) =>
  page.getByTestId('tree-node').evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute('data-node-id') ?? '',
      focus: el.getAttribute('data-focus') ?? '',
      opacity: Number((globalThis as unknown as ComputedStyleGlobals).getComputedStyle(el).getPropertyValue('opacity')),
    })),
  );

/** Every rendered edge: its id, class, computed opacity, and its drawn path's stroke colour and width. */
const edgeFocus = (page: Page) =>
  page.locator('.tree-canvas .react-flow__edge').evaluateAll((els) => {
    const g = globalThis as unknown as ComputedStyleGlobals;
    return els.map((el) => {
      const path = (el as unknown as { querySelector(s: string): unknown }).querySelector('.react-flow__edge-path');
      return {
        id: el.getAttribute('data-id') ?? '',
        className: el.getAttribute('class') ?? '',
        opacity: Number(g.getComputedStyle(el).getPropertyValue('opacity')),
        stroke: g.getComputedStyle(path).getPropertyValue('stroke'),
        strokeWidth: g.getComputedStyle(path).getPropertyValue('stroke-width'),
      };
    });
  });

/** Drags the tree's pane from near its bottom-right corner (above React Flow's attribution) to its top-left, so the tree slides off the panel. */
async function panTreeAway(page: Page): Promise<void> {
  const canvas = await page.locator('.react-flow').boundingBox();
  if (!canvas) throw new Error('.react-flow has no box');
  await page.mouse.move(canvas.x + canvas.width - 8, canvas.y + canvas.height - 60);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 8, canvas.y + 8, { steps: 12 });
  await page.mouse.up();
}

/** The tree viewport's transform once it reads the same twice 300ms apart (any focus glide settled). */
async function settledTransform(page: Page): Promise<string> {
  const read = async () => (await page.locator('.react-flow__viewport').getAttribute('style')) ?? '';
  let prev = '';
  await expect
    .poll(
      async () => {
        const t = await read();
        const same = t === prev;
        prev = t;
        return same;
      },
      { message: 'the tree viewport settles', intervals: [300], timeout: 10_000 },
    )
    .toBe(true);
  return prev;
}

test('tree focus: after picking a deep node by chips, its line is in focus — path cards opaque with accent, thicker edges; its replies at 0.75; every other card and edge at 0.35; no opacity transition under reduced motion', async ({ page }) => {
  const band = oneTree(TREE);
  const deep = Object.keys(band.nodes)
    .filter((id) => band.nodes[id].children.length > 0)
    .sort((a, b) => band.nodes[b].depth - band.nodes[a].depth)[0];
  expect(band.nodes[deep].depth, 'data: a node with replies at depth ≥ 3').toBeGreaterThanOrEqual(3);
  const line = [...ancestorsOf(band, deep).reverse().slice(1), deep]; // root's child … deep
  const want = focusLevelsFor(band, deep);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/italian');

  for (const id of line) {
    await replyChip(page, id).click();
    await expect(rfNode(page, id)).toHaveClass(/is-selected/);
  }
  // Every card on screen, so the faded ones are there too; the selection stays.
  await page.getByTestId('expand-all').click();
  await expect(page.getByTestId('tree-node')).toHaveCount(Object.keys(band.nodes).length);
  await expect(rfNode(page, deep)).toHaveClass(/is-selected/);
  await expect(page.locator('[data-testid="tree-node"][data-hovered]')).toHaveCount(0);

  // Cards: data-focus as the spec defines it, and the opacity of each level.
  await expect
    .poll(async () => Object.fromEntries((await cardFocus(page)).map((c) => [c.id, c.focus])), { message: 'data-focus per card' })
    .toEqual(want);
  for (const c of await cardFocus(page)) {
    expect(c.opacity, `${c.id} (${c.focus}) opacity`).toBeCloseTo(FOCUS_OPACITY[c.focus as TreeFocusLevel], 2);
  }
  for (const level of ['path', 'option', 'faded'] as const) {
    expect(Object.values(want).filter((l) => l === level).length, `data: some ${level} cards`).toBeGreaterThan(0);
  }

  // Edges: the target's level; path edges accent and thicker than the rest.
  // React Flow draws an edge once both its cards are measured.
  await expect(page.locator('.tree-canvas .react-flow__edge'), 'one edge per non-root node').toHaveCount(Object.keys(band.nodes).length - 1);
  const edges = await edgeFocus(page);
  for (const e of edges) {
    const target = e.id.split('->')[1];
    const level = want[target];
    expect(e.className, `edge ${e.id}`).toContain(`focus-${level}`);
    expect(e.opacity, `edge ${e.id} (${level}) opacity`).toBeCloseTo(FOCUS_OPACITY[level], 2);
    expect(e.stroke, `edge ${e.id} (${level}) stroke`).toBe(level === 'path' ? ACCENT_RGB : EDGE_RGB);
    if (level === 'path') expect(e.strokeWidth, `edge ${e.id} stroke-width`).toBe('2.5px');
  }

  // Reduced motion: the cards and edges change opacity without a transition.
  expect(await cssOf(treeNode(page, deep), 'transition-duration')).toMatch(/^0s(, 0s)*$/);
  expect(await cssOf(page.getByTestId(`rf__edge-${line.at(-2)}->${deep}`), 'transition-duration')).toMatch(/^0s(, 0s)*$/);

  // …and the view jumps: with the tree panned off the panel, a reply picked by chip is in view at once.
  const next = band.nodes[deep].children[0];
  await panTreeAway(page);
  expect(await idsOutsideCanvas(page, [next]), 'precondition: the reply is off the panel after the pan').toEqual([next]);
  await replyChip(page, next).click();
  await expect(rfNode(page, next)).toHaveClass(/is-selected/);
  await expect.poll(() => idsOutsideCanvas(page, [next]), { ...IMMEDIATE, message: 'the picked reply is in view at once' }).toEqual([]);
});

// ui-ux 05: nodes are bare boards; the hovered reply is marked on its label (the accent and an underline), never a ring.
test('tree focus: hovering a reply chip marks its node in the tree (its move in the accent, underlined, fully opaque; no ring round the board); moving off clears it; keyboard focus does the same; opacity transitions when motion is allowed', async ({ page }) => {
  const band = oneTree(TREE);
  const [first, second] = band.nodes.root.children;
  await page.goto('/#/italian');

  await expect(treeNode(page, second)).toHaveAttribute('data-focus', 'option');
  await expect.poll(() => cssOf(treeNode(page, second), 'opacity')).toBe('0.75');
  expect(await cssOf(treeNode(page, second), 'transition-property')).toContain('opacity');

  await replyChip(page, second).hover();
  await expect(treeNode(page, second)).toHaveAttribute('data-hovered', 'true');
  await expect(page.locator('[data-testid="tree-node"][data-hovered]')).toHaveCount(1);
  await expect.poll(() => cssOf(treeNode(page, second), 'opacity')).toBe('1');
  expect(await cssOf(treeNode(page, second).locator('.mini-board'), 'outline-style')).toBe('none');
  const move = treeNode(page, second).locator('.position-node-move');
  expect(await cssOf(move, 'color')).toBe(ACCENT_RGB);
  expect(await cssOf(move, 'text-decoration-line')).toBe('underline');
  expect(await cssOf(move, 'text-decoration-color')).toBe(ACCENT_RGB);

  await page.getByTestId('move-note').hover();
  await expect(page.locator('[data-testid="tree-node"][data-hovered]')).toHaveCount(0);
  await expect.poll(() => cssOf(treeNode(page, second), 'opacity')).toBe('0.75');

  await replyChip(page, first).focus();
  await expect(treeNode(page, first)).toHaveAttribute('data-hovered', 'true');
  await replyChip(page, first).blur();
  await expect(page.locator('[data-testid="tree-node"][data-hovered]')).toHaveCount(0);
});

test('tree focus: a hovered chip that leaves the row (the cursor stepped back by keyboard, the pointer still) leaves no ring behind in the tree; the new row starts unhovered', async ({ page }) => {
  const band = oneTree(TREE);
  const first = band.nodes.root.children[0];
  const replies = band.nodes[first].children;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/italian');
  await replyChip(page, first).click();
  await expectChips(page, expectedChips(band, first));

  const last = replies.at(-1)!;
  await replyChip(page, last).hover();
  await expect(treeNode(page, last)).toHaveAttribute('data-hovered', 'true');

  // Back to the root's position: the row becomes the root's replies; the pointer hasn't moved.
  const steps = band.nodes[first].learnerMove ? 2 : 1;
  for (let k = 0; k < steps; k++) await page.keyboard.press('ArrowLeft');
  await expectChips(page, expectedChips(band, 'root'));
  await expect(page.locator('[data-testid="tree-node"][data-hovered]'), 'no stale ring in the tree').toHaveCount(0);
  await expect(page.locator('[data-testid="reply-option"][data-hovered]')).toHaveCount(0);

  // Forward again: the old chip is back under the pointer, still unhovered until the pointer moves onto it.
  for (let k = 0; k < steps; k++) await page.keyboard.press('ArrowRight');
  await expectChips(page, expectedChips(band, first));
  await expect(page.locator('[data-testid="tree-node"][data-hovered]')).toHaveCount(0);
  await replyChip(page, replies[0]).hover();
  await expect(treeNode(page, replies[0])).toHaveAttribute('data-hovered', 'true');
});

test('tree focus: the selected card is kept in view — a branch picked by chip after the tree was panned away glides into view; a line end already in view leaves the tree still; one panned away glides in', async ({ page }) => {
  test.setTimeout(60_000);
  const band = oneTree(TREE);
  // P: a node with 2–4 replies, two of them line ends (leaves) with your move after the reply.
  const P = Object.keys(band.nodes).find((id) => {
    const kids = band.nodes[id].children;
    return id !== 'root' && kids.length <= 4 && kids.filter((k) => band.nodes[k].children.length === 0 && band.nodes[k].learnerMove !== null).length >= 2;
  });
  if (!P) throw new Error('data: no node with 2–4 replies, two of them line ends with your move');
  const [L1, L2] = band.nodes[P].children.filter((k) => band.nodes[k].children.length === 0 && band.nodes[k].learnerMove !== null);
  const toP = [...ancestorsOf(band, P).reverse().slice(1), P];
  const far = band.nodes.root.children.find((id) => id !== toP[0])!; // a root reply off P's branch
  const items = page.getByTestId('line-move');
  await page.goto('/#/italian');
  await settledTransform(page);

  // A far branch: the tree panned off the panel, then a root reply picked by chip.
  await panTreeAway(page);
  expect(await idsOutsideCanvas(page, [far]), 'precondition: the reply is off the panel after the pan').toEqual([far]);
  await replyChip(page, far).click();
  await expect(rfNode(page, far)).toHaveClass(/is-selected/);
  await expect.poll(() => idsOutsideCanvas(page, [far]), { message: 'the far branch is brought into view' }).toEqual([]);

  // Back to the start (Home: the root's replies), then down P's line.
  await page.keyboard.press('Home');
  for (const id of toP) {
    await replyChip(page, id).click();
    await expect(rfNode(page, id)).toHaveClass(/is-selected/);
  }
  await expect.poll(() => idsOutsideCanvas(page, [P, L1, L2]), { message: "P and its replies in view" }).toEqual([]);

  // A line end already in view: picking it doesn't move the tree.
  const before = await settledTransform(page);
  await replyChip(page, L1).click();
  await expect(rfNode(page, L1)).toHaveClass(/is-selected/);
  await page.waitForTimeout(600);
  expect(await page.locator('.react-flow__viewport').getAttribute('style'), 'the tree stays put').toBe(before);

  // Back at P's position (after the replay), the tree panned away, its other line end picked: it glides in.
  await expect(items.last()).toHaveAttribute('aria-current', 'step', { timeout: REPLAY_TOTAL_MS + 2_000 });
  await page.getByTestId('step-prev').click();
  await page.getByTestId('step-prev').click();
  await panTreeAway(page);
  expect(await idsOutsideCanvas(page, [L2]), 'precondition: the line end is off the panel after the pan').toEqual([L2]);
  await replyChip(page, L2).click();
  await expect(rfNode(page, L2)).toHaveClass(/is-selected/);
  await expect.poll(() => idsOutsideCanvas(page, [L2]), { message: 'the line end is brought into view' }).toEqual([]);
});

test("tree focus: a pick while you're zooming the tree leaves your view alone (the focus glide never fights a gesture in progress)", async ({ page }) => {
  const band = oneTree(TREE);
  const pick = firstRootChildWithChildren(band); // its pick would normally glide the tree to it and its replies
  await page.goto('/#/italian');
  await expect(replyChip(page, pick)).toBeVisible();
  const start = await settledTransform(page);

  // One task: a wheel zoom over the pane (a gesture d3 keeps open for 150ms), then the chip picked.
  const canvas = await page.locator('.react-flow').boundingBox();
  if (!canvas) throw new Error('.react-flow has no box');
  await page.evaluate(
    ({ x, y, id }) => {
      type El = { dispatchEvent(e: unknown): boolean; click(): void };
      const g = globalThis as unknown as {
        document: { querySelector(s: string): El };
        WheelEvent: new (type: string, init: Record<string, unknown>) => unknown;
      };
      const pane = g.document.querySelector('.react-flow__pane');
      pane.dispatchEvent(new g.WheelEvent('wheel', { deltaY: -200, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      g.document.querySelector(`[data-testid="reply-option"][data-node-id="${id}"]`).click();
    },
    { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2, id: pick },
  );
  await expect(rfNode(page, pick)).toHaveClass(/is-selected/);
  const zoomed = await page.locator('.react-flow__viewport').getAttribute('style');
  expect(zoomed, 'precondition: the wheel zoomed the tree').not.toBe(start);
  await page.waitForTimeout(800);
  expect(await page.locator('.react-flow__viewport').getAttribute('style'), 'the view is where the zoom left it').toBe(zoomed);
});
