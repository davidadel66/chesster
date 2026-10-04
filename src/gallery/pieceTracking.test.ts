import { describe, it, expect } from 'vitest';
import { OPENINGS } from '../openings';
import { trackPieces } from './pieceTracking';
import type { PlacedPiece } from './pieceTracking';

// openings-gallery spec §4.2 + §5: trackPieces(uciMoves) → frames; frame 0 = initial position, frame k = after k
// moves. Id = `${piece}-${startSquare}` (e.g. 'wP-e2'), stable for the whole game. Captures (incl. en passant)
// remove the piece from later frames; castling moves king AND rook; promotion keeps the id and changes `piece`;
// illegal moves throw (validated with chess.js).

/** id → `${piece}@${square}`; fails on a duplicate id or a duplicate square within one frame. */
function frameMap(frame: PlacedPiece[]): Record<string, string> {
  const out: Record<string, string> = {};
  const squares = new Set<string>();
  for (const p of frame) {
    expect(out[p.id], `duplicate id ${p.id}`).toBeUndefined();
    expect(squares.has(p.square), `two pieces on ${p.square}`).toBe(false);
    out[p.id] = `${p.piece}@${p.square}`;
    squares.add(p.square);
  }
  return out;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const BACK = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

/** The hand-written initial position, as id → `${piece}@${square}`. */
function initialMap(): Record<string, string> {
  const m: Record<string, string> = {};
  FILES.forEach((f, i) => {
    m[`w${BACK[i]}-${f}1`] = `w${BACK[i]}@${f}1`;
    m[`wP-${f}2`] = `wP@${f}2`;
    m[`bP-${f}7`] = `bP@${f}7`;
    m[`b${BACK[i]}-${f}8`] = `b${BACK[i]}@${f}8`;
  });
  return m;
}

/** `base` with each listed id moved to a new `${piece}@${square}` value, or removed (null). */
function apply(base: Record<string, string>, changes: Record<string, string | null>): Record<string, string> {
  const m = { ...base };
  for (const [id, v] of Object.entries(changes)) {
    expect(m[id], `fixture bug: ${id} not in base`).toBeDefined();
    if (v === null) delete m[id];
    else m[id] = v;
  }
  return m;
}

/** Ids whose entry differs between two frame maps (moved, removed or re-typed). */
function changedIds(before: Record<string, string>, after: Record<string, string>): string[] {
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...ids].filter((id) => before[id] !== after[id]).sort();
}

describe('trackPieces — initial frame', () => {
  it('no moves → exactly one frame, the initial position', () => {
    const frames = trackPieces([]);
    expect(frames).toHaveLength(1);
    expect(frameMap(frames[0])).toEqual(initialMap());
  });

  it('frame 0 has 32 pieces with the expected ids (e.g. wP-e2, wK-e1, bQ-d8, bN-g8)', () => {
    const f0 = trackPieces(['e2e4'])[0];
    expect(f0).toHaveLength(32);
    const m = frameMap(f0);
    expect(Object.keys(m).sort()).toEqual(Object.keys(initialMap()).sort());
    expect(m['wP-e2']).toBe('wP@e2');
    expect(m['wK-e1']).toBe('wK@e1');
    expect(m['bQ-d8']).toBe('bQ@d8');
    expect(m['bN-g8']).toBe('bN@g8');
    expect(m['wR-h1']).toBe('wR@h1');
    expect(m['bP-a7']).toBe('bP@a7');
  });

  it('every piece string is colour (w/b) + uppercase type (P N B R Q K)', () => {
    for (const p of trackPieces([])[0]) expect(p.piece).toMatch(/^[wb][PNBRQK]$/);
  });
});

