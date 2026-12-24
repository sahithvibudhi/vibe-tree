export interface Branch {
  /** Where the branch leaves the trunk, measured up from the ground */
  height: number;
  /** Where it ends, measured from the foot of the trunk */
  tipX: number;
  tipHeight: number;
}

const LIFT = 40;
const FIRST = 0.24;

/** Spreads branches up a trunk, alternating sides and getting shorter towards the top */
export function layoutBranches(count: number, trunk: number, spread: number): Branch[] {
  const lowest = trunk * FIRST;
  const highest = count > 6 ? trunk - 24 : trunk * 0.8;
  return Array.from({ length: count }, (_, index) => {
    const side = index % 2 === 0 ? -1 : 1;
    const isInner = index % 4 > 1;
    const reach = spread * (1 - (0.6 * index) / Math.max(count, 5)) * (isInner ? 0.62 : 1);
    const height = lowest + (count > 1 ? (index * (highest - lowest)) / (count - 1) : 0);
    return { height, tipX: side * reach, tipHeight: height + LIFT };
  });
}
