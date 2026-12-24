import React, { useRef, useState } from 'react';
import { BranchTree } from '../character/BranchTree';
import { Coconut } from '../character/Coconut';
import { plainButton } from '../controls/styles';
import { useAction } from '../controls/useAction';
import { CARD, cardTexts, copyCard } from './image';

const MAX_BRANCHES = 14;

/** The tree a day of finished tasks grew, without project names, so it is safe to post */
export const DayCard: React.FC<{ finished: number }> = ({ finished }) => {
  const artwork = useRef<SVGSVGElement>(null);
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useAction();
  const branches = Math.min(finished, MAX_BRANCHES);

  return (
    <section aria-label="Your day" className="max-w-[520px]">
      <div className="overflow-hidden rounded-lg">
        <svg
          ref={artwork}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${CARD.width} ${CARD.height}`}
          role="img"
          aria-label={`${finished} ${finished === 1 ? 'task' : 'tasks'} finished today`}
          className="block h-auto w-full"
        >
          <rect width={CARD.width} height={CARD.height} fill="#a9bcab" />
          <circle cx={1090} cy={120} r={66} fill="#f3e3a8" />
          <path d="M0 500Q300 400 640 480T1200 430V660H0z" fill="#7d9f85" />
          <path d="M0 575Q420 500 1200 570V660H0z" fill="#2f5641" />
          <BranchTree
            x={850}
            y={566}
            height={430}
            spread={224}
            branches={branches}
            fruits={branches}
            fruitSize={27}
          />
          <g transform="translate(425 445)">
            <Coconut mood="done" size={180} />
          </g>
          {cardTexts(finished).map(({ text, x, y, size, color }) => (
            <text
              key={text}
              x={x}
              y={y}
              fontSize={size}
              fill={color}
              className="font-display font-bold"
            >
              {text}
            </text>
          ))}
        </svg>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(() => copyCard(artwork.current!, cardTexts(finished))).then(setCopied)
          }
          className={plainButton}
        >
          {copied ? 'Copied' : 'Copy image'}
        </button>
        <p role={error ? 'alert' : undefined} className="text-xs text-muted-foreground">
          {error ?? 'It shows no project names or code.'}
        </p>
      </div>
    </section>
  );
};
