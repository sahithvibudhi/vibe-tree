import React from 'react';

/** The picture of a switch, for a control that is a larger button itself */
export const SwitchTrack: React.FC<{ on: boolean }> = ({ on }) => (
  <span
    aria-hidden="true"
    className={`block h-5 w-[34px] flex-none rounded-full p-0.5 transition-colors ${on ? 'bg-working' : 'bg-input'}`}
  >
    <span
      className={`block h-4 w-4 rounded-full bg-card transition-transform duration-200 ease-spring motion-reduce:transition-none ${on ? 'translate-x-3.5' : ''}`}
    />
  </span>
);

interface SwitchProps {
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  'aria-label': string;
}

export const Switch: React.FC<SwitchProps> = ({ on, onChange, ...rest }) => (
  <button
    {...rest}
    type="button"
    role="switch"
    aria-checked={on}
    onClick={() => onChange(!on)}
    className="flex-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
  >
    <SwitchTrack on={on} />
  </button>
);