describe('trackPieces — the Italian trunk', () => {
  const italian = OPENINGS.find((o) => o.id === 'italian');
  if (!italian) throw new Error('Italian missing from OPENINGS');

  it('the Italian trunk is e4 e5 Nf3 Nc6 Bc4 (fixture guard)', () => {
    expect(italian.trunk).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']);
  });

  it('returns trunk.length + 1 frames', () => {
    expect(trackPieces(italian.trunk)).toHaveLength(italian.trunk.length + 1);
  });

  it('exact squares of every piece in every frame', () => {
    const f0 = initialMap();
    const f1 = apply(f0, { 'wP-e2': 'wP@e4' });
    const f2 = apply(f1, { 'bP-e7': 'bP@e5' });
    const f3 = apply(f2, { 'wN-g1': 'wN@f3' });
    const f4 = apply(f3, { 'bN-b8': 'bN@c6' });
    const f5 = apply(f4, { 'wB-f1': 'wB@c4' });
    const frames = trackPieces(italian.trunk);
    expect(frames.map(frameMap)).toEqual([f0, f1, f2, f3, f4, f5]);
  });

  it('a normal move changes only the mover; 32 pieces throughout', () => {
    const maps = trackPieces(italian.trunk).map(frameMap);
    const movers = ['wP-e2', 'bP-e7', 'wN-g1', 'bN-b8', 'wB-f1'];
    for (let k = 1; k < maps.length; k++) {
      expect(changedIds(maps[k - 1], maps[k]), `move ${k}`).toEqual([movers[k - 1]]);
      expect(Object.keys(maps[k])).toHaveLength(32);
    }
  });

  it('frame 0 is not mutated by later moves', () => {
    const frames = trackPieces(italian.trunk);
    expect(frameMap(frames[0])).toEqual(initialMap());
  });
});

describe('trackPieces — captures', () => {
  it('1.e4 d5 2.exd5: the d-pawn is removed from frame 3 on, present before; the capturer lands on d5', () => {
    const frames = trackPieces(['e2e4', 'd7d5', 'e4d5']);
    expect(frames).toHaveLength(4);
    const maps = frames.map(frameMap);
    expect(maps[2]['bP-d7']).toBe('bP@d5');
    expect(maps[3]['bP-d7']).toBeUndefined();
    expect(maps[3]['wP-e2']).toBe('wP@d5');
    expect(frames[3]).toHaveLength(31);
    expect(changedIds(maps[2], maps[3])).toEqual(['bP-d7', 'wP-e2']);
  });

  it('a captured piece never reappears in later frames', () => {
    // 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5: bP-d7 gone from frame 3, wP-e2 gone from frame 4.
    const maps = trackPieces(['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5']).map(frameMap);
    for (let k = 3; k < maps.length; k++) expect(maps[k]['bP-d7'], `frame ${k}`).toBeUndefined();
    for (let k = 4; k < maps.length; k++) expect(maps[k]['wP-e2'], `frame ${k}`).toBeUndefined();
    expect(maps[4]['bQ-d8']).toBe('bQ@d5');
    expect(maps[6]['bQ-d8']).toBe('bQ@a5');
    expect(Object.keys(maps[6])).toHaveLength(30);
  });
});

describe('trackPieces — castling (king and rook both move)', () => {
  it('White O-O (e1g1): wK-e1 → g1, wR-h1 → f1; Black O-O (e8g8): bK-e8 → g8, bR-h8 → f8', () => {
    const moves = ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f1c4', 'f8c5', 'e1g1', 'e8g8'];
    const maps = trackPieces(moves).map(frameMap);
    expect(changedIds(maps[6], maps[7])).toEqual(['wK-e1', 'wR-h1']);
    expect(maps[7]['wK-e1']).toBe('wK@g1');
    expect(maps[7]['wR-h1']).toBe('wR@f1');
    expect(changedIds(maps[7], maps[8])).toEqual(['bK-e8', 'bR-h8']);
    expect(maps[8]['bK-e8']).toBe('bK@g8');
    expect(maps[8]['bR-h8']).toBe('bR@f8');
    expect(Object.keys(maps[8])).toHaveLength(32);
  });

  it('White O-O-O (e1c1): wK-e1 → c1, wR-a1 → d1; Black O-O-O (e8c8): bK-e8 → c8, bR-a8 → d8', () => {
    const moves = ['d2d4', 'd7d5', 'b1c3', 'b8c6', 'c1f4', 'c8f5', 'd1d2', 'd8d7', 'e1c1', 'e8c8'];
    const maps = trackPieces(moves).map(frameMap);
    expect(changedIds(maps[8], maps[9])).toEqual(['wK-e1', 'wR-a1']);
    expect(maps[9]['wK-e1']).toBe('wK@c1');
    expect(maps[9]['wR-a1']).toBe('wR@d1');
    expect(changedIds(maps[9], maps[10])).toEqual(['bK-e8', 'bR-a8']);
    expect(maps[10]['bK-e8']).toBe('bK@c8');
    expect(maps[10]['bR-a8']).toBe('bR@d8');
    expect(Object.keys(maps[10])).toHaveLength(32);
  });
});

