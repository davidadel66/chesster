/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { optionArrows, optionsAt } from './replyOptions';
import type { ReplyOption } from './replyOptions';
import type { BandTree, OpeningTree } from '../tree/types';

// Branch picker spec (.scratch/branch-picker/spec.md), ticket 01: the options at the cursor are the replies
// (children) of the tree node at the cursor: the root's on band-line plies, the node's own at a node's plies,
// none at a leaf. Expected values are read off the tree data by hand, never from the module.

const italian = JSON.parse(
  readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8'),
) as OpeningTree;
const band = italian.bands.find((b) => b.bandId === '1400-1600') as BandTree;

// 3…Bc5 4.c3, the root's first reply; its own replies are 4…Nf6 5.d4, 4…d6 5.d4 and 4…h6 5.d4.
const BC5 = 'f8c5.c2c3';

describe('optionsAt', () => {
  it("the root's position (the trunk's last ply): the root's replies in order, each with its labels, share, your move and squares; on the board", () => {
    const at = optionsAt(italian, band, 'root', 4);
    expect(at.node.id).toBe('root');
    expect(at.onBoard).toBe(true);
    expect(at.options.map(({ id, reply, replySan, yourMove, yourMoveSan, from, to }) => ({ id, reply, replySan, yourMove, yourMoveSan, from, to }))).toEqual([
      { id: 'f8c5.c2c3', reply: '3…Bc5', replySan: 'Bc5', yourMove: '4.c3', yourMoveSan: 'c3', from: 'f8', to: 'c5' },
      { id: 'g8f6.f3g5', reply: '3…Nf6', replySan: 'Nf6', yourMove: '4.Ng5', yourMoveSan: 'Ng5', from: 'g8', to: 'f6' },
      { id: 'h7h6.d2d4', reply: '3…h6', replySan: 'h6', yourMove: '4.d4', yourMoveSan: 'd4', from: 'h7', to: 'h6' },
      { id: 'd7d6.d2d3', reply: '3…d6', replySan: 'd6', yourMove: '4.d3', yourMoveSan: 'd3', from: 'd7', to: 'd6' },
      { id: 'c6d4.f3d4', reply: '3…Nd4', replySan: 'Nd4', yourMove: '4.Nxd4', yourMoveSan: 'Nxd4', from: 'c6', to: 'd4' },
    ]);
    expect(at.options.map((o) => Math.round(o.share * 100))).toEqual([33, 29, 17, 7, 5]);
  });

  it("earlier band-line plies and the initial position (−1) give the root's replies too, off the board (their arrows would not fit it)", () => {
    for (const cursor of [-1, 0, 2, 3]) {
      const at = optionsAt(italian, band, BC5, cursor);
      expect(at.node.id, `cursor ${cursor}`).toBe('root');
      expect(at.options.map((o) => o.id), `cursor ${cursor}`).toEqual(band.nodes.root.children);
      expect(at.onBoard, `cursor ${cursor}`).toBe(false);
    }
  });

  it("a node's own position (after your move): its replies, numbered from there, on the board", () => {
    const at = optionsAt(italian, band, BC5, 6); // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3
    expect(at.node.id).toBe(BC5);
    expect(at.onBoard).toBe(true);
    expect(at.options.map(({ id, reply, yourMove, from, to }) => ({ id, reply, yourMove, from, to }))).toEqual([
      { id: 'f8c5.c2c3.g8f6.d2d4', reply: '4…Nf6', yourMove: '5.d4', from: 'g8', to: 'f6' },
      { id: 'f8c5.c2c3.d7d6.d2d4', reply: '4…d6', yourMove: '5.d4', from: 'd7', to: 'd6' },
      { id: 'f8c5.c2c3.h7h6.d2d4', reply: '4…h6', yourMove: '5.d4', from: 'h7', to: 'h6' },
    ]);
    expect(at.options.map((o) => Math.round(o.share * 100))).toEqual([56, 26, 7]);
  });

  it("between a node's reply and your move: still that node's replies, but off the board", () => {
    const at = optionsAt(italian, band, BC5, 5); // … 3…Bc5, 4.c3 not played yet
    expect(at.node.id).toBe(BC5);
    expect(at.options.map((o) => o.id)).toEqual(band.nodes[BC5].children);
    expect(at.onBoard).toBe(false);
  });

  it("stepped back from a deeper selection: the replies of the node at that ply, not the selected node's", () => {
    const deep = 'f8c5.c2c3.g8f6.d2d4';
    expect(optionsAt(italian, band, deep, 6).node.id).toBe(BC5);
    expect(optionsAt(italian, band, deep, 6).onBoard).toBe(true);
    expect(optionsAt(italian, band, deep, 4).node.id).toBe('root');
    expect(optionsAt(italian, band, deep, 8).node.id).toBe(deep);
  });

  it('a leaf: no options (the end of the line), at its reply and at your move alike', () => {
    const leaf = 'f8c5.c2c3.h7h6.d2d4';
    expect(band.nodes[leaf].children).toEqual([]);
    for (const cursor of [7, 8]) {
      const at = optionsAt(italian, band, leaf, cursor);
      expect(at.node.id, `cursor ${cursor}`).toBe(leaf);
      expect(at.options, `cursor ${cursor}`).toEqual([]);
    }
  });

  it("as Black: White's replies at the root (1.e4 c5), each with your answer", () => {
    const sicilian = JSON.parse(
      readFileSync(new URL('../data/sicilian.tree.json', import.meta.url), 'utf8'),
    ) as OpeningTree;
    const sBand = sicilian.bands.find((b) => b.bandId === '1400-1600') as BandTree;
    const at = optionsAt(sicilian, sBand, 'root', 1);
    expect(at.onBoard).toBe(true);
    expect(at.options.map(({ reply, yourMove, from, to }) => ({ reply, yourMove, from, to }))).toEqual([
      { reply: '2.Nf3', yourMove: '2…Nc6', from: 'g1', to: 'f3' },
      { reply: '2.Bc4', yourMove: '2…e6', from: 'f1', to: 'c4' },
      { reply: '2.d4', yourMove: '2…cxd4', from: 'd2', to: 'd4' },
      { reply: '2.Nc3', yourMove: '2…Nc6', from: 'b1', to: 'c3' },
      { reply: '2.c3', yourMove: '2…Nc6', from: 'c2', to: 'c3' },
    ]);
  });

  it('a reply the tree has no move of yours after: no your-move label', () => {
    // The Italian's root with one reply, 3…Nf6, and no 4th move of yours below it.
    const root = { ...band.nodes.root, children: ['g8f6'] };
    const nf6 = {
      ...band.nodes['g8f6.f3g5'],
      id: 'g8f6',
      parentId: 'root',
      ply: 6,
      learnerMove: null,
      children: [],
    };
    const small: BandTree = { ...band, nodes: { root, g8f6: nf6 } };
    const [only] = optionsAt(italian, small, 'root', 4).options;
    expect(only).toMatchObject({ id: 'g8f6', reply: '3…Nf6', yourMove: null, yourMoveSan: null, from: 'g8', to: 'f6' });
  });
});

