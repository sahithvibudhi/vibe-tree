import React from 'react';
import { LEAF } from './colors';

interface LeafProps {
  x: number;
  y: number;
  angle: number;
  scale?: number;
  light?: boolean;
}

/** A leaf growing out of a point, in SVG units */
export const Leaf: React.FC<LeafProps> = ({ x, y, angle, scale = 1, light }) => (
  <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
    <path d="M0 0C6-16 26-18 38-6 28 8 10 10 0 0z" fill={light ? LEAF.light : LEAF.base} />
    <path d="M0 0C10 10 28 8 38-6 24-4 12-3 0 0z" fill={light ? LEAF.lightShade : LEAF.shade} />
  </g>
);