describe('trackPieces — en passant', () => {
  it('White exd6 e.p. (1.e4 a6 2.e5 d5 3.exd6) removes the passed pawn bP-d7 from d5', () => {
    const maps = trackPieces(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']).map(frameMap);
    expect(maps[4]['bP-d7']).toBe('bP@d5');
    expect(maps[5]['bP-d7']).toBeUndefined();
    expect(maps[5]['wP-e2']).toBe('wP@d6');
    expect(changedIds(maps[4], maps[5])).toEqual(['bP-d7', 'wP-e2']);
    expect(Object.keys(maps[5])).toHaveLength(31);
  });

  it('Black exd3 e.p. (1.a3 e5 2.a4 e4 3.d4 exd3) removes the passed pawn wP-d2 from d4', () => {
    const maps = trackPieces(['a2a3', 'e7e5', 'a3a4', 'e5e4', 'd2d4', 'e4d3']).map(frameMap);
    expect(maps[5]['wP-d2']).toBe('wP@d4');
    expect(maps[6]['wP-d2']).toBeUndefined();
    expect(maps[6]['bP-e7']).toBe('bP@d3');
    expect(changedIds(maps[5], maps[6])).toEqual(['bP-e7', 'wP-d2']);
    expect(Object.keys(maps[6])).toHaveLength(31);
  });
});

describe('trackPieces — promotion (keeps the id, changes piece)', () => {
  it('White bxa8=Q: wP-a2 keeps its id, becomes wQ on a8; the captured bR-a8 is removed', () => {
    // 1.a4 b5 2.axb5 a6 3.bxa6 Bb7 4.axb7 Nc6 5.bxa8=Q
    const moves = ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'b8c6', 'b7a8q'];
    const frames = trackPieces(moves);
    const maps = frames.map(frameMap);
    expect(maps[8]['wP-a2']).toBe('wP@b7');
    expect(maps[9]['wP-a2']).toBe('wQ@a8');
    expect(maps[9]['bR-a8']).toBeUndefined();
    expect(changedIds(maps[8], maps[9])).toEqual(['bR-a8', 'wP-a2']);
    // b7 pawn, a7 pawn, c8 bishop and a8 rook were all captured.
    expect(frames[9]).toHaveLength(28);
    for (const id of ['bP-b7', 'bP-a7', 'bB-c8', 'bR-a8']) expect(maps[9][id], id).toBeUndefined();
  });

  it('Black bxa1=N (under-promotion): bP-a7 keeps its id, becomes bN on a1; wR-a1 is removed', () => {
    // 1.h3 a5 2.h4 a4 3.h5 a3 4.h6 axb2 5.hxg7 bxa1=N
    const moves = ['h2h3', 'a7a5', 'h3h4', 'a5a4', 'h4h5', 'a4a3', 'h5h6', 'a3b2', 'h6g7', 'b2a1n'];
    const maps = trackPieces(moves).map(frameMap);
    expect(maps[9]['bP-a7']).toBe('bP@b2');
    expect(maps[10]['bP-a7']).toBe('bN@a1');
    expect(maps[10]['wR-a1']).toBeUndefined();
    expect(changedIds(maps[9], maps[10])).toEqual(['bP-a7', 'wR-a1']);
    expect(Object.keys(maps[10])).toHaveLength(29);
  });
});

describe('trackPieces — every frame, every opening trunk', () => {
  it.each(OPENINGS.map((o) => [o.id, o.trunk] as const))(
    '%s: ids are unique per frame, only shrink over time, and frame count = moves + 1',
    (_id, trunk) => {
      const frames = trackPieces(trunk);
      expect(frames).toHaveLength(trunk.length + 1);
      for (let k = 1; k < frames.length; k++) {
        const prev = new Set(Object.keys(frameMap(frames[k - 1])));
        for (const id of Object.keys(frameMap(frames[k]))) expect(prev.has(id), `${id} appeared at frame ${k}`).toBe(true);
      }
    },
  );
});

describe('trackPieces — illegal moves throw', () => {
  it('an impossible pawn jump (e2e5) throws', () => {
    expect(() => trackPieces(['e2e5'])).toThrow();
  });

  it('Black moving first throws', () => {
    expect(() => trackPieces(['e7e5'])).toThrow();
  });

  it('an illegal move after legal ones throws (the e2 pawn already left)', () => {
    expect(() => trackPieces(['e2e4', 'e7e5', 'e2e4'])).toThrow();
  });

  it('moving from an empty square throws', () => {
    expect(() => trackPieces(['e3e4'])).toThrow();
  });
});
