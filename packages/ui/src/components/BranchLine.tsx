import React from 'react';

export interface BranchLineProps {
  /** Position of the row in the list; the first row is the trunk */
  index: number;
  count: number;
  /** Text colour class for the branch and its dot */
  className?: string;
}

const ROW = 32;
const TRUNK_X = 12;
const TIP_X = 22;

/** Draws one row of a git graph: the main worktree, or a branch leaving it */
export const BranchLine: React.FC<BranchLineProps> = ({ index, count, className = '' }) => {
  const isTrunk = index === 0;
  const isLast = index === count - 1;
  const middle = ROW / 2;

  return (
    <svg
      aria-hidden="true"
      width={ROW}
      height={ROW}
      viewBox={`0 0 ${ROW} ${ROW}`}
      fill="none"
      strokeWidth={1.75}
      className="absolute left-0 top-0 pointer-events-none"
    >
      {!isLast && (
        <path
          data-testid="branch-trunk"
          d={`M${TRUNK_X} ${isTrunk ? middle : 0}V${ROW}`}
          className="stroke-input"
        />
      )}
      <g className={className}>
        {!isTrunk && (
          <path
            data-testid="branch-limb"
            d={`M${TRUNK_X} 0C${TRUNK_X} 11 ${TIP_X} 6 ${TIP_X} ${middle}`}
            stroke="currentColor"
          />
        )}
        <circle cx={isTrunk ? TRUNK_X : TIP_X} cy={middle} r={3.5} fill="currentColor" />
      </g>
    </svg>
  );
};
