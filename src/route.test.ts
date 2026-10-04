import { describe, it, expect } from 'vitest';
import { parseRoute } from './route';

// Spec app-shell §4.1: strip one leading '#', then one leading '/', lowercase the rest;
// 'italian' iff the remainder is exactly 'italian', otherwise 'landing'.
describe('parseRoute', () => {
  it.each([
    ['#/italian', 'italian'],
    ['#/Italian', 'italian'],
    ['#italian', 'italian'],
    ['', 'landing'],
    ['#', 'landing'],
    ['#/', 'landing'],
    ['#/nope', 'landing'],
    ['#/italian/', 'landing'],
  ] as const)('parseRoute(%j) === %j', (hash, expected) => {
    expect(parseRoute(hash)).toBe(expected);
  });
});
