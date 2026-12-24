import React from 'react';
import { row } from './styles';

interface AgentSwitchProps {
  name: string;
  detail?: string;
  on: boolean;
  onToggle: () => void;
}

export const AgentSwitch: React.FC<AgentSwitchProps> = ({ name, detail, on, onToggle }) => (
  <button type="button" role="switch" aria-checked={on} onClick={onToggle} className={row}>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold">{name}</span>
      {detail && (
        <span className="block truncate font-mono text-[11px] text-muted-foreground">{detail}</span>
      )}
    </span>
    <span
      aria-hidden="true"
      className={`h-5 w-[34px] flex-none rounded-full p-0.5 transition-colors ${on ? 'bg-working' : 'bg-input'}`}
    >
      <span
        className={`block h-4 w-4 rounded-full bg-card transition-transform duration-200 ease-spring motion-reduce:transition-none ${on ? 'translate-x-3.5' : ''}`}
      />
    </span>
  </button>
);
