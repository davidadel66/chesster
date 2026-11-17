/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { AVAILABLE, BANDS, OPENINGS, SPEEDS, treeParams } from '../openings';
import type { BandConfig, OpeningConfig, OpeningId } from '../openings';
import { bandLine, lineMoves } from '../tree/format';
import type { BandTree, OpeningTree, TreeNode } from '../tree/types';

// Invariants on the REAL committed data, for every OPENINGS entry whose `src/data/<id>.tree.json`
// exists (multi-opening spec §5; generalized from the Italian-only opening-tree spec §5.1 test).
// Per-opening expectations come from the config: trunkSan is derived by replaying config.trunk.

const EPS = 1e-9;

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** Lichess's king-takes-rook castling encoding — must never be stored (CLAUDE.md gotcha). */
const ROOK_CASTLING = ['e1h1', 'e1a1', 'e8h8', 'e8a8'];

/**
 * Drift guard (black-openings spec "Drift guard"): your allowed answers to White's replies at the root, for each Black
 * opening whose trunk ends on your move. An answer outside its list means the build must stop and report, never be
 * tuned past; a sound main-line answer may be added, with the reason given in the commit message.
 */
const EXPECTED_ANSWERS: Partial<Record<OpeningId, string[]>> = {
  'kings-pawn': ['Nc6', 'Nf6', 'exd4', 'exf4', 'd5', 'd6', 'Qe7', 'g6'],
  sicilian: ['Nc6', 'd6', 'e6', 'cxd4', 'a6', 'Nf6', 'g6'],
  french: ['d5', 'c5'],
  'caro-kann': ['d5'],
  scandinavian: ['Qxd5', 'Nf6', 'd4', 'c5', 'dxe4', 'Bg4'],
  'queens-pawn': ['e6', 'Nf6', 'c6', 'dxc4', 'Nc6', 'c5', 'Bf5'],
  dutch: ['Nf6', 'e6', 'fxe4', 'g6', 'd6'],
};

const treeUrl = (id: string): URL => new URL(`./${id}.tree.json`, import.meta.url);
/** OPENINGS entries with a committed tree file. */
const PRESENT: OpeningConfig[] = OPENINGS.filter((o) => existsSync(treeUrl(o.id)));

