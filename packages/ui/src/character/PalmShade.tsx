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

const Frond: React.FC<{ transform: string; slow?: boolean }> = ({ transform, slow }) => (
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

/** Leaf shadows in the corners of a screen that has nothing to read. Needs a positioned parent */
export const PalmShade: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 overflow-hidden text-working opacity-[0.11]"
  >
    <svg width={340} height={300} className="absolute right-0 top-0 overflow-visible">
      <Frond transform="translate(400 -40) scale(-1 1) rotate(26)" />
    </svg>
    <svg width={340} height={300} className="absolute bottom-0 left-0 overflow-visible">
      <Frond transform="translate(-60 350) scale(1 -1) rotate(24)" slow />
    </svg>
  </div>
);
