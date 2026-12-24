import React from 'react';
import type { TaskGroup } from '@vibetree/core';

const CIRCLE = 'M8 1.8A6.2 6.2 0 1 0 8 14.2A6.2 6.2 0 0 0 8 1.8';

const ICONS: Record<TaskGroup, { path: string; className: string }> = {
  'needs-you': { path: `${CIRCLE}M8 4.6V8.8M8 11.3V11.4`, className: 'text-attention' },
  working: {
    path: 'M8 1.8A6.2 6.2 0 1 1 1.8 8',
    className: 'text-working motion-safe:animate-spin'
  },
  paused: { path: `${CIRCLE}M6.3 6V10M9.7 6V10`, className: 'text-muted-foreground' },
  later: { path: CIRCLE, className: 'text-muted-foreground' },
  done: { path: 'M3 8.6L6.5 12L13 4.6', className: 'text-working' }
};

export const StatusIcon: React.FC<{ group: TaskGroup }> = ({ group }) => {
  const { path, className } = ICONS[group];
  return (
    <svg
      aria-hidden="true"
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`flex-none ${className}`}
      style={{ animationDuration: '2.4s' }}
    >
      <path d={path} />
    </svg>
  );
};
