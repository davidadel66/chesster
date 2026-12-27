import { describe, it, expect } from 'vitest';
import { layoutBand } from './layout';
import { focusLayout } from './treeFocus';
import type { BandTree, TreeNode } from './tree/types';

// Branch picker spec (.scratch/branch-picker/spec.md), ticket 02: the tree focuses on your line. The line from
// the root to the selected node is 'path', the selected node's replies are 'option', every other visible card
// and edge is 'faded'; the reply chip under the pointer marks its card. Expected levels are worked out by hand
// from the fixture's shape below.

/**
 * root ─┬─ a ─┬─ a1 ── a1x
 *       │     └─ a2
 *       └─ b ──── b1
 * Only the shape matters here, so moves and positions are placeholders.
 */
const SHAPE: Record<string, string[]> = { root: ['a', 'b'], a: ['a1', 'a2'], a1: ['a1x'], a2: [], a1x: [], b: ['b1'], b1: [] };

function buildBand(): BandTree {
  const nodes: Record<string, TreeNode> = {};
  const visit = (id: string, parentId: string | null, depth: number) => {
    nodes[id] = {
      id,
      parentId,
      depth,
      ply: 5 + depth,
      fen: `fen of ${id}`,
      opponentMove: parentId === null ? null : { san: id, uci: 'a2a3', share: 0.5, games: 10 },
      learnerMove: null,
      pathShare: 1,
      games: 10,
      opening: null,
      children: SHAPE[id],
    };
    for (const c of SHAPE[id]) visit(c, id, depth + 1);
  };
  visit('root', null, 0);
  return { bandId: 'all', label: 'All ratings', ratings: [1400, 1600], rootId: 'root', nodes };
}

const band = buildBand();

/** id → focus level of every node in the focused layout. */
const nodeLevels = (view: ReturnType<typeof focusLayout>) => Object.fromEntries(view.nodes.map((n) => [n.id, n.data.focus]));

describe('focusLayout', () => {
  it("a deep selection: the root down to it is 'path', its replies are 'option', every other card is 'faded'", () => {
    const view = focusLayout(band, layoutBand(band, undefined, 'TB'), 'a1', null);
    expect(nodeLevels(view)).toEqual({
      root: 'path',
      a: 'path',
      a1: 'path',
      a1x: 'option',
      a2: 'faded',
      b: 'faded',
      b1: 'faded',
    });
  });

  it("edges: those along the line are 'path', those to its replies 'option', the rest 'faded' (as a focus-<level> class)", () => {
    const view = focusLayout(band, layoutBand(band, undefined, 'TB'), 'a1', null);
    expect(Object.fromEntries(view.edges.map((e) => [e.id, e.className]))).toEqual({
      'root->a': 'focus-path',
      'a->a1': 'focus-path',
      'a1->a1x': 'focus-option',
      'a->a2': 'focus-faded',
      'root->b': 'focus-faded',
      'b->b1': 'focus-faded',
    });
  });

  it("on load (the root selected, only it and its replies visible): the root is the 'path', its replies are 'option', and only visible cards and edges are listed", () => {
    const view = focusLayout(band, layoutBand(band, new Set(['root']), 'TB'), 'root', null);
    expect(nodeLevels(view)).toEqual({ root: 'path', a: 'option', b: 'option' });
    expect(Object.fromEntries(view.edges.map((e) => [e.id, e.className]))).toEqual({
      'root->a': 'focus-option',
      'root->b': 'focus-option',
    });
  });

  it('the hovered reply chip marks its card only, whatever its level (stepped back, a chip can be a path card or a faded one)', () => {
    const hoveredIds = (hovered: string | null) =>
      focusLayout(band, layoutBand(band, undefined, 'TB'), 'a1', hovered)
        .nodes.filter((n) => n.data.hovered)
        .map((n) => n.id);
    expect(hoveredIds('a1x')).toEqual(['a1x']); // an option
    expect(hoveredIds('a1')).toEqual(['a1']); // on the path: a's replies, stepped back to a
    expect(hoveredIds('a2')).toEqual(['a2']); // faded: also one of a's replies
    expect(hoveredIds(null)).toEqual([]);
  });

  it("the selected card alone carries React Flow's is-selected wrapper class; positions and the rest of the layout are kept", () => {
    const layout = layoutBand(band, undefined, 'TB');
    const view = focusLayout(band, layout, 'a1', null);
    expect(view.nodes.filter((n) => n.className !== undefined).map((n) => [n.id, n.className])).toEqual([['a1', 'is-selected']]);
    expect(view.nodes.map((n) => [n.id, n.position, n.data.treeNode.id, n.data.expanded])).toEqual(
      layout.nodes.map((n) => [n.id, n.position, n.data.treeNode.id, n.data.expanded]),
    );
    expect(view.edges.map((e) => [e.source, e.target])).toEqual(layout.edges.map((e) => [e.source, e.target]));
  });

  it('preserves unchanged node references and the edges array when only hoveredId changes on the same layout', () => {
    const layout = layoutBand(band, undefined, 'TB');
    const first = focusLayout(band, layout, 'a1', null);
    const hovered = focusLayout(band, layout, 'a1', 'a1x');
    expect(hovered.edges).toBe(first.edges);
    for (let i = 0; i < first.nodes.length; i++) {
      if (first.nodes[i].id === 'a1x') expect(hovered.nodes[i]).not.toBe(first.nodes[i]);
      else expect(hovered.nodes[i]).toBe(first.nodes[i]);
    }
    const cleared = focusLayout(band, layout, 'a1', null);
    expect(cleared.edges).toBe(first.edges);
    for (let i = 0; i < hovered.nodes.length; i++) {
      if (hovered.nodes[i].id === 'a1x') expect(cleared.nodes[i]).not.toBe(hovered.nodes[i]);
      else expect(cleared.nodes[i]).toBe(hovered.nodes[i]);
    }
  });
});
