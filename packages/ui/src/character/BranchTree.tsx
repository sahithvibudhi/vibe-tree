import React from 'react';
import { CoconutFruit } from './CoconutMark';
import { Leaf } from './Leaf';
import { layoutBranches } from './treeLayout';

const WOOD = '#1c3a2d';

const stroke = { stroke: WOOD, fill: 'none', strokeLinecap: 'round' } as const;

interface BranchTreeProps {
  /** Foot of the trunk */
  x: number;
  y: number;
  height: number;
  spread: number;
  branches: number;
  /** How many branches carry a coconut, from the lowest up */
  fruits: number;
  fruitSize?: number;
}

/** A tree with one branch per agent or task, as an SVG group */
export const BranchTree: React.FC<BranchTreeProps> = ({
  x,
  y,
  height,
  spread,
  branches,
  fruits,
  fruitSize = 13
}) => (
  <g transform={`translate(${x} ${y})`}>
    <path
      key={height}
      className="tree-grow"
      pathLength={1}
      d={`M0 0V${-height}`}
      strokeWidth={7}
      {...stroke}
    />
    {layoutBranches(branches, height, spread).map(({ height: from, tipX, tipHeight }, index) => (
      <g key={index}>
        <path
          className="tree-grow"
          pathLength={1}
          d={`M0 ${-from}C0 ${-from - 34} ${tipX} ${-from - 6} ${tipX} ${-tipHeight}`}
          strokeWidth={4.5}
          {...stroke}
        />
        <Leaf x={tipX} y={-tipHeight} angle={tipX > 0 ? -60 : -150} scale={0.62} />
        {index < fruits && (
          <g className="tree-fruit">
            <CoconutFruit x={tipX} y={-tipHeight + fruitSize} r={fruitSize} />
          </g>
        )}
      </g>
    ))}
    <Leaf x={0} y={-height} angle={-40} scale={0.9} light />
    <Leaf x={0} y={-height} angle={-150} scale={0.9} light />
  </g>
);
