import React from 'react';
import { SwitchTrack } from '../controls/Switch';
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
    <SwitchTrack on={on} />
  </button>
);
