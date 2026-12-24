import React, { useState } from 'react';
import { field } from './styles';

interface NumberFieldProps {
  id?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  'aria-label': string;
}

/** Reports a whole number once it is typed in full, and goes back to the old one if it is out of range */
export const NumberField: React.FC<NumberFieldProps> = ({ value, onChange, ...rest }) => {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    const next = Number(draft);
    const valid = draft?.trim() && Number.isInteger(next) && next >= rest.min && next <= rest.max;
    if (valid && next !== value) onChange(next);
    setDraft(null);
  };

  return (
    <input
      {...rest}
      type="number"
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
      }}
      className={`${field} h-7 w-20 px-2.5`}
    />
  );
};
