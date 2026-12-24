import React, { useEffect, useRef, useState } from 'react';

export const HOLD_MS = 900;

interface HoldButtonProps {
  children: React.ReactNode;
  onHold: () => void;
  disabled?: boolean;
  className?: string;
}

/** Acts only after being held down, in place of an "Are you sure?" dialog */
export const HoldButton: React.FC<HoldButtonProps> = ({
  children,
  onHold,
  disabled,
  className = ''
}) => {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const release = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };

  const press = () => {
    if (holding) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      onHold();
    }, HOLD_MS);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(event) => event.button === 0 && press()}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onBlur={release}
      onKeyDown={(event) => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        press();
      }}
      onKeyUp={release}
      onClick={(event) => {
        // Screen readers click without a pointer, so they have nothing to hold
        const isAssistive = event.detail === 0;
        if (isAssistive) onHold();
      }}
      className={`relative touch-none overflow-hidden ${className}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-0 origin-left bg-destructive/20 transition-transform ${
          holding ? 'scale-x-100 ease-linear' : 'scale-x-0'
        }`}
        style={{ transitionDuration: `${holding ? HOLD_MS : 150}ms` }}
      />
      <span className="relative">{children}</span>
    </button>
  );
};
