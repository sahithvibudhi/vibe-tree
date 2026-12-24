import React from 'react';
import { Frond } from './Frond';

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
