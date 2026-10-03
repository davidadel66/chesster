import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import treeJson from './italian.tree.json';
import { BANDS, ITALIAN, SPEEDS, TREE_PARAMS } from '../openings';
import type { BandConfig } from '../openings';
import { lineMoves } from '../tree/format';
import type { BandTree, OpeningTree, TreeNode } from '../tree/types';

// Invariants on the REAL committed data (spec §5.1, `src/data/italian.tree.test.ts`).

const TREE = treeJson as OpeningTree;
const P = TREE_PARAMS;
const EPS = 1e-9;

const TRUNK_SAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** Lichess's king-takes-rook castling encoding — must never be stored (CLAUDE.md gotcha). */
const ROOK_CASTLING = ['e1h1', 'e1a1', 'e8h8', 'e8a8'];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getBand(id: BandConfig['id']): BandTree {
  const band = TREE.bands.find((b) => b.bandId === id);
  if (!band) throw new Error(`band ${id} missing from italian.tree.json`);
  return band;
}

/** Plays a standard-UCI move with chess.js, rethrowing an illegal move with context. */
function playUci(chess: Chess, uci: string, ctx: string) {
  const before = chess.fen();
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    throw new Error(`${ctx}: illegal move ${uci} at ${before}`);
  }
}

function fenAfter(ucis: string[]): string {
  const chess = new Chess();
  for (const u of ucis) playUci(chess, u, 'trunk replay');
  return chess.fen();
}

function nonRoot(band: BandTree): (TreeNode & { parentId: string })[] {
  return Object.values(band.nodes).filter((n): n is TreeNode & { parentId: string } => n.id !== 'root');
}

/** Ancestors from the root's child down to `node` (inclusive); root excluded. */
function pathFromRoot(band: BandTree, node: TreeNode): TreeNode[] {
  const path: TreeNode[] = [];
  let cur: TreeNode | undefined = node;
  const seen = new Set<string>();
  while (cur && cur.id !== 'root') {
    if (seen.has(cur.id)) throw new Error(`cycle through ${cur.id}`);
    seen.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId === null ? undefined : band.nodes[cur.parentId];
  }
  if (!cur) throw new Error(`${node.id} does not reach root`);
  return path;
}

/** The node's own standard-UCI moves: opponent move, then learner move if present. */
function ownUcis(n: TreeNode): string[] {
  const own: string[] = [];
  if (n.opponentMove) own.push(n.opponentMove.uci);
  if (n.learnerMove) own.push(n.learnerMove.uci);
  return own;
}

// ---------------------------------------------------------------------------
// Whole-file fields
// ---------------------------------------------------------------------------

describe('italian.tree.json — top level', () => {
  it('has exactly 3 bands, in BANDS order, with matching id, label and ratings', () => {
    expect(TREE.bands).toHaveLength(3);
    expect(TREE.bands.map((b) => b.bandId)).toEqual(BANDS.map((b) => b.id));
    TREE.bands.forEach((b, i) => {
      expect(b.label).toBe(BANDS[i].label);
      expect(b.ratings).toEqual(BANDS[i].ratings);
      expect(b.rootId).toBe('root');
    });
  });

  it('records the Italian opening, its trunk, and trunkSan = e4 e5 Nf3 Nc6 Bc4', () => {
    expect(TREE.openingId).toBe(ITALIAN.id);
    expect(TREE.name).toBe('Italian Game');
    expect(TREE.learner).toBe('white');
    expect(TREE.trunk).toEqual(ITALIAN.trunk);
    expect(TREE.trunkSan).toEqual(TRUNK_SAN);
  });

  it('params equal TREE_PARAMS and speeds equal SPEEDS', () => {
    expect(TREE.params).toEqual(TREE_PARAMS);
    expect(TREE.speeds).toEqual(SPEEDS);
  });

  it('generatedAt is an ISO timestamp', () => {
    expect(typeof TREE.generatedAt).toBe('string');
    expect(new Date(TREE.generatedAt).toISOString()).toBe(TREE.generatedAt);
  });

  it('trunk UCIs are well-formed and never king-takes-rook castling', () => {
    for (const u of TREE.trunk) {
      expect(u).toMatch(UCI_RE);
      expect(ROOK_CASTLING).not.toContain(u);
    }
  });
});

// ---------------------------------------------------------------------------
// Per-band invariants
// ---------------------------------------------------------------------------

