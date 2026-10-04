/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import { AVAILABLE } from '../openings';
import { learnerRepliesTo, showableMoves } from '../tree/annotations';
import { formatLine, moveLabel } from '../tree/format';
import type { NoteTable, OpeningTree, ShowableMove, TreeNode } from '../tree/types';

// Invariants on the REAL committed notes (spec study-board §4.5 "Notes", "Notes file format",
// "Note writing rules"), for every AVAILABLE opening (multi-opening spec §5). Notes are per opening
// and never merged. Every content check collects ALL offending notes into one assertion, so a
// content author sees every note to fix in a single run. Each entry reads
//   `<move label> in <line> [key=<moveKey>]: <what is wrong> — "<note>"`.

const MIN_LEN = 60;
const MAX_LEN = 220;

const dataUrl = (id: string, kind: 'tree' | 'notes'): URL => new URL(`./${id}.${kind}.json`, import.meta.url);

// ---------------------------------------------------------------------------
// Opening-independent helpers
// ---------------------------------------------------------------------------

/** Spec §4.1: the first 4 space-separated FEN fields. Re-derived here so coverage is checked independently. */
const posKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const mvKey = (fenBefore: string, uci: string): string => `${posKey(fenBefore)}|${uci}`;

function playUci(chess: Chess, uci: string, ctx: string) {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    throw new Error(`${ctx}: illegal move ${uci} at ${chess.fen()}`);
  }
}

/**
 * Every (position, move) the tree contains, derived straight from the tree with chess.js — the trunk,
 * then each node's opponent move (from its parent's fen) and learner move — along with the White SANs
 * that immediately follow each Black move. Independent of `showableMoves`/`learnerRepliesTo`, so the
 * coverage and give-away checks can't pass vacuously if those helpers return too little.
 */
function deriveFromTree(tree: OpeningTree): { keys: Set<string>; replies: Map<string, Set<string>> } {
  const keys = new Set<string>();
  const replies = new Map<string, Set<string>>();
  const addReply = (blackKey: string, san: string) => {
    if (!replies.has(blackKey)) replies.set(blackKey, new Set());
    (replies.get(blackKey) as Set<string>).add(san);
  };

  const chess = new Chess(DEFAULT_POSITION);
  let prevBlackKey: string | null = null;
  tree.trunk.forEach((uci, i) => {
    const key = mvKey(chess.fen(), uci);
    const mv = playUci(chess, uci, `trunk[${i}]`);
    keys.add(key);
    if (prevBlackKey) addReply(prevBlackKey, mv.san);
    prevBlackKey = mv.color === 'b' ? key : null;
  });

  for (const band of tree.bands) {
    for (const n of Object.values(band.nodes) as TreeNode[]) {
      if (n.parentId === null || !n.opponentMove) continue;
      const parent = band.nodes[n.parentId];
      const pos = new Chess(parent.fen);
      const oppKey = mvKey(pos.fen(), n.opponentMove.uci);
      playUci(pos, n.opponentMove.uci, `${band.bandId}/${n.id} opponentMove`);
      keys.add(oppKey);
      if (n.learnerMove) {
        keys.add(mvKey(pos.fen(), n.learnerMove.uci));
        addReply(oppKey, n.learnerMove.san);
      }
    }
  }
  return { keys, replies };
}

