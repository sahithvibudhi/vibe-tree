import React from 'react';

const LENGTH = 320;
const LEAFLETS = 14;

const leaflets = Array.from({ length: LEAFLETS }, (_, index) => {
  const t = (index + 1) / (LEAFLETS + 1);
  return {
    x: LENGTH * t,
    y: LENGTH * (0.12 * t * (1 - t) + 0.34 * t * t),
    reach: LENGTH * 0.17 * Math.sin(Math.PI * (0.18 + t * 0.8)),
    angles: [72 - t * 24, -46 + t * 34]
  };
});

/** A palm frond swaying from its stem, in the current text colour, as an SVG group */
export const Frond: React.FC<{ transform: string; slow?: boolean }> = ({ transform, slow }) => (
  <g transform={transform}>
    <g className={slow ? 'palm-frond palm-frond-slow' : 'palm-frond'}>
      <path
        d={`M0 0Q${LENGTH / 2} ${LENGTH * 0.06} ${LENGTH} ${LENGTH * 0.34}`}
        stroke="currentColor"
        strokeWidth={4}
        fill="none"
      />
      {leaflets.map(({ x, y, reach, angles }) =>
        angles.map((angle) => (
          <ellipse
            key={`${x}${angle}`}
            cx={reach}
            rx={reach}
            ry={7}
            fill="currentColor"
            transform={`translate(${x} ${y}) rotate(${angle})`}
          />
        ))
      )}
    </g>
  </g>
);
