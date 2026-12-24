import React from 'react';
import { Coconut, Frond, Leaf } from '@vibetree/ui';
import { layout } from './layout';

const WOOD = '#1c3a2d';
const COCONUT_SIZE = 112;
const ICON_GAP = 26;

const { width, height, iconSize, app, applications } = layout;
const middle = (app.x + applications.x) / 2;
const start = app.x + iconSize / 2 + ICON_GAP;
const tip = applications.x - iconSize / 2 - ICON_GAP;

const BranchArrow: React.FC = () => (
  <g transform={`translate(0 ${app.y})`}>
    <Leaf x={start + 34} y={-8} angle={-52} scale={0.62} />
    <Leaf x={start + 58} y={-13} angle={58} scale={0.56} light />
    <Leaf x={start + 88} y={-14} angle={-34} scale={0.62} light />
    <g stroke={WOOD} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={`M${start} 4Q${middle} -34 ${tip} 0`} />
      <path d={`M${tip - 19} -17L${tip} 0L${tip - 22} 9`} />
    </g>
  </g>
);

/**
 * Finder draws the icons on top, with black names in both light and dark mode, so the
 * sky behind the names stays light. The title bar can hide the lowest 30 points.
 */
export const Background: React.FC = () => (
  <div style={{ position: 'relative', width, height, overflow: 'hidden', background: '#c9d8c8' }}>
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
      <circle cx={middle} cy={318} r={74} fill="#f3e3a8" />
      <g color="#4f9d5f" opacity={0.5}>
        <Frond transform="translate(-62 -30) rotate(14) scale(0.6)" />
        <Frond transform={`translate(${width + 62} -30) scale(-1 1) rotate(14) scale(0.6)`} />
      </g>
      <g color="#37784a" opacity={0.75}>
        <Frond transform="translate(-26 -40) rotate(44) scale(0.5)" />
        <Frond transform={`translate(${width + 26} -40) scale(-1 1) rotate(44) scale(0.5)`} />
      </g>
      <path d={`M0 336Q170 286 370 330T${width} 312V${height}H0z`} fill="#6f9479" />
      <path d={`M0 372Q300 330 ${width} 376V${height}H0z`} fill="#335c46" />
      <BranchArrow />
    </svg>
    <h1
      style={{
        position: 'absolute',
        top: 44,
        width: '100%',
        margin: 0,
        textAlign: 'center',
        font: "700 27px/1.2 'Gabarito'",
        color: WOOD
      }}
    >
      Drag VibeTree to Applications
    </h1>
    <div style={{ position: 'absolute', left: middle - COCONUT_SIZE / 2, bottom: 46 }}>
      <Coconut mood="idle" size={COCONUT_SIZE} />
    </div>
  </div>
);