const stripCheck = (s: string): string => s.replace(/[+#]/g, '');
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Spec §4.5: SAN as a whole token, `(^|[^A-Za-z0-9])SAN([^A-Za-z0-9]|$)`, '+'/'#' stripped from both. */
function mentionsSan(note: string, san: string): boolean {
  const re = new RegExp(`(^|[^A-Za-z0-9])${escapeRe(stripCheck(san))}([^A-Za-z0-9]|$)`);
  return re.test(stripCheck(note));
}

// ---------------------------------------------------------------------------
// Checker self-tests (so the give-away check below can actually fail)
// ---------------------------------------------------------------------------

describe('opening-notes.test helpers', () => {
  it('mentionsSan matches a SAN as a whole token, ignoring + and #', () => {
    expect(mentionsSan('Black invites 4.Ng5 at once.', 'Ng5')).toBe(true);
    expect(mentionsSan('Ng5 is the sharpest try.', 'Ng5')).toBe(true);
    expect(mentionsSan('It walks into Bxf7 tricks.', 'Bxf7+')).toBe(true);
    expect(mentionsSan('It walks into Bxf7+ tricks.', 'Bxf7')).toBe(true);
    expect(mentionsSan('Black fights for d4.', 'd4')).toBe(true);
    expect(mentionsSan('After 4…Nxe4 the centre opens.', 'Nxe4')).toBe(true);
    expect(mentionsSan('The queen eyes Qd4 squares.', 'd4')).toBe(false);
    expect(mentionsSan('Black develops the knight.', 'Nf3')).toBe(false);
    expect(mentionsSan('Black prepares Ng5x.', 'Ng5')).toBe(false);
  });
});

describe('notes files checked', () => {
  it('AVAILABLE is non-empty and includes italian', () => {
    expect(AVAILABLE.length).toBeGreaterThan(0);
    expect(AVAILABLE).toContain('italian');
  });
});

// ---------------------------------------------------------------------------
// Per-opening checks
// ---------------------------------------------------------------------------

describe.each([...AVAILABLE])('%s.notes.json', (id) => {
  const TREE = JSON.parse(readFileSync(dataUrl(id, 'tree'), 'utf8')) as OpeningTree;
  const notesRaw = readFileSync(dataUrl(id, 'notes'), 'utf8');
  const notesJson: unknown = JSON.parse(notesRaw);
  const NOTES = notesJson as NoteTable;

  const SHOWABLE: ShowableMove[] = showableMoves(TREE);
  const SHOWABLE_KEYS = SHOWABLE.map((m) => m.key);
  const SHOWABLE_SET = new Set(SHOWABLE_KEYS);
  const BY_KEY = new Map(SHOWABLE.map((m) => [m.key, m]));

  function label(key: string): string {
    const m = BY_KEY.get(key);
    if (!m) return `[key=${key}]`;
    return `${moveLabel(m.plyBefore, m.san)} in ${formatLine(m.lineSan)} [key=${key}]`;
  }

  function noteEntries(): [string, string][] {
    return Object.entries(NOTES.notes);
  }

  /** Runs `check` over every note; collects `<label>: <problem> — "<note>"` for each failure. */
  function collect(check: (note: string, key: string) => string | null): string[] {
    const failures: string[] = [];
    for (const [key, note] of noteEntries()) {
      if (typeof note !== 'string') {
        failures.push(`${label(key)}: note is not a string (${JSON.stringify(note)})`);
        continue;
      }
      const problem = check(note, key);
      if (problem) failures.push(`${label(key)}: ${problem} — "${note}"`);
    }
    return failures;
  }

  /** `learnerRepliesTo` for each key, computed once and shared by the checks below. */
  const repliesCache = new Map<string, string[]>();
  function repliesFor(key: string): string[] {
    if (!repliesCache.has(key)) repliesCache.set(key, learnerRepliesTo(TREE, key));
    return repliesCache.get(key) as string[];
  }

  function openingNames(): string[] {
    const names = new Set<string>([TREE.name]);
    for (const band of TREE.bands) {
      for (const n of Object.values(band.nodes)) if (n.opening) names.add(n.opening.name);
    }
    return [...names];
  }

  // -------------------------------------------------------------------------
  // File format
  // -------------------------------------------------------------------------

  describe('file format', () => {
    it('belongs to this opening (tree openingId matches)', () => {
      expect(TREE.openingId).toBe(id);
    });

    it('is exactly { "notes": { <moveKey>: <note> } }', () => {
      expect(Object.keys(notesJson as object)).toEqual(['notes']);
      expect(typeof NOTES.notes).toBe('object');
      expect(NOTES.notes).not.toBeNull();
      expect(Array.isArray(NOTES.notes)).toBe(false);
    });

    it("is written with JSON.stringify(…, null, 2) + '\\n'", () => {
      expect(notesRaw).toBe(JSON.stringify(JSON.parse(notesRaw), null, 2) + '\n');
    });
  });

  // -------------------------------------------------------------------------
  // Coverage and order
  // -------------------------------------------------------------------------

  describe('coverage', () => {
    it('every showableMoves(TREE) key has a note, and there are no extra keys', () => {
      const missing = SHOWABLE_KEYS.filter((k) => !Object.hasOwn(NOTES.notes, k)).map((k) => `MISSING ${label(k)}`);
      const extra = Object.keys(NOTES.notes).filter((k) => !SHOWABLE_SET.has(k)).map((k) => `EXTRA [key=${k}]`);
      expect([...missing, ...extra]).toEqual([]);
    });

    it('covers every move in the tree (trunk + every opponent/learner move, derived independently with chess.js)', () => {
      const { keys } = deriveFromTree(TREE);
      expect(keys.size).toBeGreaterThan(5);
      const missing = [...keys].filter((k) => !Object.hasOwn(NOTES.notes, k)).map((k) => `MISSING ${label(k)}`);
      const extra = Object.keys(NOTES.notes).filter((k) => !keys.has(k)).map((k) => `EXTRA [key=${k}]`);
      expect([...missing, ...extra]).toEqual([]);
    });

    it('keys appear in showableMoves order', () => {
      const expected = SHOWABLE_KEYS.filter((k) => Object.hasOwn(NOTES.notes, k));
      const actual = Object.keys(NOTES.notes).filter((k) => SHOWABLE_SET.has(k));
      const misplaced: string[] = [];
      actual.forEach((k, i) => {
        if (k !== expected[i]) misplaced.push(`position ${i}: found ${label(k)}, expected ${label(expected[i])}`);
      });
      expect(misplaced).toEqual([]);
    });
  });

  // -------------------------------------------------------------------------
  // Shape of each note
  // -------------------------------------------------------------------------

  describe('every note is one plain sentence', () => {
    it('is trimmed and non-empty', () => {
      expect(
        collect((note) => {
          if (note.length === 0) return 'empty';
          if (note.trim() !== note) return 'leading/trailing whitespace';
          return null;
        }),
      ).toEqual([]);
    });

    it(`is ${MIN_LEN}–${MAX_LEN} characters long`, () => {
      expect(
        collect((note) => {
          if (note.length < MIN_LEN) return `too short (${note.length} < ${MIN_LEN} chars)`;
          if (note.length > MAX_LEN) return `too long (${note.length} > ${MAX_LEN} chars)`;
          return null;
        }),
      ).toEqual([]);
    });

    it('has no newline', () => {
      expect(collect((note) => (/[\r\n]/.test(note) ? 'contains a newline' : null))).toEqual([]);
    });

    it("ends with '.' or '!'", () => {
      expect(collect((note) => (/[.!]$/.test(note) ? null : `ends with ${JSON.stringify(note.slice(-1))}`))).toEqual([]);
    });

    it('has no internal sentence split ([.!?] then a space then an uppercase letter)', () => {
      expect(
        collect((note) => {
          const m = /[.!?] [A-Z]/.exec(note);
          return m ? `sentence split at ${JSON.stringify(m[0])} (index ${m.index})` : null;
        }),
      ).toEqual([]);
    });

    it('writes move numbers as moveLabel does (4.Ng5, 3…Nf6): no "4. Ng5", "3… Nf6" or "3...Nf6"', () => {
      expect(
        collect((note) => {
          const spaced = /\d\. [A-Za-z]/.exec(note);
          if (spaced) return `space after move-number dot ${JSON.stringify(spaced[0])}`;
          const spacedEllipsis = /\d… /.exec(note);
          if (spacedEllipsis) return `space after move-number ellipsis ${JSON.stringify(spacedEllipsis[0])}`;
          const asciiEllipsis = /\d\.\.\./.exec(note);
          if (asciiEllipsis) return `ASCII "..." instead of "…" ${JSON.stringify(asciiEllipsis[0])}`;
          return null;
        }),
      ).toEqual([]);
    });

    it('contains no eval numbers or percentages (+0.3, -1.2, 0.0, #3, 45%)', () => {
      expect(
        collect((note) => {
          const signed = /[+-]\d+\.\d/.exec(note);
          if (signed) return `eval-like number ${JSON.stringify(signed[0])}`;
          const decimal = /\d\.\d/.exec(note);
          if (decimal) return `decimal number ${JSON.stringify(decimal[0])}`;
          const mate = /#-?\d/.exec(note);
          if (mate) return `mate score ${JSON.stringify(mate[0])}`;
          const pct = /\d+%/.exec(note);
          if (pct) return `percentage ${JSON.stringify(pct[0])}`;
          return null;
        }),
      ).toEqual([]);
    });
  });

  // -------------------------------------------------------------------------
  // Opponent-move notes must not give the answer away
  // -------------------------------------------------------------------------

  // ~260 learnerRepliesTo calls over a whole tree; allow headroom beyond the 5s default.
  describe("opponent-move notes don't reveal White's reply", { timeout: 30_000 }, () => {
    it('learnerRepliesTo covers every White reply found in the tree (guards the check below against passing vacuously)', () => {
      const { replies } = deriveFromTree(TREE);
      expect(replies.size).toBeGreaterThan(2);
      const gaps: string[] = [];
      for (const [key, sans] of replies) {
        const got = repliesFor(key);
        const lacking = [...sans].filter((s) => !got.includes(s));
        if (lacking.length) gaps.push(`${label(key)}: learnerRepliesTo lacks ${lacking.join(', ')} (got [${got.join(', ')}])`);
      }
      expect(gaps).toEqual([]);
    });

    it('never names any of learnerRepliesTo(TREE, key) as a whole token', () => {
      expect(
        collect((note, key) => {
          const named = repliesFor(key).filter((san) => mentionsSan(note, san));
          return named.length ? `names White's reply ${named.join(', ')}` : null;
        }),
      ).toEqual([]);
    });

    it('Black-move notes contain no opening name from the tree (case-insensitive, full name)', () => {
      const names = openingNames();
      expect(names.length).toBeGreaterThan(0);
      expect(
        collect((note, key) => {
          if (BY_KEY.get(key)?.mover !== 'black') return null;
          const lower = note.toLowerCase();
          const hit = names.filter((name) => lower.includes(name.toLowerCase()));
          return hit.length ? `names opening ${hit.map((h) => JSON.stringify(h)).join(', ')}` : null;
        }),
      ).toEqual([]);
    });
  });
});
