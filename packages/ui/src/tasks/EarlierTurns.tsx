import React, { useState } from 'react';
import type { AgentTurn } from '@vibetree/core';
import { Chevron } from '../controls/Chevron';
import { card } from '../controls/styles';
import { firstMarkdownLine } from '../markdown/firstLine';
import { Markdown } from '../markdown/Markdown';
import { formatAge } from './describe';
import { StepList } from './StepList';
import { finishedIn } from './turns';

interface EarlierTurnsProps {
  /** Oldest first */
  turns: AgentTurn[];
  now: number;
  openUrl: (url: string) => void;
}

/** What a task went through before its latest message, newest first */
export const EarlierTurns: React.FC<EarlierTurnsProps> = ({ turns, now, openUrl }) => {
  if (turns.length === 0) return null;
  return (
    <section aria-label="Earlier" className="mt-6">
      <h2 className="mb-2 text-sm font-semibold">Earlier in this task</h2>
      <ul className={`${card} divide-y`}>
        {[...turns].reverse().map((turn) => (
          <EarlierTurn key={turn.id} turn={turn} now={now} openUrl={openUrl} />
        ))}
      </ul>
    </section>
  );
};

interface EarlierTurnProps extends Omit<EarlierTurnsProps, 'turns'> {
  turn: AgentTurn;
}

const EarlierTurn: React.FC<EarlierTurnProps> = ({ turn, now, openUrl }) => {
  const [open, setOpen] = useState(false);
  const { prompt, reply, startedAt } = turn;
  const finished = finishedIn(turn);
  const outcome = [
    finished.length > 0 && `${finished.length} ${finished.length === 1 ? 'step' : 'steps'} done`,
    firstMarkdownLine(reply) ?? 'Stopped without a reply'
  ];

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Chevron open={open} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {prompt ?? 'Work already under way'}
          </span>{' '}
          <span className="block truncate text-xs text-muted-foreground">
            {outcome.filter(Boolean).join(' · ')}
          </span>
        </span>
        <span className="flex-none text-xs tabular-nums text-muted-foreground">
          {formatAge(startedAt, now)}
        </span>
      </button>
      {open && (
        <div className="space-y-3 px-3.5 pb-3.5 pl-[34px] pt-2">
          {finished.length > 0 && <StepList steps={finished} />}
          {reply && <Markdown text={reply} openUrl={openUrl} />}
        </div>
      )}
    </li>
  );
};
