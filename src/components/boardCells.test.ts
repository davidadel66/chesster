import { describe, it, expect } from 'vitest';
import { boardCells } from './boardCells';

// The mini boards' squares in reading order (top-left first). Expected values come from the board itself:
// White sees a8 top-left and h1 bottom-right; Black sees the board turned 180° (h1 top-left, a8 bottom-right).

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5. */
const GIUOCO = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

const FILES = 'abcdefgh';
/** Every square in White's reading order: a8 … h8, a7 … h1. */
const WHITE_ORDER = Array.from({ length: 64 }, (_, i) => `${FILES[i % 8]}${8 - Math.floor(i / 8)}`);

describe('boardCells', () => {
  it('White (the default): 64 cells, a8 top-left, h8 top-right, a1 bottom-left, h1 bottom-right', () => {
    const cells = boardCells(START);
    expect(cells.map((c) => c.square)).toEqual(WHITE_ORDER);
    expect(boardCells(START, 'white')).toEqual(cells);
  });

  it("Black: the board turned 180° — h1 top-left, a1 top-right, h8 bottom-left, a8 bottom-right", () => {
    const squares = boardCells(START, 'black').map((c) => c.square);
    expect(squares).toHaveLength(64);
    expect(squares.slice(0, 8)).toEqual(['h1', 'g1', 'f1', 'e1', 'd1', 'c1', 'b1', 'a1']);
    expect(squares.slice(56)).toEqual(['h8', 'g8', 'f8', 'e8', 'd8', 'c8', 'b8', 'a8']);
    expect(squares).toEqual([...WHITE_ORDER].reverse());
  });

  it('pieces stay on their squares whichever way the board faces', () => {
    for (const fen of [START, GIUOCO]) {
      const white = new Map(boardCells(fen, 'white').map((c) => [c.square, c.piece]));
      const black = new Map(boardCells(fen, 'black').map((c) => [c.square, c.piece]));
      expect(black).toEqual(white);
    }
    const at = (sq: string) => boardCells(GIUOCO, 'black').find((c) => c.square === sq)?.piece;
    expect(at('c5')).toBe('b');
    expect(at('c4')).toBe('B');
    expect(at('e1')).toBe('K');
    expect(at('f8')).toBeNull();
  });

  it("Black's pieces sit on the bottom two rows for Black, White's on the top two", () => {
    const cells = boardCells(START, 'black');
    expect(cells.slice(48).every((c) => c.piece !== null && c.piece === c.piece.toLowerCase())).toBe(true);
    expect(cells.slice(0, 16).every((c) => c.piece !== null && c.piece === c.piece.toUpperCase())).toBe(true);
    expect(cells.slice(16, 48).every((c) => c.piece === null)).toBe(true);
  });

  it('square colours follow the square: a1 and h8 dark, a8 and h1 light, on both sides', () => {
    for (const side of ['white', 'black'] as const) {
      const light = new Map(boardCells(START, side).map((c) => [c.square, c.light]));
      expect(light.get('a1')).toBe(false);
      expect(light.get('h8')).toBe(false);
      expect(light.get('a8')).toBe(true);
      expect(light.get('h1')).toBe(true);
      expect(light.get('e4')).toBe(true);
      expect(light.get('d4')).toBe(false);
    }
    // Both views put a light square at the viewer's bottom-right (h1 for White, a8 for Black).
    expect(boardCells(START, 'white')[63]).toMatchObject({ square: 'h1', light: true });
    expect(boardCells(START, 'black')[63]).toMatchObject({ square: 'a8', light: true });
  });
});
