import React from 'react';

export type ConnectionTone = 'on' | 'problem' | 'off';

const TONES: Record<ConnectionTone, string> = {
  on: 'text-working before:bg-current',
  problem: 'text-attention before:bg-current',
  off: 'text-muted-foreground before:border before:border-current'
};

interface ConnectionStatusProps {
  tone: ConnectionTone;
  children: string;
}

export const ConnectionStatus: React.FC<ConnectionStatusProps> = ({ tone, children }) => (
  <span
    role="status"
    className={`flex flex-none items-center gap-1.5 text-xs font-medium before:h-[7px] before:w-[7px] before:rounded-full ${TONES[tone]}`}
  >
    {children}
  </span>
);