// The arrows: one per option; react-chessboard v5 takes one width for every arrow, so popularity shows as
// opacity (the colour's alpha); the hovered option's arrow is the accent colour (--accent #1d4ed8), on top.

const option = (id: string, uci: string, share: number): ReplyOption => ({
  id,
  replySan: id,
  reply: id,
  share,
  yourMoveSan: null,
  yourMove: null,
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
});
const OPTIONS = [option('Bc5', 'f8c5', 0.5), option('Nf6', 'g8f6', 0.3), option('h6', 'h7h6', 0.05)];

/** [r, g, b, a] of an `rgb()`/`rgba()` colour string. */
function rgba(colour: string): number[] {
  const m = /^rgba?\(([^)]+)\)$/.exec(colour);
  if (!m) throw new Error(`not an rgb(a) colour: ${colour}`);
  const parts = m[1].split(',').map(Number);
  return parts.length === 3 ? [...parts, 1] : parts;
}

describe('optionArrows', () => {
  it("one arrow per option on its reply's squares, in option order, when nothing is hovered", () => {
    expect(optionArrows(OPTIONS, null).map(({ startSquare, endSquare }) => `${startSquare}${endSquare}`)).toEqual(['f8c5', 'g8f6', 'h7h6']);
  });

  it('the most popular reply is the most opaque, and opacity falls with share; none vanishes or is solid', () => {
    const alphas = optionArrows(OPTIONS, null).map((a) => rgba(a.color)[3]);
    expect(alphas[0]).toBeGreaterThan(alphas[1]);
    expect(alphas[1]).toBeGreaterThan(alphas[2]);
    for (const a of alphas) {
      expect(a).toBeGreaterThanOrEqual(0.2);
      expect(a).toBeLessThan(1);
    }
  });

  it('unhovered arrows share one ink colour (--text #1c1917), only their alpha differs', () => {
    for (const a of optionArrows(OPTIONS, null)) expect(rgba(a.color).slice(0, 3)).toEqual([28, 25, 23]);
  });

  it('the hovered option: its arrow in the accent colour, drawn last so it sits on top; the others unchanged', () => {
    const plain = optionArrows(OPTIONS, null);
    const arrows = optionArrows(OPTIONS, 'Nf6');
    expect(arrows.map((a) => a.startSquare)).toEqual(['f8', 'h7', 'g8']);
    expect(rgba(arrows[2].color).slice(0, 3)).toEqual([29, 78, 216]);
    expect(rgba(arrows[2].color)[3]).toBeGreaterThan(rgba(plain[0].color)[3]);
    expect(arrows.slice(0, 2)).toEqual([plain[0], plain[2]]);
  });

  it('a hovered id that is not among the options highlights nothing', () => {
    expect(optionArrows(OPTIONS, 'gone')).toEqual(optionArrows(OPTIONS, null));
  });

  it('no options, no arrows', () => {
    expect(optionArrows([], null)).toEqual([]);
  });
});
