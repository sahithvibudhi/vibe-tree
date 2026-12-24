import React from 'react';
import { FLESH, HUSK, INK, LEAF } from './colors';

/** The coconut small enough for a list or a branch, as an SVG group */
export const CoconutFruit: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => (
  <g transform={`translate(${x} ${y}) scale(${r})`}>
    <circle r={1} fill={HUSK.base} />
    <ellipse cy={0.12} rx={0.72} ry={0.56} fill={FLESH} />
    <circle cx={-0.3} cy={0.12} r={0.16} fill={INK} />
    <circle cx={0.3} cy={0.12} r={0.16} fill={INK} />
    <path d="M0-.9q.2-.8 1-.6-.2.7-1 .6z" fill={LEAF.base} />
  </g>
);

export const CoconutMark: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className
}) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" className={className}>
    <CoconutFruit x={8} y={9.4} r={6} />
  </svg>
);
