import { describe, expect, it } from 'vitest';
import { layoutBranches } from './treeLayout';

const FRUIT = 13;

describe('layoutBranches', () => {
  it.each([0, 1, 2, 5, 14])('keeps %i branches on the trunk, on alternating sides', (count) => {
    const branches = layoutBranches(count, 230, 118);
    expect(branches).toHaveLength(count);
    branches.forEach(({ height, tipX }, index) => {
      expect(height).toBeGreaterThan(0);
      expect(height).toBeLessThan(230);
      expect(Math.sign(tipX)).toBe(index % 2 ? 1 : -1);
      expect(Math.abs(tipX)).toBeGreaterThan(FRUIT);
    });
  });

  it('leaves room between fruits on a full tree', () => {
    const tips = layoutBranches(14, 430, 224);
    for (const [index, tip] of tips.entries()) {
      for (const other of tips.slice(index + 1)) {
        const gap = Math.hypot(tip.tipX - other.tipX, tip.tipHeight - other.tipHeight);
        expect(gap).toBeGreaterThan(2 * FRUIT);
      }
    }
  });
});
