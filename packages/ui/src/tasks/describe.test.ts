import { describe, expect, it } from 'vitest';
import { baseName, formatAge, formatTokens } from './describe';

const MINUTE = 60_000;

describe('formatAge', () => {
  it.each([
    [0, 'now'],
    [-MINUTE, 'now'],
    [59 * MINUTE, '59m'],
    [23.9 * 60 * MINUTE, '23h'],
    [49 * 60 * MINUTE, '2d']
  ])('shows %d ms as %s', (elapsed, expected) => {
    expect(formatAge(0, elapsed)).toBe(expected);
  });
});

describe('formatTokens', () => {
  it.each([
    [999, '999 tokens'],
    [48_300, '48k tokens'],
    [999_600, '1.0M tokens'],
    [6_410_000, '6.4M tokens']
  ])('shows %d as %s', (count, expected) => {
    expect(formatTokens(count)).toBe(expected);
  });
});

it.each(['/code/web', '/code/web/', 'C:\\code\\web'])('names the folder of %s', (path) => {
  expect(baseName(path)).toBe('web');
});
