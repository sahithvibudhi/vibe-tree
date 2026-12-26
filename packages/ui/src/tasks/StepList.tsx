import React from 'react';
import type { AgentStep, AgentStepStatus } from '@vibetree/core';

const ICONS: Record<AgentStepStatus, { path: string; label: string; className: string }> = {
  completed: { path: 'M3.5 8.5L6.5 11.5L12.5 4.5', label: 'Done', className: 'text-working' },
  'in-progress': {
    path: 'M8 1.8A6.2 6.2 0 1 1 1.8 8',
    label: 'In progress',
    className: 'text-working'
  },
  pending: {
    path: 'M8 4.5A3.5 3.5 0 1 0 8 11.5A3.5 3.5 0 0 0 8 4.5',
    label: 'Not started',
    className: 'text-muted-foreground'
  }
};

interface StepListProps {
  steps: AgentStep[];
  /** Whether the agent is at work on them right now */
  active?: boolean;
}

export const StepList: React.FC<StepListProps> = ({ steps, active = false }) => (
  <ol aria-label="Steps" className="space-y-1.5">
    {steps.map(({ id, title, status }) => {
      const { path, label, className } = ICONS[status];
      const current = status === 'in-progress';
      return (
        <li key={id} className="flex items-start gap-2.5 text-sm leading-5">
          <svg
            role="img"
            aria-label={label}
            width={14}
            height={14}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`mt-[3px] flex-none ${className} ${
              current && active ? 'motion-safe:animate-spin' : ''
            }`}
            style={{ animationDuration: '2.4s' }}
          >
            <path d={path} />
          </svg>
          <span
            className={`min-w-0 select-text break-words ${
              current ? 'font-semibold' : 'text-muted-foreground'
            }`}
          >
            {title}
          </span>
        </li>
      );
    })}
  </ol>
);