function loadTree(id: string): OpeningTree {
  return JSON.parse(readFileSync(treeUrl(id), 'utf8')) as OpeningTree;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getBand(tree: OpeningTree, id: BandConfig['id']): BandTree {
  const band = tree.bands.find((b) => b.bandId === id);
  if (!band) throw new Error(`band ${id} missing from ${tree.openingId}.tree.json`);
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

/** The side to move after the trunk. */
function turnAfter(ucis: string[]): 'white' | 'black' {
  return new Chess(fenAfter(ucis)).turn() === 'w' ? 'white' : 'black';
}

/** SAN of a standard-UCI trunk, replayed with chess.js from the initial position. */
function sanOf(ucis: string[]): string[] {
  const chess = new Chess();
  return ucis.map((u) => playUci(chess, u, 'trunk replay').san);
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
// Which openings are checked
// ---------------------------------------------------------------------------

describe('tree files checked', () => {
  it('every AVAILABLE opening has a tree file (so it is checked below)', () => {
    const present = new Set<string>(PRESENT.map((o) => o.id));
    for (const id of AVAILABLE) expect(present.has(id), `${id}.tree.json`).toBe(true);
    expect(present.has('italian')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Whole-file fields
// ---------------------------------------------------------------------------

describe.each(PRESENT)('$id.tree.json — top level', (cfg) => {
  const TREE = loadTree(cfg.id);

  it('has exactly 3 bands, in BANDS order, with matching id, label and ratings', () => {
    expect(TREE.bands).toHaveLength(3);
    expect(TREE.bands.map((b) => b.bandId)).toEqual(BANDS.map((b) => b.id));
    TREE.bands.forEach((b, i) => {
      expect(b.label).toBe(BANDS[i].label);
      expect(b.ratings).toEqual(BANDS[i].ratings);
      expect(b.rootId).toBe('root');
    });
  });

  it("records the config's id, name, learner and trunk, and trunkSan = the trunk replayed with chess.js", () => {
    expect(TREE.openingId).toBe(cfg.id);
    expect(TREE.name).toBe(cfg.name);
    expect(TREE.learner).toBe(cfg.learner);
    expect(TREE.trunk).toEqual(cfg.trunk);
    expect(TREE.trunkSan).toEqual(sanOf(cfg.trunk));
  });

  it("params equal the opening's merged parameters (shared plus its override) and speeds equal SPEEDS", () => {
    // Until ticket 05 (one-tree) rebuilds the data: it was built under ADR 0001's your-move params, so the new
    // pickMargin is absent and the retired ones linger; every other param must match. Ticket 05 restores toEqual.
    const { pickMargin, ...rest } = treeParams(cfg);
    expect(pickMargin).toBe(20);
    expect(TREE.params).toMatchObject(rest);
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

describe.each(PRESENT)('$id.tree.json', (cfg) => {
  const TREE = loadTree(cfg.id);
  const P = treeParams(cfg); // the cutoffs this opening's tree was built with

  describe.each(BANDS)('band $id', (bandCfg) => {
    it('has 15–150 nodes, each keyed by its own id', () => {
      const band = getBand(TREE, bandCfg.id);
      const entries = Object.entries(band.nodes);
      expect(entries.length).toBeGreaterThanOrEqual(15);
      expect(entries.length).toBeLessThanOrEqual(150);
      for (const [key, n] of entries) expect(n.id, `key ${key}`).toBe(key);
    });

    it('root is well-formed: band-line position, ply = band-line length, pathShare 1, no opponent move, ≥ 2 children', () => {
      const band = getBand(TREE, bandCfg.id);
      const root = band.nodes.root;
      expect(root).toBeDefined();
      expect(root.id).toBe('root');
      expect(root.parentId).toBeNull();
      expect(root.depth).toBe(0);
      const line = bandLine(TREE, band);
      expect(line.slice(0, cfg.trunk.length)).toEqual(cfg.trunk);
      expect(root.ply).toBe(line.length);
      expect(root.fen).toBe(fenAfter(line));
      expect(root.opponentMove).toBeNull();
      expect(root.pathShare).toBe(1);
      // ≥ 2 opponent replies at the root (after your first move, if the root carries one).
      expect(root.children.length).toBeGreaterThanOrEqual(2);
      // An expanded root implies its position (after your first move, if any) has ≥ minGames games.
      expect(root.games).toBeGreaterThanOrEqual(P.minGames);
    });

    // No shipped opening has you to move after its trunk (ADR 0002), so every opening takes the first branch today;
    // the second keeps a root that carries your first move checked for future "as White" versions of Black's openings.
    it("root's first move: none when the opponent is to move after the trunk; else present and legal", () => {
      const band = getBand(TREE, bandCfg.id);
      const first = band.nodes.root.learnerMove;
      if (turnAfter(cfg.trunk) !== cfg.learner) {
        expect(first).toBeNull();
        return;
      }
      expect(first, 'the root carries your first move').not.toBeNull();
      const move = first as NonNullable<TreeNode['learnerMove']>;
      expect(move.uci).toMatch(UCI_RE);
      expect(ROOK_CASTLING).not.toContain(move.uci);
      const chess = new Chess(fenAfter(cfg.trunk));
      const played = playUci(chess, move.uci, 'root learnerMove');
      expect(played.color).toBe(cfg.learner[0]);
      expect(played.san).toBe(move.san);
      expect(move.games).toBeGreaterThan(0);
      expect(move.share).toBeGreaterThan(0);
      expect(move.share).toBeLessThanOrEqual(1);
    });

    it('only the root lacks a parent or an opponent move', () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of Object.values(band.nodes)) {
        if (n.id === 'root') continue;
        expect(n.parentId, n.id).not.toBeNull();
        expect(n.opponentMove, n.id).not.toBeNull();
        expect(n.learnerMove ?? {}, `${n.id}: only the root's first move carries a share`).not.toHaveProperty('share');
      }
    });

    it("every non-root node's parent exists, lists it exactly once, and is one level up", () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of nonRoot(band)) {
        const parent = band.nodes[n.parentId];
        expect(parent, `parent of ${n.id}`).toBeDefined();
        expect(parent.children.filter((c) => c === n.id), `${parent.id} lists ${n.id}`).toHaveLength(1);
        expect(n.depth, n.id).toBe(parent.depth + 1);
      }
    });

    it('every listed child exists and points back to its parent; no duplicates', () => {
      const band = getBand(TREE, bandCfg.id);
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
      const band = getBand(TREE, bandCfg.id);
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
      const band = getBand(TREE, bandCfg.id);
      for (const n of Object.values(band.nodes)) {
        expect(n.children.length, n.id).toBeLessThanOrEqual(P.maxChildren);
        const games = n.children.map((c) => band.nodes[c].opponentMove?.games ?? NaN);
        for (let i = 1; i < games.length; i++) {
          expect(games[i], `${n.id} children[${i}]`).toBeLessThanOrEqual(games[i - 1]);
        }
      }
    });

    it('minShare ≤ share ≤ 1, and games = opponentMove.games', () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of nonRoot(band)) {
        const om = n.opponentMove as NonNullable<TreeNode['opponentMove']>;
        expect(om.share, n.id).toBeGreaterThanOrEqual(P.minShare);
        expect(om.share, n.id).toBeLessThanOrEqual(1);
        expect(om.games, n.id).toBeGreaterThan(0);
        expect(n.games, n.id).toBe(om.games);
      }
    });

    it("siblings' shares are games / the same position total (root children: games / root.games)", () => {
      const band = getBand(TREE, bandCfg.id);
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
      const band = getBand(TREE, bandCfg.id);
      for (const n of nonRoot(band)) {
        const product = pathFromRoot(band, n).reduce((p, a) => p * (a.opponentMove?.share ?? NaN), 1);
        expect(Math.abs(n.pathShare - product), n.id).toBeLessThanOrEqual(EPS);
        expect(Math.abs(n.pathShare - band.nodes[n.parentId].pathShare * (n.opponentMove?.share ?? NaN)), n.id)
          .toBeLessThanOrEqual(EPS);
      }
    });

    it('depth ≤ maxDepth; only nodes with a learnerMove, depth < maxDepth and pathShare ≥ minPathShare have children', () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of Object.values(band.nodes)) {
        expect(n.depth, n.id).toBeLessThanOrEqual(P.maxDepth);
        if (n.id === 'root' || n.children.length === 0) continue;
        expect(n.learnerMove, `${n.id} has children so must have a learnerMove`).not.toBeNull();
        expect(n.depth, n.id).toBeLessThan(P.maxDepth);
        expect(n.pathShare, n.id).toBeGreaterThanOrEqual(P.minPathShare);
      }
    });

    it("ids are the parent's id prefix plus the node's own '.'-joined UCIs", () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of nonRoot(band)) {
        const prefix = n.parentId === 'root' ? '' : n.parentId + '.';
        expect(n.id).toBe(prefix + ownUcis(n).join('.'));
      }
    });

    it('no stored UCI is malformed or king-takes-rook castling (e1h1, e1a1, e8h8, e8a8)', () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of nonRoot(band)) {
        for (const u of ownUcis(n)) {
          expect(u, n.id).toMatch(UCI_RE);
          expect(ROOK_CASTLING, n.id).not.toContain(u);
        }
      }
    });

    it("each node's moves are legal from its parent's fen, opponent then you, with chess.js SAN; fen and ply follow", () => {
      const band = getBand(TREE, bandCfg.id);
      const you = cfg.learner === 'white' ? 'w' : 'b';
      for (const n of nonRoot(band)) {
        const parent = band.nodes[n.parentId];
        const chess = new Chess(parent.fen);
        const om = n.opponentMove as NonNullable<TreeNode['opponentMove']>;
        const opp = playUci(chess, om.uci, `${n.id} opponentMove`);
        expect(opp.color, `${n.id} opponent moves`).not.toBe(you);
        expect(opp.san, n.id).toBe(om.san);
        if (n.learnerMove) {
          const learn = playUci(chess, n.learnerMove.uci, `${n.id} learnerMove`);
          expect(learn.color, `${n.id} you move`).toBe(you);
          expect(learn.san, n.id).toBe(n.learnerMove.san);
          expect(n.learnerMove.games, n.id).toBeGreaterThan(0);
        }
        expect(chess.fen(), n.id).toBe(n.fen);
        expect(n.ply, n.id).toBe(parent.ply + (n.learnerMove ? 2 : 1));
      }
    });

    it("replaying lineMoves(tree, band, id) from the initial position reproduces every node's fen and ply", () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of Object.values(band.nodes)) {
        const line = lineMoves(TREE, band, n.id);
        const expectedUcis = [...bandLine(TREE, band), ...pathFromRoot(band, n).flatMap(ownUcis)];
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

    it('mistakes (gamification "Deviation drills"): legal from the node, not a reply, common enough, most played first, at most maxMistakes, each punish legal and the gain at least minMistakeGain', () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of Object.values(band.nodes)) {
        const mistakes = n.mistakes ?? [];
        expect(mistakes.length, n.id).toBeLessThanOrEqual(P.maxMistakes);
        const replies = new Set(n.children.map((id) => band.nodes[id].opponentMove?.uci));
        let lastGames = Infinity;
        for (const m of mistakes) {
          const ctx = `${bandCfg.id}/${n.id} ${m.san}`;
          expect(UCI_RE.test(m.uci), ctx).toBe(true);
          expect(ROOK_CASTLING, ctx).not.toContain(m.uci);
          expect(replies.has(m.uci), `${ctx}: a mistake is never a reply`).toBe(false);
          expect(m.share, ctx).toBeGreaterThanOrEqual(P.minMistakeShare - EPS);
          expect(m.games, ctx).toBeGreaterThanOrEqual(P.minGames);
          expect(m.games, `${ctx}: most played first`).toBeLessThanOrEqual(lastGames);
          lastGames = m.games;
          expect(m.gain, ctx).toBeGreaterThanOrEqual(P.minMistakeGain);
          expect(m.gain, ctx).toBeLessThanOrEqual(1000);
          const chess = new Chess(n.fen);
          const played = chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] });
          expect(played.san, ctx).toBe(m.san);
          const punished = chess.move({ from: m.punish.uci.slice(0, 2), to: m.punish.uci.slice(2, 4), promotion: m.punish.uci[4] });
          expect(punished.san, ctx).toBe(m.punish.san);
        }
      }
    });

    it('at least one level of the opening keeps a mistake (the engine finds punishable moves at every level in practice)', () => {
      const all = TREE.bands.flatMap((b) => Object.values(b.nodes).flatMap((n) => n.mistakes ?? []));
      expect(all.length).toBeGreaterThan(0);
    });

    it('opening is null or a non-empty { eco, name }', () => {
      const band = getBand(TREE, bandCfg.id);
      for (const n of Object.values(band.nodes)) {
        if (n.opening === null) continue;
        expect(typeof n.opening.eco, n.id).toBe('string');
        expect(n.opening.eco.length, n.id).toBeGreaterThan(0);
        expect(typeof n.opening.name, n.id).toBe('string');
        expect(n.opening.name.length, n.id).toBeGreaterThan(0);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// Black's own openings: the trunk ends on your move, so White is to move at the root
// ---------------------------------------------------------------------------

/** Black openings with a tree whose trunk ends on your move (black-openings spec "Trees for Black's own openings"). */
const BLACK_OWN: OpeningConfig[] = PRESENT.filter((o) => o.learner === 'black' && turnAfter(o.trunk) !== o.learner);

describe.each(BLACK_OWN)("$id — Black's own opening's tree", (cfg) => {
  const TREE = loadTree(cfg.id);

  it('has an expected-answers list', () => {
    expect(EXPECTED_ANSWERS[cfg.id], `EXPECTED_ANSWERS['${cfg.id}']`).toBeDefined();
  });

  describe.each(BANDS)('band $id', (bandCfg) => {
    it('White is to move at the root, which carries no first move', () => {
      const root = getBand(TREE, bandCfg.id).nodes.root;
      expect(new Chess(root.fen).turn()).toBe('w');
      expect(root.learnerMove).toBeNull();
      expect(root.ply).toBe(cfg.trunk.length);
    });

    it('has at least 2 White replies at the root', () => {
      const band = getBand(TREE, bandCfg.id);
      const replies = band.nodes.root.children.map((c) => band.nodes[c].opponentMove);
      expect(replies.length).toBeGreaterThanOrEqual(2);
      for (const r of replies) expect(r, 'a root reply has an opponent move').not.toBeNull();
    });

    it("your answer to each of White's root replies is in the expected-answers table (drift guard)", () => {
      const band = getBand(TREE, bandCfg.id);
      const allowed = EXPECTED_ANSWERS[cfg.id] ?? [];
      const drifted = band.nodes.root.children
        .map((c) => band.nodes[c])
        .filter((n) => n.learnerMove !== null && !allowed.includes(n.learnerMove.san))
        .map((n) => `${n.opponentMove?.san} → ${n.learnerMove?.san}`);
      expect(drifted, `answers outside ${JSON.stringify(allowed)}`).toEqual([]);
    });
  });
});
