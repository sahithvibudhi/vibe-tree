import React from 'react';
import { BranchTree } from '../character/BranchTree';
import { Coconut } from '../character/Coconut';
import type { Mood } from '../character/mood';

interface SceneProps {
  height: number;
  branches: number;
  fruits: number;
  mood: Mood;
}

/** The sides are cut off in a narrow window, so everything stays within x 65 to 335 */
export const Scene: React.FC<SceneProps> = ({ mood, ...tree }) => (
  <div aria-hidden="true" className="relative overflow-hidden bg-[#a9bcab] dark:bg-[#4a705c]">
    <svg
      viewBox="0 0 400 440"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 h-full w-full"
    >
      <circle cx={288} cy={84} r={30} className="fill-[#f3e3a8] dark:fill-[#dce6d3]" />
      <path
        d="M0 350Q120 300 240 338T400 320V440H0z"
        className="fill-[#6f9479] dark:fill-[#335c46]"
      />
      <path d="M0 382Q150 350 400 386V440H0z" className="fill-[#335c46] dark:fill-[#264a38]" />
      <BranchTree x={205} y={378} spread={104} fruitSize={16} {...tree} />
    </svg>
    <Coconut mood={mood} size={104} className="absolute bottom-4 left-5" />
  </div>
);
