import React, { useId, useRef } from 'react';
import { FLESH, HUSK, INK } from './colors';
import { Leaf } from './Leaf';
import type { Mood } from './mood';
import { useGaze } from './useGaze';

const HUSK_SHAPE = 'M60 30C86 30 103 48 103 74S86 116 60 116 17 100 17 74 34 30 60 30z';

const line = {
  fill: 'none',
  stroke: INK,
  strokeWidth: 2.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
} as const;

const OpenEyes: React.FC = () => (
  <g className="coco-gaze">
    {[49, 71].map((x) => (
      <g key={x} className="coco-blink">
        <ellipse cx={x} cy={72} rx={4.2} ry={5.4} fill={INK} />
        <circle cx={x + 1.4} cy={70.2} r={1.4} fill="#fff" />
      </g>
    ))}
  </g>
);

const Sunglasses: React.FC = () => (
  <g className="coco-shades">
    <path d="M38 65h44v3q-1 11-10 11-8 0-10-9h-4q-2 9-10 9-9 0-10-11z" fill="#14201a" />
    <path d="M43 69l5 6M67 69l5 6" stroke="#7fae96" strokeWidth={2} strokeLinecap="round" />
  </g>
);

const SMILE = <path d="M55 81q5 6 10 0" {...line} />;
const FLAT = <path d="M57 83h6" {...line} />;

const FACES: Record<Mood, React.ReactNode> = {
  idle: (
    <>
      <OpenEyes />
      {SMILE}
    </>
  ),
  working: (
    <>
      <OpenEyes />
      {FLAT}
    </>
  ),
  'needs-you': (
    <>
      <OpenEyes />
      <ellipse cx={60} cy={84} rx={3.4} ry={4.2} fill={INK} />
    </>
  ),
  done: (
    <>
      <Sunglasses />
      {SMILE}
    </>
  ),
  stuck: (
    <>
      <path d="M45 68l8 4-8 4M75 68l-8 4 8 4M53 85q3.5-5 7 0t7 0" {...line} />
      <path className="coco-drop" d="M101 44q7 10 0 14-7-4 0-14z" fill="#6fb7e0" />
    </>
  ),
  asleep: (
    <>
      <path d="M44 72q5 5 10 0M66 72q5 5 10 0" {...line} />
      {FLAT}
    </>
  )
};

const Laptop: React.FC = () => (
  <g>
    <path d="M32 92h56q4 0 4 4l3 21H25l3-21q0-4 4-4z" fill="#dfe6df" />
    <path d="M92 96l3 21H60V92h28q4 0 4 4z" fill="#c3cec5" />
    <path d="M57 110V99M57 106q0-3 6-5" stroke="#1d7a50" strokeWidth={2.2} fill="none" />
    <circle cx={64} cy={100} r={2.2} fill="#1d7a50" />
  </g>
);

const Question: React.FC = () => (
  <g className="coco-pop">
    <path d="M92 4h20q8 0 8 8v10q0 8-8 8h-9l-9 8v-8h-2q-8 0-8-8V12q0-8 8-8z" fill="#c2410c" />
    <path d="M98 13q1-4 5-4 5 0 5 4 0 3-5 5v2" {...line} stroke="#fff" />
    <circle cx={103} cy={25} r={1.7} fill="#fff" />
  </g>
);

const FALLING = [
  { x: 12, color: '#5fb06f' },
  { x: 38, color: '#e8a33d' },
  { x: 84, color: '#5fb06f' },
  { x: 108, color: '#e07a5f' }
];

const FallingLeaves: React.FC = () => (
  <>
    {FALLING.map(({ x, color }, index) => (
      <path
        key={x}
        className="coco-leaf"
        style={{ animationDelay: `${index * 0.4}s` }}
        d={`M${x} 14q6-6 10 0-5 6-10 0z`}
        fill={color}
      />
    ))}
  </>
);

const Snores: React.FC = () => (
  <g className="fill-muted-foreground font-bold">
    {[0, 1, 2].map((index) => (
      <text
        key={index}
        className="coco-snore"
        style={{ animationDelay: `${index}s` }}
        x={92}
        y={40}
        fontSize={13}
      >
        z
      </text>
    ))}
  </g>
);

const EXTRAS: Partial<Record<Mood, React.ReactNode>> = {
  working: <Laptop />,
  'needs-you': <Question />,
  done: <FallingLeaves />,
  asleep: <Snores />
};

interface CoconutProps {
  mood: Mood;
  size: number;
  className?: string;
}

/** Shows how the work is going. Always next to words that say the same */
export const Coconut: React.FC<CoconutProps> = ({ mood, size, className = '' }) => {
  const clipId = useId();
  const ref = useRef<SVGSVGElement>(null);
  useGaze(ref, mood === 'idle' || mood === 'needs-you');

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      data-mood={mood}
      width={size}
      height={size}
      viewBox="0 -2 120 124"
      className={`coco flex-none overflow-visible ${className}`}
    >
      <ellipse
        className="coco-shadow"
        cx={60}
        cy={117}
        rx={34}
        ry={5}
        fill="#0b1a12"
        opacity={0.2}
      />
      <g className="coco-body">
        <g className="coco-tuft">
          {[1, -1].map((side) => (
            <g key={side} transform={`translate(60 34) scale(${side} 1)`}>
              <Leaf x={0} y={0} angle={-14} scale={0.95} />
              <Leaf x={0} y={0} angle={-52} scale={0.9} light />
            </g>
          ))}
        </g>
        <clipPath id={clipId}>
          <path d={HUSK_SHAPE} />
        </clipPath>
        <path d={HUSK_SHAPE} fill={HUSK.base} />
        <g clipPath={`url(#${clipId})`}>
          <path d="M126 22v110H20q22 4 48-8 40-20 40-72z" fill={HUSK.shade} />
          <ellipse cx={38} cy={46} rx={15} ry={9} transform="rotate(-38 38 46)" fill={HUSK.light} />
          <path
            d="M27 62q3-13 11-20M94 66q-3-13-10-20M30 94q6 9 14 13M90 94q-6 9-14 13"
            stroke={HUSK.line}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
          />
        </g>
        <ellipse cx={60} cy={77} rx={33} ry={26} fill={HUSK.line} />
        <ellipse cx={60} cy={77} rx={30} ry={23} fill={FLESH} />
        <g fill="#ff7d6b" opacity={0.42}>
          <ellipse cx={41} cy={81} rx={4.5} ry={2.8} />
          <ellipse cx={79} cy={81} rx={4.5} ry={2.8} />
        </g>
        {FACES[mood]}
      </g>
      {EXTRAS[mood]}
    </svg>
  );
};