describe.each(BANDS)('italian.tree.json — band $id', (cfg) => {
  it('has 15–150 nodes, each keyed by its own id', () => {
    const band = getBand(cfg.id);
    const entries = Object.entries(band.nodes);
    expect(entries.length).toBeGreaterThanOrEqual(15);
    expect(entries.length).toBeLessThanOrEqual(150);
    for (const [key, n] of entries) expect(n.id, `key ${key}`).toBe(key);
  });

  it('root is well-formed: trunk position, ply 5, pathShare 1, no moves, ≥ 2 children', () => {
    const band = getBand(cfg.id);
    const root = band.nodes.root;
    expect(root).toBeDefined();
    expect(root.id).toBe('root');
    expect(root.parentId).toBeNull();
    expect(root.depth).toBe(0);
    expect(root.ply).toBe(ITALIAN.trunk.length);
    expect(root.fen).toBe(fenAfter(ITALIAN.trunk));
    expect(root.opponentMove).toBeNull();
    expect(root.learnerMove).toBeNull();
    expect(root.pathShare).toBe(1);
    expect(root.children.length).toBeGreaterThanOrEqual(2);
    // An expanded root implies total(rootPos) ≥ minGames.
    expect(root.games).toBeGreaterThanOrEqual(P.minGames);
  });

  it('only the root lacks a parent or an opponent move', () => {
    const band = getBand(cfg.id);
    for (const n of Object.values(band.nodes)) {
      if (n.id === 'root') continue;
      expect(n.parentId, n.id).not.toBeNull();
      expect(n.opponentMove, n.id).not.toBeNull();
    }
  });

  it("every non-root node's parent exists, lists it exactly once, and is one level up", () => {
    const band = getBand(cfg.id);
    for (const n of nonRoot(band)) {
      const parent = band.nodes[n.parentId];
      expect(parent, `parent of ${n.id}`).toBeDefined();
      expect(parent.children.filter((c) => c === n.id), `${parent.id} lists ${n.id}`).toHaveLength(1);
      expect(n.depth, n.id).toBe(parent.depth + 1);
    }
  });

  it('every listed child exists and points back to its parent; no duplicates', () => {
    const band = getBand(cfg.id);
    for (const n of Object.values(band.nodes)) {
      expect(new Set(n.children).size, `${n.id} children unique`).toBe(n.children.length);
      for (const c of n.children) {
        const child = band.nodes[c];
        expect(child, `${n.id} → ${c} exists`).toBeDefined();
        expect(child.parentId, c).toBe(n.id);
      }
    }
  });

  it('every node is reachable from the root (no orphans, no cycles)', () => {
    const band = getBand(cfg.id);
    const seen = new Set<string>();
    const stack = ['root'];
    while (stack.length) {
      const id = stack.pop() as string;
      expect(seen.has(id), `visited ${id} twice`).toBe(false);
      seen.add(id);
      stack.push(...(band.nodes[id]?.children ?? []));
    }
    expect([...seen].sort()).toEqual(Object.keys(band.nodes).sort());
  });

  it('children are ordered by opponentMove.games descending, at most maxChildren', () => {
    const band = getBand(cfg.id);
    for (const n of Object.values(band.nodes)) {
      expect(n.children.length, n.id).toBeLessThanOrEqual(P.maxChildren);
      const games = n.children.map((c) => band.nodes[c].opponentMove?.games ?? NaN);
      for (let i = 1; i < games.length; i++) {
        expect(games[i], `${n.id} children[${i}]`).toBeLessThanOrEqual(games[i - 1]);
      }
    }
  });

  it('minShare ≤ share ≤ 1, and games = opponentMove.games', () => {
    const band = getBand(cfg.id);
    for (const n of nonRoot(band)) {
      const om = n.opponentMove as NonNullable<TreeNode['opponentMove']>;
      expect(om.share, n.id).toBeGreaterThanOrEqual(P.minShare);
      expect(om.share, n.id).toBeLessThanOrEqual(1);
      expect(om.games, n.id).toBeGreaterThan(0);
      expect(n.games, n.id).toBe(om.games);
    }
  });

  it("siblings' shares are games / the same position total (root children: games / root.games)", () => {
    const band = getBand(cfg.id);
    for (const n of Object.values(band.nodes)) {
      const kids = n.children.map((c) => band.nodes[c].opponentMove as NonNullable<TreeNode['opponentMove']>);
      const sum = kids.reduce((s, k) => s + k.share, 0);
      expect(sum, `${n.id} children share sum`).toBeLessThanOrEqual(1 + EPS);
      // share_i = games_i / T for one T  ⇒  share_i·games_0 = share_0·games_i
      for (const k of kids.slice(1)) {
        const lhs = k.share * kids[0].games;
        const rhs = kids[0].share * k.games;
        expect(Math.abs(lhs - rhs), `${n.id}: ${k.uci} vs ${kids[0].uci}`).toBeLessThanOrEqual(EPS * Math.max(lhs, rhs, 1));
      }
      if (n.id === 'root') {
        for (const k of kids) {
          expect(Math.abs(k.share - k.games / n.games), `root child ${k.uci}`).toBeLessThanOrEqual(EPS);
        }
      }
    }
  });

  it("pathShare = product of the opponent shares from the root's child down to the node (±1e-9)", () => {
    const band = getBand(cfg.id);
    for (const n of nonRoot(band)) {
      const product = pathFromRoot(band, n).reduce((p, a) => p * (a.opponentMove?.share ?? NaN), 1);
      expect(Math.abs(n.pathShare - product), n.id).toBeLessThanOrEqual(EPS);
      expect(Math.abs(n.pathShare - band.nodes[n.parentId].pathShare * (n.opponentMove?.share ?? NaN)), n.id)
        .toBeLessThanOrEqual(EPS);
    }
  });

  it('depth ≤ maxDepth; only nodes with a learnerMove, depth < maxDepth and pathShare ≥ minPathShare have children', () => {
    const band = getBand(cfg.id);
    for (const n of Object.values(band.nodes)) {
      expect(n.depth, n.id).toBeLessThanOrEqual(P.maxDepth);
      if (n.id === 'root' || n.children.length === 0) continue;
      expect(n.learnerMove, `${n.id} has children so must have a learnerMove`).not.toBeNull();
      expect(n.depth, n.id).toBeLessThan(P.maxDepth);
      expect(n.pathShare, n.id).toBeGreaterThanOrEqual(P.minPathShare);
    }
  });

  it("ids are the parent's id prefix plus the node's own '.'-joined UCIs", () => {
    const band = getBand(cfg.id);
    for (const n of nonRoot(band)) {
      const prefix = n.parentId === 'root' ? '' : n.parentId + '.';
      expect(n.id).toBe(prefix + ownUcis(n).join('.'));
    }
  });

  it('no stored UCI is malformed or king-takes-rook castling (e1h1, e1a1, e8h8, e8a8)', () => {
    const band = getBand(cfg.id);
    for (const n of nonRoot(band)) {
      for (const u of ownUcis(n)) {
        expect(u, n.id).toMatch(UCI_RE);
        expect(ROOK_CASTLING, n.id).not.toContain(u);
      }
    }
  });

  it("each node's moves are legal from its parent's fen, Black then White, with chess.js SAN; fen and ply follow", () => {
    const band = getBand(cfg.id);
    for (const n of nonRoot(band)) {
      const parent = band.nodes[n.parentId];
      const chess = new Chess(parent.fen);
      const om = n.opponentMove as NonNullable<TreeNode['opponentMove']>;
      const opp = playUci(chess, om.uci, `${n.id} opponentMove`);
      expect(opp.color, `${n.id} opponent is Black`).toBe('b');
      expect(opp.san, n.id).toBe(om.san);
      if (n.learnerMove) {
        const learn = playUci(chess, n.learnerMove.uci, `${n.id} learnerMove`);
        expect(learn.color, `${n.id} learner is White`).toBe('w');
        expect(learn.san, n.id).toBe(n.learnerMove.san);
        expect(n.learnerMove.games, n.id).toBeGreaterThan(0);
      }
      expect(chess.fen(), n.id).toBe(n.fen);
      expect(n.ply, n.id).toBe(parent.ply + (n.learnerMove ? 2 : 1));
    }
  });

  it("replaying lineMoves(tree, band, id) from the initial position reproduces every node's fen and ply", () => {
    const band = getBand(cfg.id);
    for (const n of Object.values(band.nodes)) {
      const line = lineMoves(TREE, band, n.id);
      const expectedUcis = [...TREE.trunk, ...pathFromRoot(band, n).flatMap(ownUcis)];
      expect(line.map((m) => m.uci), n.id).toEqual(expectedUcis);
      expect(line.length, `${n.id} ply`).toBe(n.ply);
      const chess = new Chess();
      line.forEach((m, i) => {
        const mv = playUci(chess, m.uci, `${n.id} line[${i}]`);
        expect(mv.san, `${n.id} line[${i}] san`).toBe(m.san);
        expect(chess.fen(), `${n.id} line[${i}] fen`).toBe(m.fen);
      });
      expect(chess.fen(), `${n.id} final fen`).toBe(n.fen);
    }
  });

  it('opening is null or a non-empty { eco, name }', () => {
    const band = getBand(cfg.id);
    for (const n of Object.values(band.nodes)) {
      if (n.opening === null) continue;
      expect(typeof n.opening.eco, n.id).toBe('string');
      expect(n.opening.eco.length, n.id).toBeGreaterThan(0);
      expect(typeof n.opening.name, n.id).toBe('string');
      expect(n.opening.name.length, n.id).toBeGreaterThan(0);
    }
  });
});
